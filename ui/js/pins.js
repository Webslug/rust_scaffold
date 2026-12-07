/* Dashboard pins. config.pins (checked by Rust, src-tauri/src/config.rs)
   lists what is pinned, in the order shown: {"type": ..., "ref": ...}.
   Each type registers a renderer that draws the card body:

     window.AppPins.register("my-type", {
       icon: "bootstrap-icon-name",
       draw: function (ref, body) { ... return a promise or nothing }
     });

   A renderer may also give title(ref), and icon may be a function of ref.

   wire(button, type, ref, name) turns any .pin-toggle button elsewhere
   (Jobs section headers, editors) into a pin for type and ref.

   Built in here: "options-group", one group from the Options tab with its
   real controls, which save the moment they change; and "job", a trigger,
   schedule or action from the Jobs tab ("trigger:NAME" and so on) with its
   On switch, latest reading or result, Fire now, Run now or Run, and Edit,
   kept up to date by the same live updates as the Jobs page; and
   "jobs-section", a whole Triggers, Schedules or Actions list. Cards are dragged to
   reorder (the pins list itself is reordered and saved) and the pin button
   on a card unpins it. The Dashboard is redrawn when the config loads, when
   the Dashboard tab is shown and after every pin change, so it always
   shows the saved values. */
(function () {
  "use strict";

  var SAVE_AFTER_MS = 400;   // typing and slider drags are saved once they pause

  var box = document.getElementById("dashboard-pins");
  var tab = document.getElementById("tab-dashboard");
  var types = {};
  var optionsReply = null;   // options.json, read once per redraw

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  function current() {
    var config = window.AppConfig && window.AppConfig.get();
    return config && Array.isArray(config.pins) ? config.pins : [];
  }

  function indexOf(type, ref) {
    var list = current();
    for (var i = 0; i < list.length; i++) {
      if (list[i].type === type && list[i].ref === ref) { return i; }
    }
    return -1;
  }

  function store(list) {
    return window.AppConfig.commit({ pins: list }).then(render);
  }

  function rename(type, oldRef, newRef) {
    var list = current().slice();
    var at = indexOf(type, oldRef);
    if (at === -1 || indexOf(type, newRef) !== -1) { return Promise.resolve(); }
    list[at] = { type: type, ref: newRef };
    return store(list);
  }

  function toggle(type, ref) {
    var list = current().slice();
    var at = indexOf(type, ref);
    if (at === -1) { list.push({ type: type, ref: ref }); }
    else { list.splice(at, 1); }
    return store(list);
  }

  /* ---- drawing */

  function unpinButton(pin, card) {
    var button = el("button", "pin-toggle active");
    button.type = "button";
    var text = "Unpin " + pin.ref + " from the Dashboard";
    button.title = text;
    button.setAttribute("aria-label", text);
    button.setAttribute("aria-pressed", "true");
    var icon = el("i", "bi bi-pin-angle-fill");
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);
    button.addEventListener("click", function () {
      toggle(pin.type, pin.ref).catch(function (err) { statusOf(card).textContent = "Not saved: " + err; });
    });
    return button;
  }

  function statusOf(card) { return card.querySelector(".pin-status"); }

  function pinCard(pin, index) {
    var type = types[pin.type];
    var card = el("section", "card card-custom sortable-item pin-card");
    card.setAttribute("data-sortable-id", "pin-" + index);
    card.setAttribute("aria-label", pin.ref);
    var header = el("div", "card-header");
    var handle = el("span", "sort-handle");
    handle.setAttribute("role", "button");
    handle.tabIndex = 0;
    handle.setAttribute("aria-label", "Reorder the " + pin.ref + " card");
    handle.title = "Drag to reorder, or press Up and Down";
    var grip = el("i", "bi bi-grip-vertical");
    grip.setAttribute("aria-hidden", "true");
    handle.appendChild(grip);
    var title = el("h2", "h6 card-header-title mb-0");
    var iconName = !type ? "question-circle" : typeof type.icon === "function" ? type.icon(pin.ref) : type.icon;
    var icon = el("i", "bi bi-" + iconName + " me-2");
    icon.setAttribute("aria-hidden", "true");
    title.appendChild(icon);
    title.appendChild(document.createTextNode(type && type.title ? type.title(pin.ref) : pin.ref));
    header.appendChild(handle);
    header.appendChild(title);
    header.appendChild(unpinButton(pin, card));
    var body = el("div", "card-body");
    var status = el("p", "pin-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    card.appendChild(header);
    card.appendChild(body);
    card.appendChild(status);
    if (!type) {
      body.appendChild(el("p", "card-text", "This kind of pin (" + pin.type + ") is not known to this version."));
      return card;
    }
    Promise.resolve().then(function () { return type.draw(pin.ref, body, status, index); }).catch(function (err) {
      body.textContent = "";
      body.appendChild(el("p", "card-text", "Could not draw this pin: " + err));
    });
    return card;
  }

  /* ---- pin buttons elsewhere in the page (Jobs section headers, editors).
     wire() makes a .pin-toggle button show and flip one pin; every wired
     button is refreshed after each change, so they never disagree. */

  var wired = [];

  function showWired(w) {
    var on = indexOf(w.type, w.ref) !== -1;
    var icon = w.button.querySelector("i") || w.button.appendChild(el("i"));
    icon.className = "bi " + (on ? "bi-pin-angle-fill" : "bi-pin-angle");
    icon.setAttribute("aria-hidden", "true");
    w.button.classList.toggle("active", on);
    w.button.setAttribute("aria-pressed", on ? "true" : "false");
    var text = (on ? "Unpin " : "Pin ") + w.name + (on ? " from" : " to") + " the Dashboard";
    w.button.title = text;
    w.button.setAttribute("aria-label", text);
  }

  function wire(button, type, ref, name) {
    var w = null;
    wired.forEach(function (x) { if (x.button === button) { w = x; } });
    if (!w) {
      w = { button: button };
      wired.push(w);
      button.addEventListener("click", function () {
        if (!w.ref) { return; }
        toggle(w.type, w.ref).catch(function () { showWired(w); });
      });
    }
    w.type = type;
    w.ref = ref;
    w.name = name;
    showWired(w);
  }

  function render() {
    wired.forEach(function (w) { if (w.ref) { showWired(w); } });
    if (!box || !window.AppConfig || !window.AppConfig.get()) { return; }
    optionsReply = null;
    jobCards = [];
    box.textContent = "";
    var list = current();
    if (!list.length) {
      box.appendChild(el("p", "pins-empty",
        "Nothing pinned yet. Press the pin button on a group in Options to keep it here."));
      return;
    }
    // A new list element each time: Sortable listens on the element itself.
    var cards = el("div", "sortable-list sortable-list-cards");
    cards.setAttribute("data-sortable", "dashboard-pins");
    list.forEach(function (pin, i) { cards.appendChild(pinCard(pin, i)); });
    box.appendChild(cards);
    window.AppLayout.sortable(cards, function (listId, ids) {
      var before = current();
      var after = ids.map(function (id) { return before[Number(id.slice(4))]; });
      store(after).catch(function () { render(); });
    });
  }

  function register(type, renderer) { types[type] = renderer; }

  /* ---- built-in type: a group from the Options tab */

  // Controls that save at once: each change is saved after a short pause.
  function instantForm(status) {
    var timers = {};
    return {
      setters: {},
      bad: function (key, isBad) {
        if (isBad) { clearTimeout(timers[key]); status.textContent = "Not saved: the value is out of range."; }
      },
      change: function (key, value) {
        clearTimeout(timers[key]);
        status.textContent = "";
        timers[key] = setTimeout(function () {
          var changes = {};
          changes[key] = value;
          window.AppConfig.commit(changes).then(function () {
            status.textContent = "Saved.";
          }, function (err) {
            status.textContent = "Not saved: " + err;
          });
        }, SAVE_AFTER_MS);
      }
    };
  }

  register("options-group", {
    icon: "sliders",
    draw: function (ref, body, status, index) {
      if (!window.AppOptions) { throw "the Options page is not loaded"; }
      optionsReply = optionsReply || window.AppOptions.fetch();
      return optionsReply.then(function (reply) {
        var drawn = window.AppOptions.drawGroup(reply, ref, body, instantForm(status), "pin-" + index + "-");
        if (!drawn) {
          body.appendChild(el("p", "card-text", "There is no group called " + ref + " in options.json any more."));
        }
      });
    }
  });

  /* ---- built-in type: a trigger, schedule or action from the Jobs tab */

  var JOB_ICONS = { trigger: "lightning-charge", schedule: "calendar-event", action: "play-circle" };
  var JOB_WORDS = { trigger: "Trigger", schedule: "Schedule", action: "Action" };
  var jobCards = [];       // {section, name, body, status} of the job cards on show
  var jobsWatched = false;
  var jobsLoaded = false;  // true once a real reply (with its file path) arrived

  function splitRef(ref) {
    var at = ref.indexOf(":");
    return { section: ref.slice(0, at), name: ref.slice(at + 1) };
  }

  function smallButton(icon, text, label) {
    var b = el("button", "btn btn-secondary btn-sm");
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label);
    var i = el("i", "bi " + icon + " me-1");
    i.setAttribute("aria-hidden", "true");
    b.appendChild(i);
    b.appendChild(document.createTextNode(text));
    return b;
  }

  function jobFacts(section, item, page) {
    var lines = [];
    if (section === "trigger") {
      lines.push(item.watching);
      lines.push("when it " + item.when + ", checked every " + page.everyWords(item.every_seconds));
      if (item.checking) { lines.push("checking now"); }
      else if (item.last_error) { lines.push("could not read: " + item.last_error); }
      if (item.last_value) { lines.push({ value: item.last_value.text === "" ? "(empty)" : item.last_value.text }); }
      else if (!item.checking && !item.last_error) { lines.push(item.enabled ? "not read yet" : "off"); }
      if (item.last_checked_ms) { lines.push("checked " + page.when(item.last_checked_ms)); }
    } else if (section === "schedule") {
      lines.push(item.when);
      lines.push("next: " + (!item.enabled ? "off" : item.next_ms ? page.when(item.next_ms) : "never again"));
      lines.push(item.max_runs ? "ran " + item.runs + " of " + item.max_runs : "ran " + page.plural(item.runs, "time"));
    } else {
      lines.push(item.summary);
      var last = item.history.length ? item.history[item.history.length - 1] : null;
      if (item.running.length) { lines.push("running now"); }
      else if (last) {
        var st = page.states[last.state] || page.states.failed;
        lines.push({ badge: st, text: page.when(last.at_ms) + ", by " + last.by });
        var detail = last.state === "done" ? (last.output || last.message) : (last.message || last.output);
        if (detail) { lines.push(detail.trim().split("\n").pop()); }
      } else { lines.push("not run yet"); }
    }
    if (item.then && item.then.length) { lines.push("then: " + item.then.join(", ")); }
    return lines;
  }

  function drawJob(card) {
    var page = window.AutomationPage;
    var body = card.body;
    body.textContent = "";
    var item = page ? page.find(card.section, card.name) : null;
    if (!item && !jobsLoaded) {
      body.appendChild(el("p", "jobs-subtle", "Loading the jobs..."));
      return;
    }
    if (!item) {
      body.appendChild(el("p", "card-text", "There is no " + (JOB_WORDS[card.section] || "job").toLowerCase() +
        " called " + card.name + " in jobs.json at the moment."));
      return;
    }
    var on = el("div", "form-check form-switch");
    var box = el("input", "form-check-input");
    box.type = "checkbox";
    box.id = "pin-job-" + jobCards.indexOf(card) + "-on";
    box.setAttribute("role", "switch");
    box.checked = item.enabled;
    var label = el("label", "form-check-label", "On");
    label.htmlFor = box.id;
    on.appendChild(box);
    on.appendChild(label);
    box.addEventListener("change", function () {
      window.__TAURI__.core.invoke("automation_set_enabled", { section: card.section, name: card.name, enabled: box.checked })
        .then(function (r) { page.apply(r); card.status.textContent = box.checked ? "Switched on." : "Switched off."; },
          function (err) { box.checked = !box.checked; card.status.textContent = "Not switched: " + err; });
    });
    body.appendChild(on);
    jobFacts(card.section, item, page).forEach(function (line) {
      if (!line) { return; }
      if (line.value !== undefined) { body.appendChild(el("div", "jobs-value", line.value)); return; }
      if (line.badge) {
        var row = el("div", "");
        row.appendChild(el("span", "badge " + line.badge.badge, line.badge.label));
        row.appendChild(el("span", "jobs-subtle", " " + line.text));
        body.appendChild(row);
        return;
      }
      body.appendChild(el("div", "jobs-subtle pin-job-line", line));
    });
    var buttons = el("div", "pin-job-buttons");
    var invoke = window.__TAURI__.core.invoke;
    var go;
    if (card.section === "trigger") {
      go = smallButton("bi-lightning-fill", "Fire now", "Fire " + card.name + " now: read it and start its actions");
      go.addEventListener("click", function () {
        go.disabled = true;
        card.status.textContent = "Reading...";
        invoke("automation_fire_trigger", { name: card.name }).then(function (value) {
          card.status.textContent = "Fired: read \"" + value.text + "\".";
        }, function (err) { card.status.textContent = "Could not fire: " + err; }).then(function () { go.disabled = false; });
      });
    } else if (card.section === "schedule") {
      go = smallButton("bi-play-fill", "Run now", "Run " + card.name + " now: start its actions");
      go.addEventListener("click", function () {
        invoke("automation_run_schedule", { name: card.name }).then(function () { card.status.textContent = "Started its actions."; },
          function (err) { card.status.textContent = "Could not run: " + err; });
      });
    } else {
      go = smallButton("bi-play-fill", "Run", "Run " + card.name + " now");
      go.addEventListener("click", function () {
        invoke("automation_run", { name: card.name }).then(function (id) { card.status.textContent = id ? "Started job #" + id + "." : "Ran."; },
          function (err) { card.status.textContent = "Could not run: " + err; });
      });
    }
    var edit = smallButton("bi-pencil", "Edit", "Edit " + card.name + " on the Jobs page");
    edit.addEventListener("click", function () {
      bootstrap.Tab.getOrCreateInstance(document.getElementById("tab-jobs")).show();
      page.open(card.section, card.name);
    });
    buttons.appendChild(go);
    buttons.appendChild(edit);
    body.appendChild(buttons);
  }

  register("job", {
    icon: function (ref) { return JOB_ICONS[splitRef(ref).section] || "list-task"; },
    title: function (ref) {
      var r = splitRef(ref);
      return r.name + " (" + (JOB_WORDS[r.section] || "job").toLowerCase() + ")";
    },
    draw: function (ref, body, status) {
      var r = splitRef(ref);
      var card = { section: r.section, name: r.name, body: body, status: status };
      jobCards.push(card);
      if (!watchJobs()) { drawJob(card); }
    }
  });

  /* ---- built-in type: a whole Jobs section ("trigger", "schedule",
     "action"): one line per entry with its state and Edit. */

  var SECTION_LISTS = { trigger: "triggers", schedule: "schedules", action: "actions" };
  var SECTION_TITLES = { trigger: "Triggers", schedule: "Schedules", action: "Actions" };

  function drawSection(card) {
    var page = window.AutomationPage;
    var body = card.body;
    body.textContent = "";
    var list = page && page.reply ? page.reply()[SECTION_LISTS[card.section]] || [] : [];
    if (!list.length) {
      body.appendChild(el("p", "jobs-subtle", jobsLoaded ? "None yet." : "Loading the jobs..."));
      return;
    }
    var rows = el("div", "pin-section-rows");
    list.forEach(function (item) {
      var row = el("div", "pin-section-row");
      var text = el("div", "pin-section-text");
      var name = el("div", "jobs-name", item.name);
      text.appendChild(name);
      var facts = jobFacts(card.section, item, page).filter(function (l) { return l && typeof l === "object"; });
      var plain = jobFacts(card.section, item, page).filter(function (l) { return typeof l === "string"; });
      if (facts.length && facts[0].value !== undefined) { text.appendChild(el("div", "jobs-value", facts[0].value)); }
      if (facts.length && facts[0].badge) {
        var line = el("div", "");
        line.appendChild(el("span", "badge " + facts[0].badge.badge, facts[0].badge.label));
        line.appendChild(el("span", "jobs-subtle", " " + facts[0].text));
        text.appendChild(line);
      }
      if (plain.length > 1) { text.appendChild(el("div", "jobs-subtle", plain[1])); }
      text.appendChild(el("div", "jobs-subtle", item.enabled ? "on" : "off"));
      var edit = smallButton("bi-pencil", "Edit", "Edit " + item.name + " on the Jobs page");
      edit.addEventListener("click", function () {
        bootstrap.Tab.getOrCreateInstance(document.getElementById("tab-jobs")).show();
        page.open(card.section, item.name);
      });
      row.appendChild(text);
      row.appendChild(edit);
      rows.appendChild(row);
    });
    body.appendChild(rows);
  }

  function watchJobs() {
    if (jobsWatched || !window.AutomationPage) { return false; }
    jobsWatched = true;
    // Every reply the Jobs page gets (a check, a run, an edit) redraws the
    // job and section cards on show.
    window.AutomationPage.onReply(function (r) {
      if (r && r.path) { jobsLoaded = true; }
      jobCards.forEach(function (c) { (c.isSection ? drawSection : drawJob)(c); });
    });
    return true;
  }

  register("jobs-section", {
    icon: function (ref) { return JOB_ICONS[ref] || "list-task"; },
    title: function (ref) { return SECTION_TITLES[ref] || ref; },
    draw: function (ref, body, status) {
      var card = { section: ref, body: body, status: status, isSection: true };
      jobCards.push(card);
      if (!watchJobs()) { drawSection(card); }
    }
  });

  // The pins in the Jobs Overview section headers.
  document.querySelectorAll(".pin-toggle[data-pin-type]").forEach(function (b) {
    wire(b, b.getAttribute("data-pin-type"), b.getAttribute("data-pin-ref"), b.getAttribute("data-pin-name"));
  });

  window.AppPins = {
    has: function (type, ref) { return indexOf(type, ref) !== -1; },
    wire: wire,
    toggle: toggle,
    rename: rename,
    register: register,
    render: render
  };

  document.addEventListener("config:loaded", render);
  if (tab) { tab.addEventListener("shown.bs.tab", render); }
})();
