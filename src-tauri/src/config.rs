use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use tracing::{error, info, warn};

/// Files larger than this are never read.
pub const MAX_CONFIG_BYTES: u64 = 5 * 1024 * 1024;
const CONFIG_FILE: &str = "config.json";

const MIN_SIZE: u32 = 200;
const MAX_SIZE: u32 = 10_000;
const MAX_THEME_LEN: usize = 40;
const MAX_ID_LEN: usize = 40;
const MAX_LISTS: usize = 20;
const MAX_ITEMS_PER_LIST: usize = 50;
const MAX_COLLAPSED: usize = 100;
const MAX_TRAY_ITEMS: usize = 10;
const MAX_TRAY_LABEL_LEN: usize = 40;
const MAX_EXTRAS: usize = 100;
const MAX_EXTRA_KEY_LEN: usize = 40;
const MAX_EXTRA_TEXT_LEN: usize = 4000;
const MAX_PINS: usize = 30;
const MAX_PIN_REF_LEN: usize = 200;
/// Navigation layouts: a row of tabs, or a sidebar menu.
pub const MENU_LAYOUTS: [&str; 2] = ["horizontal", "vertical"];
/// Title bar scale in percent.
pub const TITLEBAR_SCALES: [u32; 3] = [100, 150, 200];
/// Text size in percent.
pub const TEXT_SIZES: [u32; 3] = [100, 115, 130];
/// What a custom tray menu item may do. A fixed set on purpose: config.json
/// must never be able to run arbitrary commands.
pub const TRAY_ACTIONS: [&str; 4] = ["show", "hide", "toggle", "quit"];
/// What can be pinned to the Dashboard: a group from the Options tab, one
/// trigger, schedule or action from the Jobs tab, or a whole Jobs section
/// ("trigger", "schedule" or "action").
pub const PIN_TYPES: [&str; 3] = ["options-group", "job", "jobs-section"];

/// One item pinned to the Dashboard, for example
/// `{"type": "options-group", "ref": "Accessibility"}`. The Dashboard shows
/// the pins in this order.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct Pin {
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(rename = "ref")]
    pub target: String,
}

/// One custom entry in the tray context menu.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct TrayItem {
    pub label: String,
    pub action: String,
}

/// User preferences. `#[serde(default)]` means a missing key falls back to
/// its default instead of failing the whole load.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Config {
    pub theme: String,
    pub width: u32,
    pub height: u32,
    /// Show the title bar (name, theme picker and window buttons).
    pub show_titlebar: bool,
    /// Round the window corners. Set false for a square window.
    pub rounded_corners: bool,
    /// Saved item order per sortable list: list id -> item ids.
    pub order: BTreeMap<String, Vec<String>>,
    /// Ids of accordion panels the user has collapsed (all start expanded).
    pub collapsed: Vec<String>,
    /// Start with the window hidden, living in the tray. Ignored if the tray
    /// could not be created, so the app can never become unreachable.
    pub start_minimised: bool,
    /// What hiding the window from the tray does: true takes it off the
    /// taskbar (hidden, reachable only from the tray); false minimises it to
    /// the taskbar. Without a tray the window is always minimised.
    pub hide_to_tray: bool,
    /// Custom tray menu entries, shown between Show/Hide and Quit.
    pub tray_items: Vec<TrayItem>,
    /// "vertical" (sidebar menu, the default) or "horizontal" (tabs above the page).
    pub menu_layout: String,
    /// The vertical menu is contracted to an icon strip.
    pub menu_collapsed: bool,
    /// Title bar size in percent: 100, 150 or 200.
    pub titlebar_scale: u32,
    /// Text size in percent: 100, 115 or 130.
    pub text_size: u32,
    /// Accessibility: full-strength text and borders, opaque surfaces.
    pub high_contrast: bool,
    /// Accessibility: bigger buttons, tabs and checkboxes.
    pub large_targets: bool,
    /// Accessibility: underline every link.
    pub underline_links: bool,
    /// Accessibility: a thicker keyboard focus ring.
    pub strong_focus: bool,
    /// Accessibility: no transitions or movement, whatever the system says.
    pub reduce_motion: bool,
    /// Draw the page on the GPU where the system supports it. Read once at
    /// startup, so a change applies the next time the app starts.
    pub hardware_acceleration: bool,
    /// How many of the newest errors and warnings the Errors tab keeps,
    /// 10 to 1000. Older entries are removed.
    pub error_log_max: u32,
    /// How many jobs the job queue runs at once, 1 to 3 (see jobs.rs). More
    /// wait in the queue.
    pub job_concurrency: u32,
    /// Only one running job may hold each resource a job kind names (for
    /// example "gpu"), so two model jobs never load at once. Others wait.
    pub job_resource_locks: bool,
    /// Items pinned to the Dashboard, in the order shown there.
    pub pins: Vec<Pin>,
    /// Settings defined only in options.json, unknown to this struct. Kept
    /// here so saving never drops them. Values are booleans, numbers or text.
    pub extras: BTreeMap<String, Value>,
}

