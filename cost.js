/* Answering service cost calculator. Prices are published monthly plan prices as listed by BotCadence,
   which checked vendor pages between Nov 27 and Dec 22, 2026. No overage rates are guessed. */
(function (root) {
  "use strict";
  /* unit: what the plan counts. plans: [monthly price, amount included]. */
  var DATA = [
    { name: "Ruby", kind: "Live", unit: "minutes", plans: [[255, 50], [405, 100], [740, 200]] },
    { name: "Smith.ai live agents", kind: "Live", unit: "calls", plans: [[300, 30], [810, 90], [2100, 300]] },
    { name: "PATLive", kind: "Live", unit: "minutes", plans: [[349, 200]], base: 49, rate: 2.99 },
    { name: "Smith.ai AI", kind: "AI", unit: "calls", plans: [[50, 25], [150, 75], [500, 300]] },
    { name: "Rosie AI", kind: "AI", unit: "minutes", plans: [[49, 250], [149, 1000], [299, 2000]] },
    { name: "Goodcall AI", kind: "AI", unit: "callers", plans: [[79, 100]] },
    { name: "Jobber AI add-on", kind: "AI", unit: "conversations", plans: [[99, 100]] }
  ];
  function money(n) { var c = Math.round(n * 100) / 100; return "$" + c.toLocaleString("en-US", { minimumFractionDigits: c % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function quote(v, calls, minutes) {
    var need = v.unit === "minutes" ? calls * minutes : calls, best = null;
    v.plans.forEach(function (p) { if (need <= p[1] && (!best || p[0] < best.cost)) { best = { cost: p[0], why: p[1].toLocaleString("en-US") + "-" + v.unit.replace(/s$/, "") + " plan" }; } });
    if (v.rate) { var g = v.base + v.rate * need; if (!best || g < best.cost) { best = { cost: g, why: money(v.base) + " base + " + money(v.rate) + " a minute" }; } }
    return best || { cost: null, why: "Over the largest plan we have a price for (" + v.plans[v.plans.length - 1][1].toLocaleString("en-US") + " " + v.unit + ")" };
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = { DATA: DATA, quote: quote, money: money }; return; }
  var c = document.getElementById("k-calls"), m = document.getElementById("k-min"), body = document.getElementById("k-body"), sum = document.getElementById("k-sum");
  if (!c) { return; }
  function val(el, max) { var n = parseFloat(el.value); return isFinite(n) ? Math.min(Math.max(n, 0), max) : 0; }
  function cell(tag, text, cls) { var e = document.createElement(tag); e.textContent = text; if (cls) { e.className = cls; } if (tag === "th") { e.scope = "row"; } return e; }
  function run() {
    var calls = Math.round(val(c, 5000)), mins = val(m, 60);
    body.textContent = "";
    if (!calls || !mins) { sum.textContent = "Enter your calls and average minutes."; return; }
    sum.textContent = calls.toLocaleString("en-US") + " calls at " + mins + " minutes is " + (Math.round(calls * mins * 10) / 10).toLocaleString("en-US") + " minutes a month.";
    DATA.map(function (v) { return { v: v, q: quote(v, calls, mins) }; })
      .sort(function (a, b) { return (a.q.cost === null ? 1e9 : a.q.cost) - (b.q.cost === null ? 1e9 : b.q.cost); })
      .forEach(function (x) {
        var tr = document.createElement("tr");
        tr.appendChild(cell("th", x.v.name)); tr.appendChild(cell("td", x.v.kind));
        tr.appendChild(cell("td", x.q.cost === null ? "Ask for a quote" : money(x.q.cost), "num"));
        tr.appendChild(cell("td", x.q.cost === null ? "-" : money(x.q.cost / calls), "num"));
        tr.appendChild(cell("td", x.q.why)); body.appendChild(tr);
      });
  }
  c.addEventListener("input", run); m.addEventListener("input", run); run();
})(this);
