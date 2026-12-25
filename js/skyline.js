// Draws the homepage skyline once, left to right, the first time someone sees
// the homepage in a visit. After that it's simply there, already drawn. The
// hidden starting state is set only here, so the finished line shows if this
// script doesn't run.
(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var phone = window.matchMedia("(max-width: 47.99875rem)").matches;
  var svg = document.querySelector(phone ? ".skyline-phone" : ".skyline-wide");
  if (!svg) return;

  // Remembered until the browser tab is closed, and marked as soon as drawing
  // starts, so leaving partway and coming back doesn't start it over.
  try {
    if (sessionStorage.getItem("skyline-drawn")) return;
    sessionStorage.setItem("skyline-drawn", "yes");
  } catch (err) { /* storage is blocked: just draw */ }

  var parts = [{ el: svg.querySelector(".skyline-line"), start: 0, duration: phone ? 2800 : 4000 }];
  var cable = svg.querySelector(".skyline-cable");
  if (cable) parts.push({ el: cable, start: 3500, duration: 1200 });

  // The line keeps a constant 1.5px width at every size (non-scaling-stroke),
  // which makes browsers measure dashes in screen pixels, not drawing units.
  // So the length is measured on screen, and again if the page is resized.
  function measure() {
    var scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
    parts.forEach(function (p) {
      p.length = p.el.getTotalLength() * scale + 2;
      p.el.style.strokeDasharray = p.length;
    });
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  var end = Math.max.apply(null, parts.map(function (p) { return p.start + p.duration; }));
  var began = null;
  measure();
  parts.forEach(function (p) { p.el.style.strokeDashoffset = p.length; });
  window.addEventListener("resize", measure);
  requestAnimationFrame(function frame(now) {
    if (began === null) began = now;
    var elapsed = now - began;
    parts.forEach(function (p) {
      var t = Math.min(Math.max((elapsed - p.start) / p.duration, 0), 1);
      p.el.style.strokeDashoffset = p.length * (1 - ease(t));
    });
    if (elapsed < end) return requestAnimationFrame(frame);
    window.removeEventListener("resize", measure);
    parts.forEach(function (p) { p.el.style.strokeDasharray = p.el.style.strokeDashoffset = ""; });
  });
})();
