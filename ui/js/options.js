/* Options tab. Draws one control per entry in options.json (checked by Rust,
   see src-tauri/src/options.rs) and edits the matching config.json value.
   options.json is read again each time the tab opens, so edits to it show up
   without a rebuild. Changes are staged until Save; only changed keys are
   saved, through window.AppConfig in app.js. Opening the tab again discards
   unsaved changes.

   The groups are an accordion: drag a group by its grip to reorder (saved
   in config.order under "options-groups"), and open or close it (saved in
   config.collapsed). The pin button on a group puts it on the Dashboard
   (js/pins.js), where the same controls are drawn by drawGroup() below
   and save at once instead of waiting for Save. */
(function () {
  "use strict";

  var invoke = window.__TAURI__.core.invoke;

  var STATUS_TEXT = {
    recreated: "options.json was larger than 1 MB, so it was treated as corrupt, kept as options.json.corrupt and replaced with defaults.",
    too_large: "options.json is larger than 1 MB and could not be replaced, so it was not loaded.",
    invalid: "options.json could not be used:",
    unreadable: "options.json could not be read or created."
  };

  var tab = document.getElementById("tab-options");
  var groupsBox = document.getElementById("options-groups");
  var problems = document.getElementById("options-problems");
  var statusLine = document.getElementById("options-status");
  var saveButton = document.getElementById("btn-options-save");
  var revertButton = document.getElementById("btn-options-revert");

  var specs = [];        // usable entries from options.json
  var original = {};     // key -> value when the tab was drawn
  var draft = {};        // key -> value as currently edited
  var invalid = {};      // key -> true while its field holds a bad value
  var form = null;       // this page's form, see makeForm
  var busy = false;

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function choicesOf(spec) {
    if (spec.choices === "themes") {
      return window.AppTheme.list().map(function (t) { return { value: t.id, label: t.label }; });
    }
    return spec.choices.map(function (c) {
      return typeof c === "string" ? { value: c, label: c } : c;
    });
  }

  function kindOf(control) {
    if (control === "switch" || control === "check") { return "bool"; }
    if (control === "number" || control === "range") { return "number"; }
    if (control === "input" || control === "text") { return "text"; }
    return "choice";
  }

  function fits(spec, value) {
    var kind = kindOf(spec.control);
    if (kind === "bool") { return typeof value === "boolean"; }
    if (kind === "number") { return typeof value === "number" && isFinite(value); }
    if (kind === "text") { return typeof value === "string"; }
    return choicesOf(spec).some(function (c) { return same(c.value, value); });
  }

  /* The value to show: the saved one if it suits the control, otherwise the
     entry's default, otherwise an empty value of the right kind. */
  function startValue(spec, config) {
    var builtIn = spec.key !== "extras" && Object.prototype.hasOwnProperty.call(config, spec.key);
    var saved = builtIn ? config[spec.key] : config.extras[spec.key];
    if (saved !== undefined && fits(spec, saved)) { return saved; }
    if (spec["default"] !== undefined) { return spec["default"]; }
    var kind = kindOf(spec.control);
    if (kind === "bool") { return false; }
    if (kind === "number") { return spec.min !== undefined ? spec.min : 0; }
    if (kind === "text") { return ""; }
    return choicesOf(spec)[0].value;
  }

  function changedKeys() {
    return Object.keys(draft).filter(function (key) {
      return !same(draft[key], original[key]);
    });
  }

  function refreshButtons() {
    var dirty = changedKeys().length > 0;
    var bad = Object.keys(invalid).length > 0;
    saveButton.disabled = busy || !dirty || bad || !window.AppConfig.canSave();
    revertButton.disabled = busy || !dirty;
  }

  function setDraft(key, value) {
    draft[key] = value;
    statusLine.textContent = "";
    refreshButtons();
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  function sizeClass(spec, fallback) {
    return "option-size-" + (spec.size || fallback);
  }

  /* ---- one builder per control type. Each adds its control to the row,
     reports changes through form.change(key, value) (and form.bad(key,
     true or false) for a number out of range), and registers a setter in
     form.setters so Revert and Restore defaults can update it. */

  function buildCheck(spec, id, row, form) {
    var wrap = el("div", spec.control === "switch" ? "form-check form-switch" : "form-check");
    var input = el("input", "form-check-input");
    input.type = "checkbox";
    input.id = id;
    if (spec.control === "switch") { input.setAttribute("role", "switch"); }
    input.disabled = spec.readonly;
    input.addEventListener("change", function () { form.change(spec.key, input.checked); });
    var label = el("label", "form-check-label", spec.label);
    label.htmlFor = id;
    wrap.appendChild(input);
    wrap.appendChild(label);
    row.appendChild(wrap);
    form.setters[spec.key] = function (v) { input.checked = v; };
  }

  function addLabel(spec, id, row) {
    var label = el("label", "form-label", spec.label);
    label.htmlFor = id;
    row.appendChild(label);
  }

  function buildText(spec, id, row, form) {
    addLabel(spec, id, row);
    var multi = spec.control === "text";
    var input = el(multi ? "textarea" : "input", "form-control " + sizeClass(spec, multi ? "full" : "md"));
    if (!multi) { input.type = "text"; }
    else { input.rows = spec.rows || 3; }
    input.id = id;
    input.readOnly = spec.readonly;
    if (spec.placeholder) { input.placeholder = spec.placeholder; }
    input.maxLength = 4000;
    input.autocomplete = "off";
    input.addEventListener("input", function () { form.change(spec.key, input.value); });
    row.appendChild(input);
    form.setters[spec.key] = function (v) { input.value = v; };
  }

  function buildNumber(spec, id, row, form) {
    addLabel(spec, id, row);
    var input = el("input", "form-control " + sizeClass(spec, "sm"));
    input.type = "number";
    input.id = id;
    input.readOnly = spec.readonly;
    if (spec.min !== undefined) { input.min = spec.min; }
    if (spec.max !== undefined) { input.max = spec.max; }
    if (spec.step !== undefined) { input.step = spec.step; }
    input.addEventListener("input", function () {
      var n = Number(input.value);
      var ok = input.value.trim() !== "" && isFinite(n) &&
        (spec.min === undefined || n >= spec.min) && (spec.max === undefined || n <= spec.max);
      input.classList.toggle("is-invalid", !ok);
      form.bad(spec.key, !ok);
      if (ok) { form.change(spec.key, n); }
    });
    row.appendChild(input);
    form.setters[spec.key] = function (v) {
      input.value = v;
      input.classList.remove("is-invalid");
      form.bad(spec.key, false);
    };
  }

  function buildRange(spec, id, row, form) {
    addLabel(spec, id, row);
    var wrap = el("div", "option-range " + sizeClass(spec, "md"));
    var input = el("input", "form-range");
    input.type = "range";
    input.id = id;
    input.min = spec.min;
    input.max = spec.max;
    input.step = spec.step !== undefined ? spec.step : "any";
    input.disabled = spec.readonly;
    var shown = el("output", "option-range-value");
    shown.htmlFor = id;
    input.addEventListener("input", function () {
      shown.textContent = input.value;
      form.change(spec.key, Number(input.value));
    });
    wrap.appendChild(input);
    wrap.appendChild(shown);
    row.appendChild(wrap);
    form.setters[spec.key] = function (v) { input.value = v; shown.textContent = v; };
  }

  function buildSelect(spec, id, row, form) {
    addLabel(spec, id, row);
    var choices = choicesOf(spec);
    var select = el("select", "form-select " + sizeClass(spec, "md"));
    select.id = id;
    select.disabled = spec.readonly;
    choices.forEach(function (c, i) {
      var option = el("option", "", c.label);
      option.value = String(i);   // index, so number values keep their type
      select.appendChild(option);
    });
    select.addEventListener("change", function () {
      form.change(spec.key, choices[Number(select.value)].value);
    });
    row.appendChild(select);
    form.setters[spec.key] = function (v) {
      choices.forEach(function (c, i) { if (same(c.value, v)) { select.value = String(i); } });
    };
  }

  function buildRadio(spec, id, row, form) {
    var group = el("fieldset", "");
    group.appendChild(el("legend", "form-label", spec.label));
    var inputs = choicesOf(spec).map(function (c, i) {
      var wrap = el("div", "form-check");
      var input = el("input", "form-check-input");
      input.type = "radio";
      input.name = id;
      input.id = id + "-" + i;
      input.disabled = spec.readonly;
      input.addEventListener("change", function () { if (input.checked) { form.change(spec.key, c.value); } });
      var label = el("label", "form-check-label", c.label);
      label.htmlFor = input.id;
      wrap.appendChild(input);
      wrap.appendChild(label);
      group.appendChild(wrap);
      return { input: input, value: c.value };
    });
    row.appendChild(group);
    form.setters[spec.key] = function (v) {
      inputs.forEach(function (r) { r.input.checked = same(r.value, v); });
    };
  }

  function buildList(spec, id, row, form) {
    var heading = el("p", "form-label", spec.label);
    heading.id = id + "-label";
    row.appendChild(heading);
    var list = el("div", "list-group " + sizeClass(spec, "md"));
    list.setAttribute("role", "group");
    list.setAttribute("aria-labelledby", heading.id);
    var items = choicesOf(spec).map(function (c) {
      var item = el("button", "list-group-item list-group-item-action", c.label);
      item.type = "button";
      item.disabled = spec.readonly;
      item.addEventListener("click", function () { form.setters[spec.key](c.value); form.change(spec.key, c.value); });
      list.appendChild(item);
      return { item: item, value: c.value };
    });
    row.appendChild(list);
    form.setters[spec.key] = function (v) {
      items.forEach(function (i) {
        var on = same(i.value, v);
        i.item.classList.toggle("active", on);
        i.item.setAttribute("aria-pressed", on ? "true" : "false");
      });
    };
  }

  function buildButton(spec, id, row, form) {
    var button = el("button", "btn btn-secondary btn-sm", spec.label);
    button.type = "button";
    button.id = id;
    button.addEventListener("click", function () {
      if (spec.action === "revert") { revert(); }
      else if (spec.action === "defaults") { restoreDefaults(); }
    });
    row.appendChild(button);
  }

  var BUILDERS = {
    "switch": buildCheck, check: buildCheck, input: buildText, text: buildText,
    number: buildNumber, range: buildRange, select: buildSelect, radio: buildRadio,
    list: buildList, button: buildButton
  };

  /* ---- actions */

  function revert() {
    Object.keys(original).forEach(function (key) {
      draft[key] = original[key];
      form.setters[key](original[key]);
    });
    statusLine.textContent = "Changes discarded.";
    refreshButtons();
  }

  /* Only entries with a default in options.json; built-in settings have
     their defaults in Rust and are left alone. */
  function restoreDefaults() {
    specs.forEach(function (spec) {
      if (!spec.key || spec.readonly || spec["default"] === undefined) { return; }
      draft[spec.key] = spec["default"];
      form.setters[spec.key](spec["default"]);
    });
    statusLine.textContent = "Defaults restored. Press Save to keep them.";
    refreshButtons();
  }

  function save() {
    var keys = changedKeys();
    if (!keys.length) { return; }
    var changes = {};
    keys.forEach(function (key) { changes[key] = draft[key]; });
    busy = true;
    refreshButtons();
    window.AppConfig.commit(changes).then(function () {
      keys.forEach(function (key) { original[key] = draft[key]; });
      statusLine.textContent = "Saved.";
    }, function (err) {
      statusLine.textContent = "Not saved: " + err;
    }).then(function () {
      busy = false;
      refreshButtons();
    });
  }

  /* ---- drawing */

  function showProblems(reply) {
    problems.textContent = "";
    var lines = reply.skipped.slice();
    var heading = STATUS_TEXT[reply.status];
    if (!heading && lines.length) { heading = "Some entries in options.json were skipped:"; }
    if (!heading) { problems.classList.add("d-none"); return; }
    problems.appendChild(el("span", "", heading));
    if (lines.length) {
      var list = el("ul", "option-skipped");
      lines.forEach(function (line) { list.appendChild(el("li", "", line)); });
      problems.appendChild(list);
    }
    problems.classList.remove("d-none");
  }

  /* ---- drawing, shared with the Dashboard */

  function groupOf(spec) { return spec.group || "Options"; }

  // Group names in the order options.json first uses them.
  function groupNames(list) {
    var names = [];
    list.forEach(function (spec) {
      if (names.indexOf(groupOf(spec)) === -1) { names.push(groupOf(spec)); }
    });
    return names;
  }

  // A short id for a group name: "Accessibility" -> "accessibility".
  function slug(name) {
    var s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
    return s || "group";
  }

  /* Draws the controls of one group into `body`. Ids start with idPrefix so
     a group can be drawn twice (Options page and Dashboard) without clashes.
     With noButtons, Revert and Restore defaults are left out (they belong to
     the Options page's Save). Returns the number of controls drawn. */
  function drawGroup(list, name, body, aForm, idPrefix, config, noButtons) {
    var drawn = 0;
    list.forEach(function (spec, index) {
      if (groupOf(spec) !== name || (noButtons && spec.control === "button")) { return; }
      var id = idPrefix + (spec.key || "button-" + index);
      var row = el("div", "option-row");
      BUILDERS[spec.control](spec, id, row, aForm);
      if (spec.help) {
        var help = el("small", "form-text", spec.help);
        help.id = id + "-help";
        row.appendChild(help);
        var target = row.querySelector("input, select, textarea, .list-group, fieldset, button");
        if (target) { target.setAttribute("aria-describedby", help.id); }
      }
      body.appendChild(row);
      if (spec.key) { aForm.setters[spec.key](startValue(spec, config)); }
      drawn += 1;
    });
    return drawn;
  }

  /* A pin toggle for a group header. Shows whether the group is pinned and
     flips it on click. */
  function pinButton(name) {
    var button = el("button", "pin-toggle");
    button.type = "button";
    var icon = el("i", "bi");
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);
    function show() {
      var on = window.AppPins ? window.AppPins.has("options-group", name) : false;
      icon.className = "bi " + (on ? "bi-pin-angle-fill" : "bi-pin-angle");
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      var text = (on ? "Unpin " : "Pin ") + name + (on ? " from" : " to") + " the Dashboard";
      button.title = text;
      button.setAttribute("aria-label", text);
    }
    button.addEventListener("click", function () {
      if (!window.AppPins) { return; }
      window.AppPins.toggle("options-group", name).then(show, function (err) {
        statusLine.textContent = "Not saved: " + err;
      });
    });
    show();
    return button;
  }

  function accordionItem(name) {
    var id = slug(name);
    var item = el("div", "accordion-item sortable-item");
    item.setAttribute("data-sortable-id", id);
    var header = el("h2", "accordion-header");
    var handle = el("span", "sort-handle");
    handle.setAttribute("role", "button");
    handle.tabIndex = 0;
    handle.setAttribute("aria-label", "Reorder the " + name + " group");
    handle.title = "Drag to reorder, or press Up and Down";
    var grip = el("i", "bi bi-grip-vertical");
    grip.setAttribute("aria-hidden", "true");
    handle.appendChild(grip);
    var toggle = el("button", "accordion-button", name);
    toggle.type = "button";
    toggle.setAttribute("data-bs-toggle", "collapse");
    toggle.setAttribute("data-bs-target", "#options-panel-" + id);
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-controls", "options-panel-" + id);
    header.appendChild(handle);
    header.appendChild(toggle);
    header.appendChild(pinButton(name));
    var panel = el("div", "accordion-collapse collapse show");
    panel.id = "options-panel-" + id;
    panel.setAttribute("data-panel-id", "options-" + id);
    var body = el("div", "accordion-body");
    panel.appendChild(body);
    item.appendChild(header);
    item.appendChild(panel);
    return { item: item, body: body };
  }

  function render(reply) {
    var config = window.AppConfig.get();
    specs = reply.options;
    original = {};
    draft = {};
    invalid = {};
    form = {
      setters: {},
      change: setDraft,
      bad: function (key, isBad) {
        if (isBad) { invalid[key] = true; } else { delete invalid[key]; }
        refreshButtons();
      }
    };
    groupsBox.textContent = "";
    showProblems(reply);
    if (!config) { return; }

    // A new list element each time: Sortable listens on the element itself.
    var list = el("div", "accordion accordion-custom sortable-list options-accordion");
    list.setAttribute("data-sortable", "options-groups");
    groupNames(specs).forEach(function (name) {
      var parts = accordionItem(name);
      drawGroup(specs, name, parts.body, form, "opt-", config, false);
      list.appendChild(parts.item);
    });
    specs.forEach(function (spec) {
      if (!spec.key) { return; }
      original[spec.key] = startValue(spec, config);
      draft[spec.key] = original[spec.key];
    });
    groupsBox.appendChild(list);
    window.AppLayout.sortable(list);
    window.AppLayout.restoreCollapsed(list);
    statusLine.textContent = window.AppConfig.canSave() ? "" : "Saving is disabled; see the warning above.";
    refreshButtons();
    // search.js waits for this before jumping to a control on this page.
    document.dispatchEvent(new CustomEvent("page:rendered", { detail: { page: "options" } }));
  }

  function load() {
    invoke("get_options").then(render).catch(function (err) {
      groupsBox.textContent = "";
      problems.textContent = "Could not load options: " + err;
      problems.classList.remove("d-none");
    });
  }

  /* Used by js/pins.js to draw a pinned group on the Dashboard. */
  window.AppOptions = {
    fetch: function () { return invoke("get_options"); },
    groupNames: function (reply) { return groupNames(reply.options); },
    drawGroup: function (reply, name, body, aForm, idPrefix) {
      return drawGroup(reply.options, name, body, aForm, idPrefix, window.AppConfig.get(), true);
    },
    pinButton: pinButton
  };

  saveButton.addEventListener("click", save);
  revertButton.addEventListener("click", revert);
  tab.addEventListener("shown.bs.tab", load);
})();
