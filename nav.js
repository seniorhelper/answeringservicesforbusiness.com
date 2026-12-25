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
/* Phone bar: call or ask for help. Shows after the first screen, steps aside for the form, the footer and typing. */
(function () {
  "use strict";
  var main = document.getElementById("main"); if (!main || !("IntersectionObserver" in window)) { return; }
  var form = document.getElementById("quote"), first = document.querySelector(".catch,.hero"), foot = document.querySelector("footer"), on = {}; if (!form || !first) { return; }
  var b = document.createElement("div"), c = document.createElement("a"), g = document.createElement("a"); b.className = "bar"; b.setAttribute("role", "group"); b.setAttribute("aria-label", "Get help"); b.hidden = true;
  c.href = "tel:+18004818638"; c.textContent = "Call us"; g.href = "#" + (document.getElementById("audit") ? "audit" : "quote-form"); g.textContent = document.getElementById("audit") ? "Free missed-call audit" : form.querySelector("button[type=submit]").textContent; b.append(c, g); document.body.append(b);
  function show() { b.hidden = !!(on.first || on.form || on.foot || on.type); }
  new IntersectionObserver(function (es) { es.forEach(function (e) { on[e.target === first ? "first" : e.target === foot ? "foot" : "form"] = e.isIntersecting; }); show(); }).observe(first);
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { on[e.target === foot ? "foot" : "form"] = e.isIntersecting; }); show(); }); io.observe(form); if (foot) { io.observe(foot); }
  document.addEventListener("focusin", function (e) { on.type = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/checkbox/.test(e.target.type); show(); }); document.addEventListener("focusout", function () { on.type = false; show(); });
})();
