<p align="center">
  <img src="ui/img/app.jpg" alt="Concept illustration of the Rust Scaffold desktop app: a frosted glass window with a sidebar, form controls, a colour palette and a code card, under the Rust logo" width="720">
</p>

<h1 align="center">Rust Scaffold</h1>

<p align="center">
  A lean, reusable desktop application scaffold built with Rust and Tauri 2.<br>
  Frameless, transparent, rounded window with 14 switchable themes, a tray icon and a saved settings file.<br>
  Version 0.2.8. Licensed under Apache 2.0.
</p>

---

## What it is

A starting point for small desktop apps. It is application-agnostic: copy the
folder, rename it, and replace the example content. It uses plain HTML, CSS and
JavaScript for the interface (no React, no Vite, no Node.js) and a small Rust
core. The release binary is about 9 MB, well under the 50 MB target.

## Features

- Frameless window with rounded corners and real transparency, resizable, with
  a custom title bar (drag to move, minimise, maximise and close buttons).
- Hide or show the title bar. Optional square corners.
- Two menu layouts: tabs across the top, or a vertical menu down the left
  with larger text, a contract and expand button (remembered) and a search
  box. The search jumps straight to a page, card, panel, table or setting
  after three letters; its places are listed in `search.json`, which you can
  edit without rebuilding.
- A Help page with instructions, a change log and the version.
- Accessibility settings: title bar size (100, 150 or 200 percent), text size,
  high contrast, larger click targets, underlined links, a stronger focus
  ring and reduced motion.
- 14 themes, switched at runtime, each with its own subtle background gradient
  and bevelled buttons and containers. The theme and window size are saved.
- Instant feedback: buttons, tabs, switches and sliders change the moment
  you press or drag them (no colour fades), so light and dark themes feel
  equally quick.
- Tabs, searchable mock tables, sortable cards and expandable accordion panels.
  Drag-and-drop reordering works with mouse, pen and touch, and with the
  keyboard. The Cards tab has its own saved order and reset button. The order
  and collapsed panels are saved; table searches are local to each table.
- Offline SVG examples of line, stacked bar, doughnut and pie charts. Each chart
  has its own search, filter and data-table view; colours follow the selected theme.
- A tray icon with a context menu you can extend from the settings file, and an
  optional start-minimised mode.
- A settings file (`config.json`) in the per-user settings folder
  (`~/.config/rust_scaffold` on Linux, `%APPDATA%\rust_scaffold` on Windows). It is created on first
  run and whenever it is missing. A file over 5 MiB is treated as corrupt,
  kept as `config.json.corrupt` and replaced with defaults; an invalid file is
  never overwritten.
- A Dashboard you shape yourself: pin any group from the Options tab and
  its controls appear on the Dashboard, saving the moment they change.
  Pinned cards drag to reorder; pins are kept in `config.json`. Pinning
  jobs comes next.
- An Options tab that edits settings in the app, in groups you can open,
  close and drag into your own order. Its controls (switches,
  checkboxes, radio buttons, text boxes, number boxes, sliders, list groups,
  selects and buttons) are described in `options.json`, which you can edit
  without rebuilding. New settings need no Rust changes.