impl Default for Config {
    fn default() -> Self {
        Config {
            theme: "racing-green".into(),
            width: 640,
            height: 480,
            show_titlebar: true,
            rounded_corners: true,
            order: BTreeMap::new(),
            collapsed: Vec::new(),
            start_minimised: false,
            hide_to_tray: true,
            tray_items: Vec::new(),
            menu_layout: "vertical".into(),
            menu_collapsed: false,
            titlebar_scale: 100,
            text_size: 100,
            high_contrast: false,
            large_targets: false,
            underline_links: false,
            strong_focus: false,
            reduce_motion: false,
            hardware_acceleration: true,
            error_log_max: crate::logging::DEFAULT_MAX_ENTRIES,
            job_concurrency: crate::jobs::DEFAULT_CONCURRENCY,
            job_resource_locks: true,
            pins: Vec::new(),
            extras: BTreeMap::new(),
        }
    }
}

/// Names of the built-in config.json fields, taken from the defaults.
fn built_in_keys() -> &'static Vec<String> {
    static KEYS: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
    KEYS.get_or_init(|| match serde_json::to_value(Config::default()) {
        Ok(Value::Object(map)) => map.keys().filter(|k| *k != "extras").cloned().collect(),
        _ => Vec::new(),
    })
}

/// Ids are lowercase slugs: letters, digits, hyphens, at most `max` long.
fn is_slug(id: &str, max: usize) -> bool {
    !id.is_empty()
        && id.len() <= max
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Extra keys are lowercase letters, digits and underscores, at most 40 long.
pub fn is_extra_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= MAX_EXTRA_KEY_LEN
        && key
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

/// Extra values are booleans, numbers or text. Text may hold line breaks and
/// tabs but no other control characters.
fn is_extra_value(value: &Value) -> bool {
    match value {
        Value::Bool(_) | Value::Number(_) => true,
        Value::String(text) => {
            text.chars().count() <= MAX_EXTRA_TEXT_LEN
                && !text.chars().any(|c| c.is_control() && c != '\n' && c != '\t')
        }
        _ => false,
    }
}

impl Config {
    /// Rejects values the UI should never send. Sizes are clamped; the theme
    /// must be a short slug (letters, digits, hyphens).
    pub fn validate(mut self) -> Result<Config, String> {
        if !is_slug(&self.theme, MAX_THEME_LEN) {
            return Err("invalid theme name".into());
        }
        if self.order.len() > MAX_LISTS {
            return Err("too many sortable lists".into());
        }
        for (list, items) in &self.order {
            if !is_slug(list, MAX_ID_LEN) || items.len() > MAX_ITEMS_PER_LIST {
                return Err("invalid sortable list".into());
            }
            if !items.iter().all(|id| is_slug(id, MAX_ID_LEN)) {
                return Err("invalid sortable item id".into());
            }
        }
        if self.tray_items.len() > MAX_TRAY_ITEMS {
            return Err("too many tray items".into());
        }
        for item in &self.tray_items {
            let label_ok = !item.label.trim().is_empty()
                && item.label.chars().count() <= MAX_TRAY_LABEL_LEN
                && !item.label.chars().any(char::is_control);
            if !label_ok || !TRAY_ACTIONS.contains(&item.action.as_str()) {
                return Err("invalid tray item".into());
            }
        }
        if self.collapsed.len() > MAX_COLLAPSED || !self.collapsed.iter().all(|id| is_slug(id, MAX_ID_LEN)) {
            return Err("invalid collapsed panel list".into());
        }
        // A setting an older build saved as an extra, before it became a
        // built-in field, is dropped so it is never stored twice.
        let built_in = built_in_keys();
        self.extras.retain(|key, _| !built_in.contains(key));
        if self.extras.len() > MAX_EXTRAS {
            return Err("too many extra settings".into());
        }
        for (key, value) in &self.extras {
            if !is_extra_key(key) || !is_extra_value(value) {
                return Err(format!("invalid extra setting {key:?}"));
            }
        }
        // Pins of an unknown type, with an empty, overlong or control
        // character reference, or pinned twice are dropped, not refused, so
        // one bad pin does not block saving; the list is capped.
        let mut seen: Vec<Pin> = Vec::new();
        self.pins.retain(|pin| {
            let ok = PIN_TYPES.contains(&pin.kind.as_str())
                && !pin.target.trim().is_empty()
                && pin.target.chars().count() <= MAX_PIN_REF_LEN
                && !pin.target.chars().any(char::is_control)
                && !seen.contains(pin);
            if ok {
                seen.push(pin.clone());
            }
            ok
        });
        self.pins.truncate(MAX_PINS);
        // Choice settings fall back to their default instead of failing the
        // whole file, so one mistyped value does not block saving.
        let defaults = Config::default();
        if !MENU_LAYOUTS.contains(&self.menu_layout.as_str()) {
            self.menu_layout = defaults.menu_layout;
        }
        if !TITLEBAR_SCALES.contains(&self.titlebar_scale) {
            self.titlebar_scale = defaults.titlebar_scale;
        }
        if !TEXT_SIZES.contains(&self.text_size) {
            self.text_size = defaults.text_size;
        }
        self.width = self.width.clamp(MIN_SIZE, MAX_SIZE);
        self.error_log_max = self
            .error_log_max
            .clamp(crate::logging::MIN_ENTRIES, crate::logging::MAX_ENTRIES);
        self.height = self.height.clamp(MIN_SIZE, MAX_SIZE);
        self.job_concurrency = crate::jobs::clamp_limit(self.job_concurrency);
        Ok(self)
    }
}

/// How the last load went. Ok, Created and Recreated allow saving; anything
/// else blocks it, so a file we could not read is never overwritten.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum LoadStatus {
    Ok,
    Created,
    /// Was over the size limit; set aside as `config.json.corrupt` and
    /// replaced by the defaults.
    Recreated,
    /// Was over the size limit and could not be set aside; not loaded, not changed.
    TooLarge,
    Invalid,
    Unreadable,
}

