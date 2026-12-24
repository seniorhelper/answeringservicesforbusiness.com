/* Copy buttons: <button class="copy" data-copy="id-of-text">. */
(function () {
  "use strict";
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (b) {
    var label = b.textContent, box = document.getElementById(b.getAttribute("data-copy"));
    function done(ok) { b.textContent = ok ? "Copied" : "Selected. Press copy."; setTimeout(function () { b.textContent = label; }, 2500); }
    function pick() {
      var r = document.createRange(), s = window.getSelection(), ok = false;
      r.selectNodeContents(box); s.removeAllRanges(); s.addRange(r);
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      done(ok);
    }
    b.setAttribute("aria-live", "polite");
    b.addEventListener("click", function () {
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(box.textContent).then(function () { done(true); }, pick); } else { pick(); }
    });
  });
})();