- GPU rendering by default on Linux with the NVIDIA driver (see
  [GPU rendering](#gpu-rendering)), with an automatic fall back to the CPU and
  a switch on the Options tab.
- An Errors page: warnings and errors (including JavaScript errors) appear the
  moment they happen, pushed from Rust through the `tracing` crate.
- A Jobs page backed by a Tokio job queue in Rust: triggers that watch a web
  page or this computer, schedules, and actions (notifications, commands, AI
  prompts and more) that they start (see [Jobs](#jobs-triggers-schedules-and-actions)).
- A Modal page with twelve examples of Bootstrap modals and side panels
  (centred, sizes, scrolling, static, confirm, form, full window, two steps,
  left, right and bottom panels), themed like the rest of the app with a
  bevelled edge drawn by borders, no shadows. Backdrops and side panels
  follow the window's rounded corners, and the page shortcut keys pause
  while one is open.
- Shortcut keys set in `keys.json` (/ or Ctrl+K for search, Alt+1 to Alt+8
  for the pages, Alt+O for Options, Alt+H for Help), with a cheat sheet on
  the Help page.
- Example of the interface calling a Rust command.
- Bootstrap 5 and Bootstrap Icons, bundled locally. The app works offline.

## Offline graphs and charts

<p align="center">
  <img src="ui/img/charts.jpg" alt="Graphs and Charts" width="720">
</p>

## Searchable Tables

<p align="center">
  <img src="ui/img/tables.jpg" alt="Searchable tables" width="720">
</p>

## Elite Level UX - JSON Search Navigation

<p align="center">
  <img src="ui/img/autocomplete.jpg" alt="Auto Complete - Find any section instantly" width="720">
</p>

## Jobs: triggers, schedules and actions

<p align="center">
  <img src="ui/img/jobs.jpg" alt="ASync Job Queues" width="720">
</p>

The Jobs page runs work in the background while the app is open. Three kinds
of thing, each made, edited, copied, deleted and switched on or off on the
page, and kept in `jobs.json` in the settings folder:

**Triggers** watch a value and start their actions when it changes, or goes
above, below or equal to a value you set: once each time that becomes true,
not on every check.

- **A web page:** the text of the first element with an id or class, read as
  text or as a number (£ $ € ¥ and thousands commas ignored: £5,212.66 reads
  as 5212.66). Checked every 30 seconds at the most.
- **This computer** (Linux): CPU load, memory used, disk used or free,
  graphics card memory (through `nvidia-smi`), or a file or folder (changes
  to it, or to its permissions). As often as every 5 seconds.

**Schedules** start their actions at set times: once, every so often, daily,
weekly or monthly, with an optional run limit. A run missed while the app was
closed happens once at the next start.

**Actions** do the work: a desktop notification, a bash command, a prompt to
an AI (Claude Code, Codex, GrokBuild, or a local Ollama or llama.cpp server),
switching an entry on or off, firing a trigger, delaying a schedule, changing
a count, deleting an entry, writing to the log, clearing the Errors list, or
showing, hiding, quitting or restarting the app. When an action succeeds it
can start more; a chain stops after 10 actions.

Values pass along: a notification or prompt can quote the trigger's reading
(`{value.text}`, `{value.number}`), the reading before (`{previous.text}`)
and what the action before printed (`{output}`); a command gets the same as
`$JOB_VALUE`, `$JOB_PREVIOUS` and `$JOB_OUTPUT`, never pasted into the script,
so text from a web page or an AI cannot run as code.

To test without waiting, **Fire now** on a trigger reads its value at once
and starts its actions, **Run now** starts a schedule's actions, and **Run**
starts an action (with its trigger's latest reading). The page opens on an
**Overview** of everything, with sorting, a filter, summaries on hover and
buttons to switch everything on or off; Ctrl+K finds any entry by name, and
**Running now** shows what is running, with Kill.

### Compared with cron and Task Scheduler

cron (Linux) and Task Scheduler (Windows) run a program at set times. They
are the right tool for work that must run while no app is open, and they
need nothing from this project. For work that belongs to an app, the Jobs
page does more:

- **It reacts to values.** cron knows only the time. Here a trigger watches
  a price, a disk or a file and starts work when it changes or crosses a
  line, once per crossing. With cron, every script has to do that
  bookkeeping itself.
- **Results flow on.** One job's output reaches the next job, an AI model or
  a notification, safely, without temporary files and glue scripts.
- **You can see it.** Live readings, output, results, what started each run,
  when each will next run, and errors on the Errors page. cron writes to
  mail or a log file, if anywhere.
- **It is controlled.** Kill a job and everything it started, time limits,
  one GPU job at a time, a loop guard on chains of actions, and Disable all.
- **It travels with the app.** Schedules live in the app's own settings
  folder and are edited in the app, not in a system table, and the same file
  is meant to work on Windows (written, not yet tested there).

The limit, by design: jobs run only while the app is open (it can sit in
the tray). A run missed while it was closed can be caught up once at the
next start.

## GPU rendering

On Linux with the NVIDIA proprietary driver the page is drawn by the GPU. At
start-up the app checks that a GPU buffer can really be allocated, then sets
the two WebKitGTK variables that turn the GPU renderer on
(`WEBKIT_FORCE_DMABUF_RENDERER` and `WEBKIT_DMABUF_RENDERER_FORCE_SHM`).
WebKitGTK does not use the GPU on this driver by default.

- **Needs NVIDIA kernel mode setting on** (`nvidia-drm.modeset=1`, and no
  `nomodeset` on the kernel command line). If it is off, the app falls back to
  the CPU instead of showing a black window.
- **Switch:** "Hardware acceleration" on the Options tab (`hardware_acceleration`
  in `config.json`, default on). It applies at the next start.
- **Which path is active:** the Help page shows "Rendering".
- **Other drivers and Windows:** WebKitGTK's own default applies; nothing is
  forced.
- **Measured** on the test machine (RTX 3060): about 8 to 10 percent less
  web-process CPU while scrolling and switching pages, and less scroll tearing.
  Not measured: drag and resize in GPU mode, and Windows.

## Transparent rounded corners on Linux: picom

The window is a normal rectangle whose four corners are see-through pixels;
the rounded shape is drawn inside it. On Linux with X11, see-through pixels
only look see-through when a **compositor** is running: the program that
blends every window onto the screen. Without one, X paints those corners
black and the window looks square with black corners.

[picom](https://github.com/yshui/picom) is a small, free compositor. A
window manager such as Openbox only places windows; picom does the
blending. `run.sh` starts it before the app whenever it is not already
running:

    picom --config ~/.config/picom/picom.conf --backend glx

- Start the app with `./run.sh`. Starting `dist/rust-scaffold` directly
  skips this, and if picom is not running the corners show black.
- To have picom from login, add the command above to your desktop's
  autostart (LXQt: Session Settings, Autostart).
- `run.sh` starts picom with `setsid`, so it keeps running after the
  terminal closes; it serves the whole desktop.
- Not needed on Wayland, on desktops that composite by themselves (KDE
  Plasma, GNOME, Xfce with compositing on; do not run picom there as well),
  or on Windows, whose Desktop Window Manager is always on.
- Check: `pgrep -x picom` prints a number when picom is running.

## Requirements

Rust 1.90 or newer (the minimum for Tauri 2.12) and the Tauri system
libraries. You do not need Node.js, npm or the Tauri CLI. The full list is in
[requirements.txt](requirements.txt).

### Versions used to build this release

Built and tested on 6 December 2026 (version 0.2.8) with:

- Rust (rustc) 1.100.1, Cargo 1.100.1, rustup 1.29.3, stable channel
- Tauri 2.12.5, tauri-build 2.7.4 (wry 0.57.2, tao 0.37.2, tray-icon 0.25.1)
- serde 1.0.229, serde_json 1.0.151
- tokio 1.53.1 (async, job queue), regex 1.13.1, time 0.3.55 (dates and
  times), dirs 7.0.0 (settings folder), tracing 0.1.44 and
  tracing-subscriber 0.3.23 (Errors page)
- rustls 0.23, tokio-rustls 0.26, webpki-roots 1 and dom_query 0.28 (web
  watch, HTTPS), zbus 5 (desktop notifications), tray-icon 0.25 with KSNI
  (tray double-click on Linux), libc (Unix)
- 494 crates in total, pinned in `src-tauri/Cargo.lock`
- WebKitGTK 2.50.4, GTK 3.24.33, Ubuntu 22.04 (Lubuntu, LXQt, X11)

The app shows the versions it was actually compiled with on the Help page,
under Build: the build time, Rust and Cargo versions, build profile, the
crates the app depends on directly and the total crate count. These are
recorded by `src-tauri/build.rs` at compile time, so they always match the
binary.

## Install Rust and Tauri

### Linux (Debian, Ubuntu, Lubuntu)

Tested on Ubuntu 22.04 with LXQt on X11.

1. Install the build tools and Tauri's system libraries:

       sudo apt update
       sudo apt install build-essential pkg-config curl wget file \
         libwebkit2gtk-4.1-dev libgtk-3-dev libssl-dev librsvg2-dev \
         libayatana-appindicator3-dev

   The official Tauri guide also lists `libxdo-dev`. This project built and
   ran without it. Other distributions: see https://tauri.app/start/prerequisites/

2. Install Rust with rustup:

       curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

   Then restart the terminal, or run `. "$HOME/.cargo/env"`.

3. Check:

       rustc --version
       cargo --version

4. On X11, install picom for the transparent rounded corners (see
   [picom](#transparent-rounded-corners-on-linux-picom)):

       sudo apt install picom

   Without a compositor the corners show black. Wayland desktops do not
   need it.

### Windows 10 and 11

Not tested on this project. These are the standard Tauri 2 steps.

1. Install the Microsoft C++ Build Tools from
   https://visualstudio.microsoft.com/visual-cpp-build-tools/ and select the
   "Desktop development with C++" workload.
2. WebView2 is preinstalled on Windows 11 and on current Windows 10. If it is
   missing, install the Evergreen runtime from
   https://developer.microsoft.com/microsoft-edge/webview2/
3. Install Rust from https://rustup.rs (download and run `rustup-init.exe`).
   Keep the default `x86_64-pc-windows-msvc` toolchain.
4. Open a new terminal and check:

       rustc --version
       cargo --version

No compositor is needed on Windows: transparency works out of the box.

## Build and run

    ./build.sh        Linux: build the release executable only
    ./run.sh          Linux
    run.bat           Windows

`build.sh` builds the release executable and copies it to `dist/`; it reports
build failures and never launches anything. `run.sh` starts picom if it is
needed and not running, then `dist/rust-scaffold` (`./run.sh --build` builds
first). Always start the app with `run.sh` on Linux. The first build downloads and compiles the dependencies and takes
a few minutes (about two on the test machine). Later builds are incremental
and take about a minute.

Or by hand (start picom first on X11):

    cd src-tauri
    cargo build --release
    ./target/release/rust-scaffold      (Linux)

Settings are kept in the per-user settings folder, not beside the
executable (see [Settings](#settings)).

## Settings

`config.json`, `options.json` and `search.json` live in the per-user settings
folder, found with the `dirs` crate: `~/.config/rust_scaffold` on Linux and
`%APPDATA%\rust_scaffold` on Windows. This works even when the program is
installed somewhere it cannot write, such as `C:\Program Files`. The folder is
created on first run. A missing file is written from its built-in default;
nothing is copied from the program's folder. The environment variable
`RUST_SCAFFOLD_DIR` points the app at another folder (the benchmark uses it).
The Help page shows the folder in use.

`config.json` is created on first run. The app writes your
theme, window size, title bar state, panel order and collapsed panels to it. You
can also edit it by hand while the app is closed.

    {
      "theme": "racing-green",
      "width": 640,
      "height": 480,
      "show_titlebar": true,
      "rounded_corners": true,
      "order": {},
      "collapsed": [],
      "start_minimised": false,
      "tray_items": [],
      "menu_layout": "vertical",
      "menu_collapsed": false,
      "titlebar_scale": 100,
      "text_size": 100,
      "high_contrast": false,
      "large_targets": false,
      "underline_links": false,
      "strong_focus": false,
      "reduce_motion": false,
      "hardware_acceleration": true,
      "extras": {}
    }

`options.json`, also created on first run, decides which settings appear on
the Options tab and how. `search.json` lists the places the menu search can
find, and `keys.json` holds the shortcut keys. `jobs.json` holds the
triggers, schedules and actions.

## Project layout

    build.sh              build release executable only
    run.sh, run.bat       launch from dist/ (--build builds first); run.sh
                          starts picom first on X11
    requirements.txt      system requirements
    change_log.txt        short notes of every change, newest first
    dist/                 the built executable (not in the repository)
    tools/                hidden-screen test tool (xvfb_check.sh) and its
                          checks (tools/checks/)
    ui/                   the interface (embedded in the binary at build time)
      index.html
      css/                Bootstrap, the theme tokens and window.css
      js/                 window controls, themes, sortable lists, app logic
      fonts/, img/
    src-tauri/            the Rust side
      src/                main.rs, lib.rs, config.rs, options.rs, search.rs,
                          keys.rs, files.rs, commands.rs, tray.rs, gpu.rs,
                          logging.rs, jobs.rs (queue), job_kinds.rs,
                          automation.rs (triggers, schedules, actions), hardware_watch.rs, web_watch.rs
      benchmark/          repeatable X11 desktop tests and saved results
      options.default.json  written as options.json when that file is missing
      search.default.json   written as search.json when that file is missing
      keys.default.json     written as keys.json when that file is missing
      jobs.default.json     written as jobs.json when that file is missing
      tauri.conf.json, capabilities/, icons/, Cargo.toml

## Building a new app from this template

This section is for the developer or AI assistant starting a new project from
the scaffold. Some pages are demonstrations. Keep what the new app needs and
delete the rest.

### 1. Copy and rename

Copy the folder without `src-tauri/target`, `dist/` and `backup/`. Rename the
package, library, product name, identifier and window title (in
`src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `APP_FOLDER` and
`DIR_OVERRIDE` in `src-tauri/src/lib.rs`, and the title in `ui/index.html`). Set `version` in `src-tauri/Cargo.toml` only;
`tauri.conf.json` has no version, so Tauri takes it from `Cargo.toml`.

### 2. Decide what stays

| Part | Status | What it is for |
|------|--------|----------------|
| Window, title bar, themes, tray, `config.json` | Keep | The app shell. Everything else depends on it |
| Menu (vertical or horizontal) and search | Keep | Navigation for every page |
| Options tab | Keep | Settings screen driven by `options.json`. Holds the menu, title bar and accessibility settings |
| Help tab | Keep, rewrite the text | Usage guide, change log, version, developer |
| Errors tab | Keep | Live errors and warnings from Rust and JavaScript, kept across restarts |
| Jobs tab | Keep | Triggers, schedules and actions for repeatable or one-off work at set times |
| Dashboard | Demo | Example of calling a Rust command, and three drag-and-drop cards |
| Panels | Demo | Drag-and-drop accordion whose open and closed state is saved |
| Tables | Demo | Bootstrap tables with a live search box per table |
| Cards | Demo | A second drag-and-drop card list with its own saved order |
| Charts | Demo | Offline line, stacked bar, doughnut and pie charts with search, filter and table view |
| Modal | Demo | Twelve modal and side panel examples; copy the one you need |

### 3. Remove a demo page

Each page is one tab button in `#app-tabs` and one pane in `.tab-content`,
both in `ui/index.html`. Delete both, then:

- Delete the page's entries from `src-tauri/search.default.json` (and from
  `dist/search.json`, or delete that file so it is recreated). Entries for a
  page that no longer exists are skipped and listed on the Help page.
- The first remaining tab button needs `class="nav-link active"` and
  `aria-selected="true"`, and its pane needs `class="tab-pane active"`.
- Tables: also remove `<script src="js/table_search.js">`. Keep
  `css/tables.css`; the chart table view uses it.
- Charts: also remove the `charts_page.js` and `charts.js` script tags and the
  `charts.css` and `charts-page.css` imports in `ui/css/index.css`, unless
  another page draws charts.
- Dashboard: the Rust example and settings cards can go; `app.js` checks for
  them and reports messages in the warning banner instead.
- Modal: also remove `<script src="js/modals.js">` and the modals at the end
  of `ui/index.html` (after the `.app-window` element). Keep `css/modals.css`
  if the new app uses any modal or side panel.
- Keep `js/sortable.js` and `css/sortable.css` while any drag-and-drop list
  remains.

Leftover order and collapsed ids in `config.json` for deleted lists are
harmless.

### 4. Reusable controls

**Drag-and-drop cards and accordions.** Any container with
`data-sortable="list-id"` becomes reorderable: give each child
`class="sortable-item"`, a `data-sortable-id`, and a grip
(`<span class="sort-handle" role="button" tabindex="0">`). Mouse, pen, touch
and keyboard (Up, Down, Home, End on the grip) all work, and the order is
saved in `config.json` under `order`. It works for cards (Dashboard, Cards
tab) and for accordion items (Panels tab), where the open or closed state of
each panel (`data-panel-id`) is saved too. A button with
`data-reset-sortable="list-id"` restores the original order. Copy an existing
list from `ui/index.html` as the starting point.

**Charts.** `ui/js/charts.js` is a small offline SVG chart library: column,
stacked, horizontal bar, line, area, pie, doughnut, ring, heatmap and spark
charts, coloured by the current theme, with tooltips, keyboard reading and a
table view. A chart is an element with `data-chart="line"` (or another type)
and its data as JSON in `data-config`, set before the page finishes loading
(charts are drawn on `DOMContentLoaded`); for a chart added later, call
`Charts.init(element)`. Call `Charts.update(element, config)` to redraw with
new data.
`ui/js/charts_page.js` shows the data format for each example; copy a card
from the Charts tab to start.

**Search.** The search box in the vertical menu (Ctrl+K) jumps to any place
listed in `search.json`. Every tab is found by its name automatically, but
**to make a section findable, give its element an `id` and add an entry**:

    { "label": "Invoices table", "page": "tables", "target": "search-invoices",
      "keywords": ["billing", "payments"], "icon": "receipt" }

`page` is the tab id without `tab-`, and `target` is the element's id. Without
a `target` the search can only open the page. Target the most useful element:
a search box or form field gets keyboard focus; a card, panel or section is
scrolled to and outlined. Targets inside a collapsed accordion panel open the
panel. Ship new entries in `src-tauri/search.default.json`; it is written as
`search.json` only when that file is missing.

**Options controls.** The Options tab can show switches, checkboxes, radio
buttons, text boxes, number boxes, sliders, list groups, selects and buttons,
all defined in `options.json` with no code. New settings are stored under
`extras` in `config.json`, and your code reads them from `config.extras`.

### 5. The example options do nothing

The **Examples** group on the Options tab (Nickname, Notes, Units, Start
page, Layout, Volume, Read-only text and its Restore defaults button) only
demonstrates each Bootstrap control. Their values are saved, but nothing in
the app reads them; the Volume slider controls no sound. Delete those entries
from `src-tauri/options.default.json`, or reuse one as the model for a real
setting. Every other option on the tab works.

### 6. Rules that keep it fast and consistent

- **No shadows or blur.** `box-shadow`, `text-shadow` and `backdrop-filter`
  made the maximised window lag; use borders and background tints for depth.
- The interface is embedded at build time: any HTML, CSS or JavaScript change
  needs a rebuild (`./build.sh` or `./run.sh --build`).
- `./build.sh` copies the result into `dist/` and keeps the build it
  replaces as `dist/rust-scaffold.previous`. Use the same build command
  every time: each different set of flags adds a full copy of the build to
  `src-tauri/target`.
- No inline `style=""` (the content security policy blocks it). Put styles in
  the matching file under `ui/css/`, using the tokens in `variables.css`.
- Validate every new `config.json` key in `src-tauri/src/config.rs`.
- `DEBUG_MODE` in `src-tauri/src/lib.rs` (false by default) writes
  `debug.log` in the settings folder when true.

## Known limitations

- **No shadows or blur.** Even one small shadow on cards and buttons made a
  maximised window lag on the test machine. That test was made before GPU
  rendering was enabled and has not been repeated with it. The stylesheets use borders and background tints for depth instead;
  Bootstrap's built-in shadows are switched off in `ui/css/bootstrap-flat.css`.
  Drag and resize performance and Windows have not been remeasured.
- **Tray double-click** on Linux needs a panel with a StatusNotifier host
  (LXQt, KDE, and GNOME with an extension); the tray menu works everywhere.
- **Transparency** needs a compositor on X11: start the app with `run.sh`,
  which starts picom (see [picom](#transparent-rounded-corners-on-linux-picom)).
- **GPU rendering** is only enabled for the NVIDIA proprietary driver with
  kernel mode setting on; elsewhere the CPU path is used.
- **Windows** support is written but has not been tested.

## Licence

Apache License 2.0.

## Credits

Built with [Tauri](https://tauri.app), [Rust](https://www.rust-lang.org),
[Bootstrap](https://getbootstrap.com) and
[Bootstrap Icons](https://icons.getbootstrap.com).
