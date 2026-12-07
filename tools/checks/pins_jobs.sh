# Pinning a job: pin the "GBP price" demo trigger from the Triggers list,
# see its card on the Dashboard, open its editor with the card's Edit
# button, rename it there (the pin follows), and delete it on the Jobs page
# (the pin goes). Results are read back from config.json. The trigger stays
# switched off, so no web page is read.
# Sourced by tools/xvfb_check.sh. Use --size 1280x800 (the window is
# 960x700, Aero Blue). Positions come from PJ_* variables; without
# PJ_PIN only the scouting screenshots are taken.

cfg() {
    python3 -c "import json,sys; c=json.load(open(sys.argv[1])); print($1)" "$SETTINGS/config.json" 2>/dev/null || true
}

mkdir -p "$SCRATCH/settings"
printf '{"theme":"%s","width":%s,"height":%s}\n' "${PJ_THEME:-aero-blue}" "${PJ_W:-960}" "${PJ_H:-700}" >"$SCRATCH/settings/config.json"
app_start
key alt+7
sleep 1
# The view buttons: Overview, Triggers, ... (Triggers is the second).
click "${PJ_TRIGGERS_VIEW_X:-235}" "${PJ_TRIGGERS_VIEW_Y:-90}"
sleep 1
shot pj_triggers

if [ -z "${PJ_PIN:-}" ]; then
    echo "  scout run: set PJ_* positions to run the checks"
    app_stop
    return 0
fi

# shellcheck disable=SC2086
click $PJ_PIN
sleep 1
expect "trigger pinned ($(cfg 'c["pins"]'))" \
    test "$(cfg 'c["pins"]')" = "[{'type': 'job', 'ref': 'trigger:GBP price'}]"
shot pj_pinned_row

key alt+1
sleep 1.5
shot pj_dashboard

# Edit on the card opens the trigger editor on the Jobs page, name box focused.
# shellcheck disable=SC2086
click $PJ_CARD_EDIT
sleep 1.5
shot pj_editor
key ctrl+a
type_text "GBP rate"
key Return
sleep 1.5
expect "renamed in the editor, pin follows ($(cfg 'c["pins"]'))" \
    test "$(cfg 'c["pins"]')" = "[{'type': 'job', 'ref': 'trigger:GBP rate'}]"

key alt+1
sleep 1.5
shot pj_dashboard_renamed
app_stop

# After a restart the renamed pin is still there.
app_start
sleep 1.5
shot pj_after_restart
expect "pin kept across a restart" test "$(cfg 'len(c["pins"])')" = "1"

# Deleting the trigger on the Jobs page removes its pin (Delete twice).
key alt+7
sleep 1
click "${PJ_TRIGGERS_VIEW_X:-235}" "${PJ_TRIGGERS_VIEW_Y:-90}"
sleep 1
# shellcheck disable=SC2086
click $PJ_DELETE
x mousemove_relative 3 0
sleep 0.3
# shellcheck disable=SC2086
click $PJ_DELETE
sleep 1.5
expect "deleting the trigger unpins it ($(cfg 'c["pins"]'))" test "$(cfg 'c["pins"]')" = "[]"
shot pj_deleted
app_stop

# Part 2: the pin in the Overview's Triggers header pins the whole section;
# the pin in an editor's header pins the entry being edited.
app_start
key alt+7
sleep 1
shot pj_overview_headers
if [ -n "${PJ_SECTION_PIN:-}" ]; then
    # shellcheck disable=SC2086
    click $PJ_SECTION_PIN
    sleep 1
    expect "Triggers section pinned from its header ($(cfg 'c["pins"]'))" \
        test "$(cfg 'c["pins"]')" = "[{'type': 'jobs-section', 'ref': 'trigger'}]"
    key alt+1
    sleep 1.5
    shot pj_section_card
    key alt+7
    sleep 1
    click "${PJ_TRIGGERS_VIEW_X:-235}" "${PJ_TRIGGERS_VIEW_Y:-90}"
    sleep 1
    # shellcheck disable=SC2086
    click $PJ_ROW_EDIT
    sleep 1
    shot pj_editor_header
    # shellcheck disable=SC2086
    click $PJ_EDITOR_PIN
    sleep 1
    expect "first trigger pinned from its editor header ($(cfg 'c["pins"]'))" \
        test "$(cfg 'len(c["pins"])')" = "2"
    shot pj_editor_pinned
    key alt+1
    sleep 1.5
    shot pj_dashboard_both
fi
app_stop
