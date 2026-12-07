#!/usr/bin/env bash
# Launches the app from dist/ without building. Run ./build.sh first, or
# pass --build to build and then launch. The app keeps config.json,
# options.json and debug.log in ~/.config/rust_scaffold (see docs/usage.md).
set -uo pipefail

cd "$(dirname "$(readlink -f "$0")")"

BIN="dist/rust-scaffold"

if [ "${1:-}" = "--build" ]; then
  ./build.sh || exit $?
fi

if [ ! -x "$BIN" ]; then
  echo "No executable at $BIN. Run ./build.sh first (or ./run.sh --build)." >&2
  exit 1
fi

# On X11 the transparent rounded corners need a compositor; without one they
# show black. Start picom before the app if it is not already running.
# setsid gives picom its own session, so it keeps running when this terminal
# closes (it is the desktop's compositor, shared by every window).
# Wayland desktops and Windows composite by themselves and need no picom.
PICOM_CONF="$HOME/.config/picom/picom.conf"
if [ "${XDG_SESSION_TYPE:-}" = "x11" ] && ! pgrep -x picom >/dev/null; then
  if command -v picom >/dev/null; then
    echo "Starting picom compositor for window transparency..."
    if [ -f "$PICOM_CONF" ]; then
      setsid picom --config "$PICOM_CONF" --backend glx >/dev/null 2>&1 &
    else
      setsid picom --backend glx >/dev/null 2>&1 &
    fi
    sleep 1
    pgrep -x picom >/dev/null || echo "picom did not start; the window corners will show black." >&2
  else
    echo "picom is not installed (sudo apt install picom); the window corners will show black." >&2
  fi
fi

# Start the app in its own session (setsid) with its output discarded, then
# return at once. Closing the terminal does not close the app: nohup alone is
# not enough, because "Execute in Terminal" in a file manager closes the
# terminal when this script ends and hangs up everything left in its session.
setsid nohup "$BIN" >/dev/null 2>&1 &
disown
