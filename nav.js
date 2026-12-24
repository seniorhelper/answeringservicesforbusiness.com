/* Phone menu. Without JavaScript the links simply stay visible. */
(function () {
  "use strict";
  var b = document.querySelector(".menu-btn"), l = document.getElementById("links");
  if (!b || !l) { return; }
  document.documentElement.classList.add("js");
  function set(open) { l.classList.toggle("open", open); b.setAttribute("aria-expanded", String(open)); b.textContent = open ? "Close" : "Menu"; }
  b.addEventListener("click", function () { set(!l.classList.contains("open")); });
  l.addEventListener("click", function (e) { if (e.target.closest("a")) { set(false); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && l.classList.contains("open")) { set(false); b.focus(); } });
})();
