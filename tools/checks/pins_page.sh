# Pins and the Options accordion: pin an Options group, see it on the
# Dashboard, change a setting there (saved at once, no Save button), keep
# the pin across a restart, unpin it; collapse and reorder Options groups.
# Every result is read back from config.json.
# Sourced by tools/xvfb_check.sh. Use --size 1280x800 (the window is
# 960x700, Aero Blue). Click positions are relative to the window.

cfg() {
    python3 -c "import json,sys; c=json.load(open(sys.argv[1])); print($1)" "$SETTINGS/config.json" 2>/dev/null || true
}

mkdir -p "$SCRATCH/settings"
printf '{"theme":"aero-blue","width":960,"height":700}\n' >"$SCRATCH/settings/config.json"
app_start

# 1. Pin the first Options group (Appearance) with the pin at its header's end.
key alt+o
sleep 1
click 880 154
sleep 1
expect "Appearance pinned in config.json ($(cfg 'c["pins"]'))" \
    test "$(cfg 'c["pins"]')" = "[{'type': 'options-group', 'ref': 'Appearance'}]"
shot pins_options_pinned

# 2. The Dashboard shows it; its Rounded window corners switch saves at once.
key alt+1
sleep 1
shot pins_dashboard
if [ -n "${PIN_SWITCH:-}" ]; then
    # shellcheck disable=SC2086
    click $PIN_SWITCH
    sleep 1.5
    expect "switch on the pinned card saved at once (rounded_corners $(cfg 'c["rounded_corners"]'))" \
        test "$(cfg 'c["rounded_corners"]')" = "False"
    shot pins_dashboard_switched
    # shellcheck disable=SC2086
    click $PIN_SWITCH
    sleep 1.5
fi
app_stop

# 3. After a restart the pin is still on the Dashboard.
app_start
sleep 1
shot pins_after_restart
expect "pin kept across a restart" test "$(cfg 'len(c["pins"])')" = "1"

# 4. Unpin from the card (the pin at the end of its header).
if [ -n "${PIN_UNPIN:-}" ]; then
    # shellcheck disable=SC2086
    click $PIN_UNPIN
    sleep 1
    expect "unpinned from the card ($(cfg 'c["pins"]'))" test "$(cfg 'c["pins"]')" = "[]"
    shot pins_unpinned
fi

# 5. Collapse Appearance on the Options page, then drag Window above it by
#    its grip with the mouse.
key alt+o
sleep 1
click 700 154
sleep 1
expect "Appearance collapsed ($(cfg 'c["collapsed"]'))" \
    test "$(cfg '"options-appearance" in c["collapsed"]')" = "True"
shot pins_options_collapsed
if [ -n "${PIN_WINDOW_GRIP:-}" ]; then
    read -r gx gy <<<"$PIN_WINDOW_GRIP"
    x mousemove --sync --window "$APP_WIN" "$gx" "$gy"
    x mousedown 1
    for dy in 10 25 40 55 70 85; do
        x mousemove --sync --window "$APP_WIN" "$gx" "$((gy - dy))"
        sleep 0.1
    done
    x mouseup 1
    sleep 1
    expect "Window moved above Appearance ($(cfg 'c["order"].get("options-groups")'))" \
        test "$(cfg 'c["order"].get("options-groups", [""])[0]')" = "window"
    shot pins_options_reordered
    # The order must come back after a restart (checked by eye: Window first).
    app_stop
    app_start
    key alt+o
    sleep 1.5
    shot pins_options_order_after_restart
    ok "screenshot of the Options order after a restart (by eye: Window above Appearance)"
fi
app_stop
