# Window transparency under a compositor: paints the hidden screen's root
# magenta, starts picom on the hidden screen (software xrender backend, no
# config file), starts the app and reads the pixel just inside the window's
# top-left corner but outside its rounded edge. Magenta means the corner is
# transparent; black means it is not.
# Sourced by tools/xvfb_check.sh. Use --size 1280x800.
#
# Xvfb has no GPU, so WebKit's DMA-BUF renderer (src-tauri/src/gpu.rs) is
# not used here: this tests the software path only.

assert_hidden
DISPLAY="$HIDDEN" xsetroot -solid "#ff00ff"
DISPLAY="$HIDDEN" picom --backend xrender --config /dev/null >"$OUT/picom.log" 2>&1 &
PICOM_PID=$!
sleep 1
kill -0 "$PICOM_PID" 2>/dev/null || { bad "picom did not start on the hidden screen (see picom.log)"; return 0; }

app_start
eval "$(x getwindowgeometry --shell "$APP_WIN" | grep -E '^[XY]=')"
sleep 1
shot transparency
pixel="$(convert "$OUT/transparency.png" -crop "1x1+$((X + 2))+$((Y + 2))" -format "%[pixel:p{0,0}]" info:)"
echo "  corner pixel: $pixel"
expect "rounded corner is transparent under picom ($pixel)" test "$pixel" != "srgb(0,0,0)"
app_stop
kill "$PICOM_PID" 2>/dev/null || true
wait "$PICOM_PID" 2>/dev/null || true