impl LoadStatus {
    pub fn saving_allowed(self) -> bool {
        matches!(self, LoadStatus::Ok | LoadStatus::Created | LoadStatus::Recreated)
    }
}

pub struct ConfigState {
    pub path: PathBuf,
    pub config: Config,
    pub status: LoadStatus,
}

/// config.json lives in the settings folder (see `settings_dir`).
pub fn config_path() -> PathBuf {
    crate::settings_dir().join(CONFIG_FILE)
}

pub fn load(path: PathBuf) -> ConfigState {
    let (config, status) = match fs::metadata(&path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            let defaults = Config::default();
            match write_atomic(&path, &defaults) {
                Ok(()) => {
                    info!("config: not found, created with defaults");
                    (defaults, LoadStatus::Created)
                }
                Err(e) => {
                    error!("config: could not create file: {e}");
                    (defaults, LoadStatus::Unreadable)
                }
            }
        }
        Err(e) => {
            error!("config: cannot stat file: {e}");
            (Config::default(), LoadStatus::Unreadable)
        }
        Ok(meta) if meta.len() > MAX_CONFIG_BYTES => {
            let size = meta.len();
            let defaults = Config::default();
            match crate::files::set_aside(&path).and_then(|aside| write_atomic(&path, &defaults).map(|()| aside)) {
                Ok(aside) => {
                    warn!(
                        "config: {size} bytes exceeds the {MAX_CONFIG_BYTES} byte limit; moved to {} and recreated with defaults",
                        aside.display()
                    );
                    (defaults, LoadStatus::Recreated)
                }
                Err(e) => {
                    error!("config: {size} bytes exceeds the {MAX_CONFIG_BYTES} byte limit and could not be replaced: {e}; not loaded");
                    (defaults, LoadStatus::TooLarge)
                }
            }
        }
        Ok(_) => match fs::read_to_string(&path) {
            Err(e) => {
                error!("config: read failed: {e}");
                (Config::default(), LoadStatus::Unreadable)
            }
            Ok(text) => match serde_json::from_str::<Config>(&text)
                .map_err(|e| e.to_string())
                .and_then(Config::validate)
            {
                Ok(config) => {
                    info!("config: loaded");
                    (config, LoadStatus::Ok)
                }
                Err(e) => {
                    warn!("config: invalid, using defaults: {e}");
                    (Config::default(), LoadStatus::Invalid)
                }
            },
        },
    };
    ConfigState { path, config, status }
}

