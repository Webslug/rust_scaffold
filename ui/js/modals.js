/* Modal page. Opening and closing is Bootstrap's own (data-bs-toggle in
   index.html); this script only shows what the confirm, form, two-step and
   side panel examples send back, and the slider values. */
(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }

  function show(id, text) {
    var el = byId(id);
    if (el) { el.textContent = text; }
  }

  function hide(el) {
    var instance = bootstrap.Modal.getInstance(el) || bootstrap.Offcanvas.getInstance(el);
    if (instance) { instance.hide(); }
  }

  function liveValue(rangeId, outputId) {
    var range = byId(rangeId);
    var output = byId(outputId);
    if (!range || !output) { return; }
    range.addEventListener("input", function () { output.textContent = range.value; });
  }

  // Confirm: which button closed it, or neither (X, Escape, backdrop).
  var confirm = byId("modal-confirm");
  if (confirm) {
    var choice = "";
    confirm.addEventListener("show.bs.modal", function () { choice = ""; });
    confirm.addEventListener("click", function (e) {
      var button = e.target.closest("[data-modal-choice]");
      if (button) { choice = button.dataset.modalChoice; }
    });
    confirm.addEventListener("hidden.bs.modal", function () {
      show("modal-confirm-result", choice || "Closed without an answer");
    });
  }

  // Form: Save checks the required fields, then reports and closes.
  var form = byId("modal-form-fields");
  if (form) {
    liveValue("mf-volume", "mf-volume-value");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      form.classList.add("was-validated");
      if (!form.checkValidity()) { return; }
      var contact = form.querySelector('input[name="mf-contact"]:checked');
      show("modal-form-result", "Saved: " + byId("mf-name").value + ", " + byId("mf-email").value +
        ", " + byId("mf-colour").value + ", " + (byId("mf-when").value || "no appointment") +
        ", volume " + byId("mf-volume").value + ", newsletter " + (byId("mf-news").checked ? "yes" : "no") +
        ", by " + (contact ? contact.value : "-"));
      hide(byId("modal-form"));
    });
    byId("modal-form").addEventListener("hidden.bs.modal", function () {
      form.reset();
      form.classList.remove("was-validated");
      show("mf-volume-value", byId("mf-volume").value);
    });
  }

  // Two steps: step 2 names the plan chosen in step 1; Finish reports it.
  var step2 = byId("modal-wizard-2");
  if (step2) {
    step2.addEventListener("show.bs.modal", function () {
      var plan = document.querySelector('input[name="wizard-plan"]:checked');
      show("wizard-chosen", plan ? plan.value : "-");
    });
    byId("wizard-finish").addEventListener("click", function () {
      show("modal-wizard-result", "Finished: " + byId("wizard-chosen").textContent + " plan");
      hide(step2);
    });
  }

  // Left panel: choosing a place marks it and closes the panel.
  var nav = byId("side-left-nav");
  if (nav) {
    nav.addEventListener("click", function (e) {
      var item = e.target.closest(".list-group-item");
      if (!item) { return; }
      Array.prototype.forEach.call(nav.children, function (el) {
        el.classList.toggle("active", el === item);
        if (el === item) { el.setAttribute("aria-current", "true"); } else { el.removeAttribute("aria-current"); }
      });
      show("side-left-result", "Went to " + item.textContent.trim());
      hide(byId("side-left"));
    });
  }

  // Right panel: Apply reports the filters and closes the panel.
  var filters = byId("side-right-filters");
  if (filters) {
    liveValue("sf-limit", "sf-limit-value");
    filters.addEventListener("submit", function (e) {
      e.preventDefault();
      var shown = Array.prototype.filter.call(filters.querySelectorAll('input[type="checkbox"]'), function (box) {
        return box.checked;
      }).map(function (box) { return box.value; });
      show("side-right-result", "Showing " + (shown.length ? shown.join(" and ") : "nothing") + ", " +
        byId("sf-sort").selectedOptions[0].textContent.toLowerCase() + ", at most " + byId("sf-limit").value);
      hide(byId("side-right"));
    });
  }
})();
