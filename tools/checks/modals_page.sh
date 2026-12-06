# Modal page: every example opens and closes, the static one ignores Escape,
# the form refuses empty required fields, page keys do nothing while a
# backdrop covers the page, a side panel keeps the window's rounded corner,
# and Alt+O and Alt+H open Options and Help.
# Sourced by tools/xvfb_check.sh. Use --size 1920x1080 (the window is
# 1800x1040, so all twelve example cards fit without scrolling).
#
# "Covered" is measured, not seen: the mean brightness of a strip of the
# menu (which no dialog reaches) must fall below 75% of its value with
# nothing open. Results written back to the page are checked by eye in the
# screenshots.

MP_THEME="${MP_THEME:-aero-blue}"

mkdir -p "$SCRATCH/settings"
printf '{"theme":"%s","width":1800,"height":1040}\n' "$MP_THEME" >"$SCRATCH/settings/config.json"

# Window position on the hidden screen, for crops of the screenshots.
win_xy() { x getwindowgeometry --shell "$APP_WIN" | sed -n 's/^\([XY]\)=/\1=/p'; }

# Two strips no dialog reaches: A in the menu, B in the empty page area at
# the bottom right. Side panels cover one of them, never both.
levels() {
    shot "$1" >/dev/null
    echo "$(crop_level "$1" 60 200 20 560) $(crop_level "$1" 100 100 1650 850)"
}

crop_level() {
    convert "$OUT/$1.png" -crop "${2}x${3}+$((WX + $4))+$((WY + $5))" -colorspace Gray -format "%[fx:mean]" info:
}

# Pixels that differ between two screenshots in a window-relative crop.
region_diff() {
    local geo="${3}x${4}+$((WX + $5))+$((WY + $6))" n
    n="$(compare -metric AE -fuzz 5% <(convert "$OUT/$1.png" -crop "$geo" png:-) \
        <(convert "$OUT/$2.png" -crop "$geo" png:-) null: 2>&1 || true)"
    echo "${n%% *}"
}

# Replaced: the menu items are drawn over (a full window modal is light, so
# nothing darkens).
replaced() {
    shot "$1" >/dev/null
    local n
    n="$(region_diff modal_page "$1" 270 360 15 160)"
    echo "  $n menu pixels differ" >&2
    test "${n%.*}" -gt 5000
}

# Covered: either strip darker than 75% of its value with nothing open.
covered() {
    read -r a b <<<"$(levels "$1")"
    awk -v a="$a" -v b="$b" -v x="$BASE_A" -v y="$BASE_B" 'BEGIN { exit !(a < x * 0.75 || b < y * 0.75) }'
}

# Uncovered: both strips within 5% of their value with nothing open
# (only strip B when the argument "b_only" follows the name).
uncovered() {
    read -r a b <<<"$(levels "$1")"
    awk -v a="$a" -v b="$b" -v x="$BASE_A" -v y="$BASE_B" -v only="${2:-}" \
        'function off(v, w) { d = v - w; if (d < 0) d = -d; return d >= w * 0.05 }
         BEGIN { exit (off(b, y) || (only != "b_only" && off(a, x))) }'
}

# Opens an example by clicking X Y, checks the backdrop, closes with Escape.
open_close() {
    local label="$1" cx="$2" cy="$3"
    click "$cx" "$cy"
    sleep 0.8
    expect "$label opens with a backdrop" covered "open_$label"
    key Escape
    sleep 0.8
    expect "$label closes with Escape" uncovered "closed_$label"
}

app_start
eval "$(win_xy)"
WX="$X"; WY="$Y"
key alt+6
sleep 1
x mousemove --window "$APP_WIN" 900 20
sleep 0.3
read -r BASE_A BASE_B <<<"$(levels modal_page)"
echo "  strip brightness with nothing open: $BASE_A $BASE_B"