pub fn save(state: &mut ConfigState, config: Config) -> Result<(), String> {
    if !state.status.saving_allowed() {
        warn!("config: save refused, file was not loaded cleanly");
        return Err("saving is disabled because config.json could not be loaded".into());
    }
    let config = config.validate()?;
    write_atomic(&state.path, &config).map_err(|e| {
        error!("config: save failed: {e}");
        format!("could not write config.json: {e}")
    })?;
    info!("config: saved");
    state.config = config;
    Ok(())
}

/// Writes to a temporary file then renames, so a crash mid-write cannot
/// leave a truncated config.json. Creates the folder if it was deleted.
fn write_atomic(path: &Path, config: &Config) -> std::io::Result<()> {
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    let tmp = path.with_extension("json.tmp");
    crate::files::write_new(&tmp, json)?;
    fs::rename(&tmp, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("rust_scaffold_test_{}_{name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir.join(CONFIG_FILE)
    }

    #[test]
    fn partial_file_fills_defaults() {
        let path = temp_path("partial");
        fs::write(&path, r#"{"theme":"slate"}"#).unwrap();
        let state = load(path);
        assert_eq!(state.status, LoadStatus::Ok);
        assert_eq!(state.config.theme, "slate");
        assert_eq!(state.config.width, 640);
    }

    #[test]
    fn invalid_file_blocks_saving_and_is_untouched() {
        let path = temp_path("invalid");
        fs::write(&path, "{nope").unwrap();
        let mut state = load(path.clone());
        assert_eq!(state.status, LoadStatus::Invalid);
        assert!(save(&mut state, Config::default()).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "{nope");
    }

    #[test]
    fn oversized_file_is_set_aside_and_recreated() {
        let path = temp_path("big");
        let aside = path.with_extension("json.corrupt");
        let _ = fs::remove_file(&aside);
        let big = vec![b' '; MAX_CONFIG_BYTES as usize + 1];
        fs::write(&path, &big).unwrap();
        let mut state = load(path.clone());
        assert_eq!(state.status, LoadStatus::Recreated);
        assert_eq!(fs::read(&aside).unwrap(), big, "the old file is kept as .corrupt");
        assert!(fs::metadata(&path).unwrap().len() < 4096, "a fresh default was written");
        assert!(save(&mut state, Config::default()).is_ok(), "saving works after a reset");
        assert_eq!(load(path.clone()).status, LoadStatus::Ok);

        // A second oversized file replaces the older .corrupt copy.
        fs::write(&path, vec![b'x'; MAX_CONFIG_BYTES as usize + 1]).unwrap();
        assert_eq!(load(path).status, LoadStatus::Recreated);
        assert_eq!(fs::read(&aside).unwrap()[0], b'x');
    }

    #[test]
    fn deleted_file_and_folder_are_recreated() {
        let path = temp_path("deleted");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
        let mut state = load(path.clone());
        assert_eq!(state.status, LoadStatus::Created);
        assert_eq!(load(path.clone()).status, LoadStatus::Ok);

        // Folder deleted while the app runs: the next save puts it back.
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
        assert!(save(&mut state, Config::default()).is_ok());
        assert_eq!(load(path).status, LoadStatus::Ok);
    }

    #[test]
    fn file_at_the_limit_is_still_read() {
        let path = temp_path("limit");
        let mut text = String::from(r#"{"theme":"rose"}"#);
        text.push_str(&" ".repeat(MAX_CONFIG_BYTES as usize - text.len()));
        fs::write(&path, text).unwrap();
        let state = load(path);
        assert_eq!(state.status, LoadStatus::Ok);
        assert_eq!(state.config.theme, "rose");
    }

    #[test]
    fn save_round_trips_and_clamps_sizes() {
        let path = temp_path("save");
        let mut state = load(path.clone());
        let cfg = Config { theme: "vapor".into(), width: 5, height: 99_999, ..Config::default() };
        save(&mut state, cfg).unwrap();
        let reloaded = load(path);
        assert_eq!(
            reloaded.config,
            Config { theme: "vapor".into(), width: 200, height: 10_000, ..Config::default() }
        );
    }

    #[test]
    fn pins_are_kept_in_order_and_bad_ones_dropped() {
        let pin = |kind: &str, target: &str| Pin { kind: kind.into(), target: target.into() };
        let mut cfg = Config::default();
        cfg.pins = vec![
            pin("job", "trigger:GBP price"),
            pin("options-group", "Accessibility"),
            pin("unknown", "x"),
            pin("options-group", "  "),
            pin("options-group", &"a".repeat(MAX_PIN_REF_LEN + 1)),
            pin("options-group", "bad\nname"),
            pin("options-group", "Accessibility"),
        ];
        let cfg = cfg.validate().unwrap();
        assert_eq!(cfg.pins, vec![pin("job", "trigger:GBP price"), pin("options-group", "Accessibility")]);
        let mut section = Config::default();
        section.pins = vec![pin("jobs-section", "trigger")];
        assert_eq!(section.validate().unwrap().pins, vec![pin("jobs-section", "trigger")]);

        let mut many = Config::default();
        many.pins = (0..MAX_PINS + 5).map(|i| pin("options-group", &format!("Group {i}"))).collect();
        assert_eq!(many.validate().unwrap().pins.len(), MAX_PINS);

        // JSON uses "type" and "ref"; an older file without pins loads with none.
        let parsed: Config = serde_json::from_str(r#"{"pins":[{"type":"options-group","ref":"Window"}]}"#).unwrap();
        assert_eq!(parsed.pins, vec![pin("options-group", "Window")]);
        let old: Config = serde_json::from_str(r#"{"theme":"slate"}"#).unwrap();
        assert!(old.pins.is_empty());
    }

    #[test]
    fn bad_theme_names_are_rejected() {
        for bad in ["", "../etc", "Has Space", &"a".repeat(41)] {
            let cfg = Config { theme: bad.into(), ..Config::default() };
            assert!(cfg.validate().is_err(), "accepted {bad:?}");
        }
    }

    #[test]
    fn old_config_without_new_keys_still_loads() {
        let path = temp_path("old");
        fs::write(&path, r#"{"theme":"rose","width":700,"height":500}"#).unwrap();
        let state = load(path);
        assert_eq!(state.status, LoadStatus::Ok);
        assert!(state.config.show_titlebar);
        assert!(state.config.rounded_corners);
        assert!(state.config.order.is_empty());
        assert!(state.config.collapsed.is_empty());
    }

    #[test]
    fn order_and_collapsed_round_trip() {
        let path = temp_path("order");
        let mut state = load(path.clone());
        let mut cfg = Config::default();
        cfg.show_titlebar = false;
        cfg.rounded_corners = false;
        cfg.order.insert("dashboard-cards".into(), vec!["b".into(), "a".into()]);
        cfg.collapsed = vec!["panel-one".into()];
        save(&mut state, cfg.clone()).unwrap();
        assert_eq!(load(path).config, cfg);
    }

    #[test]
    fn oversized_or_malformed_lists_are_rejected() {
        let mut too_many = Config::default();
        too_many.order.insert("l".into(), (0..51).map(|i| format!("i{i}")).collect());
        assert!(too_many.validate().is_err());

        let mut bad_id = Config::default();
        bad_id.order.insert("l".into(), vec!["Bad Id".into()]);
        assert!(bad_id.validate().is_err());

        let mut bad_collapsed = Config::default();
        bad_collapsed.collapsed = vec!["../x".into()];
        assert!(bad_collapsed.validate().is_err());

        let mut many_lists = Config::default();
        for i in 0..21 {
            many_lists.order.insert(format!("l{i}"), vec![]);
        }
        assert!(many_lists.validate().is_err());
    }

    #[test]
    fn tray_options_round_trip_and_default() {
        let old = Config::default();
        assert!(!old.start_minimised);
        assert!(old.hide_to_tray, "hiding to the tray is on by default");
        assert!(old.tray_items.is_empty());

        let path = temp_path("tray");
        let mut state = load(path.clone());
        let mut cfg = Config::default();
        cfg.start_minimised = true;
        cfg.hide_to_tray = false;
        cfg.tray_items = vec![TrayItem { label: "Hide window".into(), action: "hide".into() }];
        save(&mut state, cfg.clone()).unwrap();
        assert_eq!(load(path).config, cfg);
    }

    #[test]
    fn layout_and_accessibility_round_trip() {
        let path = temp_path("layout");
        let mut state = load(path.clone());
        let mut cfg = Config::default();
        cfg.menu_layout = "horizontal".into();
        cfg.menu_collapsed = true;
        cfg.titlebar_scale = 200;
        cfg.text_size = 130;
        cfg.high_contrast = true;
        cfg.large_targets = true;
        cfg.underline_links = true;
        cfg.strong_focus = true;
        cfg.reduce_motion = true;
        cfg.hardware_acceleration = false;
        cfg.error_log_max = 250;
        cfg.job_concurrency = 3;
        save(&mut state, cfg.clone()).unwrap();
        assert_eq!(load(path).config, cfg);
    }

    #[test]
    fn unknown_choices_fall_back_to_defaults() {
        let path = temp_path("choices");
        fs::write(&path, r#"{"theme":"rose","menu_layout":"diagonal","titlebar_scale":175,"text_size":5}"#).unwrap();
        let state = load(path);
        assert_eq!(state.status, LoadStatus::Ok);
        assert_eq!(state.config.theme, "rose");
        assert_eq!(state.config.menu_layout, "vertical");
        // Older files without the key keep GPU rendering on.
        assert!(state.config.hardware_acceleration);
        assert_eq!(state.config.titlebar_scale, 100);
        assert_eq!(state.config.text_size, 100);
        // Older files without the key keep the default error list size.
        assert_eq!(state.config.error_log_max, 100);
        assert_eq!(state.config.job_concurrency, 2);
    }

    #[test]
    fn resource_locks_default_on() {
        assert!(Config::default().job_resource_locks);
    }

    #[test]
    fn job_concurrency_is_clamped() {
        for (given, kept) in [(0, 1), (1, 1), (2, 2), (3, 3), (4, 3), (100, 3)] {
            let cfg = Config { job_concurrency: given, ..Config::default() };
            assert_eq!(cfg.validate().unwrap().job_concurrency, kept, "given {given}");
        }
    }

    #[test]
    fn error_log_max_is_clamped() {
        for (given, kept) in [(0, 10), (9, 10), (10, 10), (500, 500), (1000, 1000), (5000, 1000)] {
            let cfg = Config { error_log_max: given, ..Config::default() };
            assert_eq!(cfg.validate().unwrap().error_log_max, kept, "given {given}");
        }
    }

    #[test]
    fn bad_tray_items_are_rejected() {
        let make = |label: &str, action: &str| {
            let mut c = Config::default();
            c.tray_items = vec![TrayItem { label: label.into(), action: action.into() }];
            c
        };
        assert!(make("Run it", "rm -rf /").validate().is_err());
        assert!(make("Run it", "SHOW").validate().is_err());
        assert!(make("", "show").validate().is_err());
        assert!(make("   ", "show").validate().is_err());
        assert!(make("bad\nlabel", "show").validate().is_err());
        assert!(make(&"x".repeat(41), "show").validate().is_err());
        assert!(make("Fine", "toggle").validate().is_ok());

        let mut many = Config::default();
        many.tray_items = (0..11)
            .map(|i| TrayItem { label: format!("Item {i}"), action: "show".into() })
            .collect();
        assert!(many.validate().is_err());
    }

    #[test]
    fn extras_that_name_a_built_in_field_are_dropped() {
        let path = temp_path("extras_shadow");
        fs::write(&path, r#"{"hide_to_tray":false,"extras":{"hide_to_tray":true,"nickname":"Kim"}}"#).unwrap();
        let state = load(path);
        assert_eq!(state.status, LoadStatus::Ok);
        assert!(!state.config.hide_to_tray, "the built-in field wins");
        assert_eq!(state.config.extras.len(), 1);
        assert!(state.config.extras.contains_key("nickname"));
    }

    #[test]
    fn extras_round_trip_and_old_files_load() {
        let path = temp_path("extras");
        fs::write(&path, r#"{"theme":"rose"}"#).unwrap();
        let mut state = load(path.clone());
        assert!(state.config.extras.is_empty());
        let mut cfg = state.config.clone();
        cfg.extras.insert("nickname".into(), Value::from("Kim\nsecond line"));
        cfg.extras.insert("volume".into(), Value::from(0.75));
        cfg.extras.insert("autosave".into(), Value::from(true));
        save(&mut state, cfg.clone()).unwrap();
        assert_eq!(load(path).config, cfg);
    }

    #[test]
    fn bad_extras_are_rejected() {
        let make = |key: &str, value: Value| {
            let mut c = Config::default();
            c.extras.insert(key.into(), value);
            c
        };
        assert!(make("Nick", Value::from("x")).validate().is_err());
        assert!(make("nick-name", Value::from("x")).validate().is_err());
        assert!(make(&"a".repeat(41), Value::from("x")).validate().is_err());
        assert!(make("nick", Value::Null).validate().is_err());
        assert!(make("nick", serde_json::json!(["a"])).validate().is_err());
        assert!(make("nick", serde_json::json!({"a": 1})).validate().is_err());
        assert!(make("nick", Value::from("bell\u{7}")).validate().is_err());
        assert!(make("nick", Value::from("x".repeat(4001))).validate().is_err());
        assert!(make("nick", Value::from("x".repeat(4000))).validate().is_ok());

        let mut many = Config::default();
        for i in 0..101 {
            many.extras.insert(format!("k{i}"), Value::from(i));
        }
        assert!(many.validate().is_err());
    }
}
