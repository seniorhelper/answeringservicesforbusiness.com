/* Week planner: shows the hours nobody answers, then hands the visitor's own numbers to the audit form. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, map = $("wk-map"); if (!map) { return; }
  var D = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], a = $("wk-a"), b = $("wk-b"), gap = $("wk-gap"), days = $("wk-days"), cells = [], i, h, note = $("message"), touched = false, auto = "";
  function hr(n) { n = n % 24; return n === 0 ? "midnight" : n === 12 ? "noon" : (n % 12) + (n < 12 ? " a.m." : " p.m."); }
  for (i = 0; i < 24; i++) { a.add(new Option(hr(i), i, i === 8, i === 8)); b.add(new Option(hr(i + 1), i + 1, i === 16, i === 16)); }
  D.forEach(function (d, k) { var l = document.createElement("label"), c = document.createElement("input"), s = document.createElement("span"); c.type = "checkbox"; c.checked = k < 5; c.id = "wk-d" + k; s.textContent = d; l.append(c, s); days.append(l); });
  D.forEach(function (d) { var r = document.createElement("div"), n = document.createElement("b"); r.className = "r"; n.textContent = d; r.append(n); for (h = 0; h < 24; h++) { var c = document.createElement("i"); cells.push(c); r.append(c); } map.append(r); });
  var ax = document.createElement("div"); ax.className = "ax"; ["midnight", "6 a.m.", "noon", "6 p.m."].forEach(function (t) { var s = document.createElement("span"); s.textContent = t; ax.append(s); }); map.append(ax);
  function run() {
    var s = +a.value, e = +b.value, lit = 0, on = [], k, t, dark; if (e <= s) { e += 24; }
    var L = new Array(168).fill(false);
    D.forEach(function (d, k) { if ($("wk-d" + k).checked) { on.push(d); for (h = s; h < e; h++) { t = h % 24; if (!(gap.checked && t >= 10 && t < 14)) { L[(k * 24 + h) % 168] = true; } } } });
    for (k = 0; k < 168; k++) { cells[k].className = L[k] ? "on" : ""; if (L[k]) { lit++; } } dark = 168 - lit;
    $("wk-n").textContent = dark; $("wk-t").textContent = dark === 1 ? "of 168 hours a week goes to voicemail" : "of 168 hours a week go to voicemail";
    var tip = $("wk-tip"), link = $("wk-link");
    if (!dark) { tip.textContent = "Every hour is covered. The next question is what it costs you."; link.textContent = "Compare plan prices"; link.href = "/answering-service-cost/"; }
    else if (gap.checked) { tip.textContent = "Your job-site hours are dark too. That is what an AI receptionist or a live service is for."; link.textContent = "See it for contractors"; link.href = "/ai-receptionist-for-contractors/"; }
    else { tip.textContent = "You may not need all of them. Start with the evenings and weekends your customers call."; link.textContent = "Ways to cover nights"; link.href = "/after-hours-answering-service/"; }
    auto = "Someone answers " + (on.length ? hr(s) + " to " + hr(e) + " on " + on.join(", ") + (gap.checked ? ", but we miss calls from 10 to 2" : "") : "no hours right now") + ". " + dark + " of 168 hours are not covered.";
  }
  function fill(text) { if (note && (!note.value || note.dataset.auto === note.value)) { note.value = text; note.dataset.auto = text; } }
  $("wk-set").addEventListener("input", run); $("wk-set").addEventListener("submit", function (e) { e.preventDefault(); });
  $("wk-go").addEventListener("click", function () { fill(auto); });
  var cg = $("calc-go"); if (cg) { cg.addEventListener("click", function () { fill("About " + $("c-calls").value + " new-customer calls a week, " + $("c-miss").value + "% to voicemail, average job $" + $("c-value").value + "."); }); }
  run();
})();
