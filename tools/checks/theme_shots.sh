# Screenshots pages in each theme, for checking colours by eye. One app
# start per theme; each page is opened with its shortcut key.
# Sourced by tools/xvfb_check.sh. Use --size 1280x800 (the window is 960x700).
#
# Variables (optional, set before running):
#   SHOT_THEMES  space-separated theme ids (default: all 14)
#   SHOT_PAGES   space-separated NAME:KEY pairs (default: panels:alt+2);
#                screenshots are named NAME_THEME.png

SHOT_THEMES="${SHOT_THEMES:-aero-blue baby-pink materia sketchy slate dark-mode lilac regal racing-green orange-black regal-blue rose vapor quartz}"
SHOT_PAGES="${SHOT_PAGES:-panels:alt+2}"

for theme in $SHOT_THEMES; do
    mkdir -p "$SCRATCH/settings"
    printf '{"theme":"%s","width":960,"height":700}\n' "$theme" >"$SCRATCH/settings/config.json"
    app_start
    for page in $SHOT_PAGES; do
        key "${page#*:}"
        sleep 1
        shot "${page%%:*}_$theme"
    done
    ok "screenshots in $theme"
    app_stop
done