# Scout run: screenshots of the static modal and the form, for positions.
if [ -z "${MP_POS:-}" ]; then
    echo "  scout run: set MP_POS to run the checks"
    click 1227 403
    sleep 0.8
    shot scout_static
    app_stop
    app_start
    key alt+6
    sleep 1
    click 363 696
    sleep 0.8
    shot scout_form
    app_stop
    return 0
fi

# MP_POS: twelve "X,Y" click positions in card order (Open buttons; Sizes
# uses Small), then the static modal's button, the form's Save, the form's
# Name box.
read -r -a P <<<"$MP_POS"
xy() { echo "${P[$1]/,/ }"; }

# shellcheck disable=SC2046
open_close centred $(xy 0)
# shellcheck disable=SC2046
open_close small $(xy 1)
# shellcheck disable=SC2046
open_close long $(xy 2)

# Static: Escape and a backdrop click leave it open; its button closes it.
# shellcheck disable=SC2046
click $(xy 3)
sleep 0.8
key Escape
sleep 0.8
expect "static modal ignores Escape" covered static_after_escape
click 40 900
sleep 0.8
expect "static modal ignores a backdrop click" covered static_after_click
# Page keys do nothing behind a backdrop: Alt+7 (Jobs) must not move the
# menu highlight, so after closing the menu looks as before.
key alt+7
sleep 0.5
# shellcheck disable=SC2046
click $(xy 12)
sleep 0.8
expect "static modal closes with its button" uncovered static_closed
# Only the Jobs row: the Modal row may lose its keyboard focus ring.
diff_px="$(region_diff modal_page static_closed 270 30 15 440)"
expect "Alt+7 behind the backdrop did not open Jobs ($diff_px pixels differ)" test "$diff_px" -lt 50

# shellcheck disable=SC2046
open_close confirm $(xy 4)


# shellcheck disable=SC2046
click $(xy 6)
sleep 0.8
expect "fullscreen covers the menu" replaced open_fullscreen
key Escape
sleep 0.8
expect "fullscreen closes with Escape" uncovered closed_fullscreen
# shellcheck disable=SC2046
open_close wizard $(xy 7)
# shellcheck disable=SC2046
open_close left_panel $(xy 8)
# shellcheck disable=SC2046
open_close right_panel $(xy 9)
# shellcheck disable=SC2046
open_close bottom_sheet $(xy 10)

# No backdrop: the page is not darkened; Escape closes it.
# shellcheck disable=SC2046
click $(xy 11)
sleep 0.8
expect "panel without backdrop leaves the page uncovered" uncovered noback_open b_only
key Escape
sleep 0.8

# Rounded corner: with the left panel open, a pixel just inside the window's
# top-left corner but outside its curve must stay the transparent (black on
# this screen) background, not the panel colour.
# shellcheck disable=SC2046
click $(xy 8)
sleep 0.8
shot left_panel_corner
corner="$(convert "$OUT/left_panel_corner.png" -crop "1x1+$((WX + 2))+$((WY + 2))" -colorspace Gray -format "%[fx:mean]" info:)"
expect "left panel keeps the rounded corner (corner brightness $corner)" awk -v c="$corner" 'BEGIN { exit !(c < 0.1) }'
key Escape
sleep 0.8

# Form last: its result makes the second row of cards taller, which moves
# the buttons below it.
# Form: Save with empty required fields keeps it open; filled, Save closes.
# shellcheck disable=SC2046
click $(xy 5)
sleep 0.8
# shellcheck disable=SC2046
click $(xy 13)
sleep 0.8
expect "form refuses empty name and email" covered form_refused
shot form_refused_layout
# shellcheck disable=SC2046
click $(xy 14)
shot form_name_clicked
type_text "Kim"
shot form_name_typed
key Tab
type_text "kim@example.com"
shot form_filled
# shellcheck disable=SC2046
click $(xy 13)
sleep 0.8
expect "form saves and closes when filled" uncovered form_saved

key alt+o
sleep 1
shot alt_o
key alt+h
sleep 1
shot alt_h
ok "Alt+O and Alt+H pressed (screenshots alt_o and alt_h, checked by eye)"
app_stop
