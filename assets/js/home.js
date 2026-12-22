// Home page: one set of controls (subject, search, sort) drives both the shelf
// of spines and the index below it. Without JavaScript every post stays visible.
(function () {
  "use strict";
  var PAGE_SIZE = 8;

  var input = document.getElementById("search_input");
  var sort = document.getElementById("sort-order");
  var list = document.getElementById("post-list");
  var empty = document.getElementById("empty-state");
  var meta = document.getElementById("results-meta");
  var more = document.getElementById("show-all");
  var shelf = document.getElementById("shelf");
  var subjects = Array.from(document.querySelectorAll('input[name="subject"]'));
  var entries = Array.from(list.querySelectorAll(".entry"));
  var books = new Map(Array.from(shelf.querySelectorAll(".book")).map(function (book) {
    return [book.dataset.url, book];
  }));
  var expanded = false;

  function selectedSubject() {
    return subjects.find(function (radio) { return radio.checked; }).value;
  }

  function compare(a, b) {
    if (sort.value === "title-asc") return a.dataset.title.localeCompare(b.dataset.title);
    var difference = Number(a.dataset.date) - Number(b.dataset.date);
    return sort.value === "date-asc" ? difference : -difference;
  }

  function apply() {
    var tokens = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var subject = selectedSubject();
    var filtering = tokens.length > 0 || subject !== "";
    var matches = 0;

    entries.sort(compare).forEach(function (entry) {
      var text = entry.dataset.title + " " + entry.dataset.tags + " " + entry.dataset.desc;
      var match = (!subject || entry.dataset.subject === subject)
        && tokens.every(function (token) { return text.includes(token); });
      if (match) matches += 1;
      entry.hidden = !match || (!filtering && !expanded && matches > PAGE_SIZE);
      list.appendChild(entry);
      books.get(entry.querySelector("a").getAttribute("href")).classList.toggle("is-out", !match);
    });

    empty.hidden = matches > 0;
    more.hidden = filtering || expanded || matches <= PAGE_SIZE;
    meta.textContent = filtering ? matches + " of " + entries.length + " posts" : "";
  }

  function filterChanged() {
    shelf.scrollTo({ left: 0 });
    apply();
  }

  input.addEventListener("input", filterChanged);
  sort.addEventListener("change", apply);
  subjects.forEach(function (radio) { radio.addEventListener("change", filterChanged); });

  more.addEventListener("click", function () {
    var firstRevealed = entries.find(function (entry) { return entry.hidden; });
    expanded = true;
    apply();
    if (firstRevealed) firstRevealed.querySelector("a").focus({ preventScroll: true });
  });

  document.getElementById("clear-filters").addEventListener("click", function () {
    input.value = "";
    subjects[0].checked = true;
    filterChanged();
    input.focus();
  });

  // The shelf is one tab stop; arrow keys move along it.
  var spines = Array.from(shelf.querySelectorAll(".book__spine"));
  function rove(target) {
    spines.forEach(function (spine) { spine.tabIndex = spine === target ? 0 : -1; });
  }
  shelf.addEventListener("focusin", function (event) {
    var spine = event.target.closest(".book__spine");
    if (spine) rove(spine);
  });
  shelf.addEventListener("keydown", function (event) {
    var available = spines.filter(function (spine) { return !spine.closest(".is-out"); });
    var index = available.indexOf(document.activeElement);
    var next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: available.length - 1 }[event.key];
    if (index === -1 || next === undefined || !available[next]) return;
    event.preventDefault();
    available[next].focus();
  });
  function resetRove() {
    rove(spines.find(function (spine) { return !spine.closest(".is-out"); }));
  }
  input.addEventListener("input", resetRove);
  subjects.forEach(function (radio) { radio.addEventListener("change", resetRove); });

  var back = document.getElementById("shelf-back");
  var forward = document.getElementById("shelf-forward");
  function nudge(direction) {
    shelf.scrollBy({ left: direction * shelf.clientWidth * 0.7, behavior: "smooth" });
  }
  back.addEventListener("click", function () { nudge(-1); });
  forward.addEventListener("click", function () { nudge(1); });
  function updateNudge() {
    back.disabled = shelf.scrollLeft < 4;
    forward.disabled = shelf.scrollLeft + shelf.clientWidth > shelf.scrollWidth - 4;
  }
  shelf.addEventListener("scroll", updateNudge, { passive: true });
  shelf.addEventListener("transitionend", updateNudge);
  window.addEventListener("resize", updateNudge);

  // Old links use /?some+words to open a search. Tracking parameters have "=".
  var query = window.location.search.slice(1);
  if (query && !query.includes("=")) {
    try { input.value = decodeURIComponent(query.replace(/\+/g, " ")); } catch (error) { input.value = ""; }
  }

  apply();
  resetRove();
  updateNudge();
})();
