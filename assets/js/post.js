// Post page: builds the contents list from the headings, adds copy buttons to
// code blocks and lets long ones scroll from the keyboard. The post reads
// normally without it.
(function () {
  "use strict";
  var body = document.getElementById("post-body");
  var toc = document.getElementById("toc");
  var headings = Array.from(body.querySelectorAll("h2[id], h3[id]"));
  var topLevel = headings.filter(function (heading) { return heading.tagName === "H2"; });
  if (topLevel.length >= 3) headings = topLevel;

  if (headings.length >= 3) {
    var list = toc.querySelector("ol");
    var links = new Map();
    headings.forEach(function (heading) {
      var item = document.createElement("li");
      var link = document.createElement("a");
      link.href = "#" + heading.id;
      link.textContent = heading.textContent;
      item.appendChild(link);
      list.appendChild(item);
      links.set(heading, link);
    });

    var wide = window.matchMedia("(min-width: 1080px)");
    var fit = function () { toc.open = wide.matches; };
    wide.addEventListener("change", fit);
    fit();
    toc.hidden = false;
    list.addEventListener("click", function () { if (!wide.matches) toc.open = false; });

    var mark = function () {
      var current = headings[0];
      headings.forEach(function (heading) {
        if (heading.getBoundingClientRect().top < 140) current = heading;
      });
      links.forEach(function (link, heading) {
        if (heading === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    };
    window.addEventListener("scroll", mark, { passive: true });
    mark();
  }

  body.querySelectorAll("pre").forEach(function (block) {
    if (block.scrollWidth > block.clientWidth) block.tabIndex = 0;
    if (!navigator.clipboard) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "copy-code";
    button.textContent = "Copy";
    var frame = document.createElement("div");
    frame.className = "code-frame";
    block.replaceWith(frame);
    frame.append(block, button);
    button.addEventListener("click", function () {
      navigator.clipboard.writeText(block.textContent).then(
        function () { button.textContent = "Copied"; },
        function () { button.textContent = "Copy failed"; }
      ).then(function () {
        setTimeout(function () { button.textContent = "Copy"; }, 2000);
      });
    });
  });
})();
