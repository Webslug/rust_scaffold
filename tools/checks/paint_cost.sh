# Measures the CPU time the WebKit web process spends while the Options page's
# Volume slider is dragged back and forth and a button is pressed repeatedly,
# once per settings variant. Compares themes and the reduce_motion and
# high_contrast switches without a rebuild. Prints one line per variant and
# saves the numbers to $OUT/paint_cost.txt.
# Sourced by tools/xvfb_check.sh. Use --size 1280x800 (the window is 960x700).
#
# Limits: Xvfb has no GPU, so WebKit paints on the CPU here. The numbers
# compare variants against each other; they are not the cost on Kim's
# desktop, where the DMA-BUF renderer may take part of the work.
#
# Variables (optional, set before running):
#   PAINT_VARIANTS  space-separated THEME:REDUCE_MOTION:HIGH_CONTRAST entries
#   PAINT_ROUNDS    drag-and-press rounds per variant (default 3)

PAINT_VARIANTS="${PAINT_VARIANTS:-racing-green:false:false aero-blue:false:false baby-pink:false:false aero-blue:true:false aero-blue:false:true baby-pink:true:false baby-pink:false:true}"
PAINT_ROUNDS="${PAINT_ROUNDS:-3}"
# Slider and button positions inside the 960x700 window, Options page.
SLIDER_Y="${SLIDER_Y:-0}"
SLIDER_X1="${SLIDER_X1:-0}"
SLIDER_X2="${SLIDER_X2:-0}"
PRESS_X="${PRESS_X:-0}"
PRESS_Y="${PRESS_Y:-0}"

web_pid() {
    local child
    for child in $(pgrep -P "$APP_PID"); do
        if [ "$(cat "/proc/$child/comm" 2>/dev/null)" = "WebKitWebProces" ]; then
            echo "$child"
            return 0
        fi
    done
    return 1
}

cpu_ticks() {
    local fields
    read -r -a fields <<<"$(sed 's/.*) //' "/proc/$1/stat")"
    echo $((fields[11] + fields[12]))
}

one_round() {
    local i
    for i in $(seq 1 10); do
        x mousemove --window "$APP_WIN" "$SLIDER_X1" "$SLIDER_Y" mousedown 1
        x mousemove --window "$APP_WIN" "$SLIDER_X2" "$SLIDER_Y"
        sleep 0.05
        x mousemove --window "$APP_WIN" "$SLIDER_X1" "$SLIDER_Y" mouseup 1
        sleep 0.05
    done
    for i in $(seq 1 10); do
        x mousemove --window "$APP_WIN" "$PRESS_X" "$PRESS_Y" mousedown 1
        sleep 0.08
        x mouseup 1
        x mousemove --window "$APP_WIN" 5 300
        sleep 0.08
    done
}

: >"$OUT/paint_cost.txt"
for variant in $PAINT_VARIANTS; do
    IFS=: read -r theme motion contrast <<<"$variant"
    mkdir -p "$SCRATCH/settings"
    rm -f "$SCRATCH/settings/config.json"
    printf '{"theme":"%s","reduce_motion":%s,"high_contrast":%s,"width":960,"height":700}\n' \
        "$theme" "$motion" "$contrast" >"$SCRATCH/settings/config.json"
    app_start
    key alt+o
    sleep 1
    click 900 600
    key End
    sleep 1
    if [ "$SLIDER_Y" = "0" ]; then
        shot "paint_cost_scout_$theme"
        app_stop
        break
    fi
    wp="$(web_pid)" || { bad "no WebKit web process for $variant"; app_stop; continue; }
    one_round
    before="$(cpu_ticks "$wp")"
    started="${EPOCHREALTIME/./}"
    for r in $(seq 1 "$PAINT_ROUNDS"); do one_round; done
    after="$(cpu_ticks "$wp")"
    wall_ms=$(( (${EPOCHREALTIME/./} - started) / 1000 ))
    line="$variant cpu_ticks=$((after - before)) wall_ms=$wall_ms"
    echo "  $line"
    echo "$line" >>"$OUT/paint_cost.txt"
    shot "paint_cost_${theme}_${motion}_${contrast}"
    ok "measured $variant"
    app_stop
done
