// Case study pages: the hiding header, the "On this page" menus and the image viewer.
(function () {
  "use strict";
  var root = document.documentElement;
  var header = document.querySelector(".site-header");
  var pageMenu = document.querySelector(".page-menu");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // An image shown in two places is only in the page once
  function copyImages() {
    document.querySelectorAll("img[data-copy-of]").forEach(function (img) {
      var src = document.getElementById(img.dataset.copyOf).src;
      if (img.src !== src) img.src = src;
    });
  }
  copyImages();

  // On the published site, images below the top of the page come in their own
  // locked files (scripts/lock-images.js). Fetch them all right away, top to
  // bottom, and unlock each with the key inside this page. If the connection
  // drops, keep trying.
  var locked = document.querySelectorAll("img[data-locked]");
  if (locked.length) {
    var bytes = document.querySelector('meta[name="image-key"]').content.match(/../g).map(function (h) { return parseInt(h, 16); });
    var imageKey = crypto.subtle.importKey("raw", new Uint8Array(bytes), "AES-GCM", false, ["decrypt"]);
    var folder = location.pathname.replace(/[^/]*$/, "");
    var fetchImage = function (img, tries) {
      Promise.all([imageKey, fetch(folder + img.dataset.locked).then(function (r) {
        if (!r.ok) throw new Error("Image not found");
        return r.arrayBuffer();
      })]).then(function (got) {
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: got[1].slice(0, 12) }, got[0], got[1].slice(12));
      }).then(function (image) {
        img.src = URL.createObjectURL(new Blob([image], { type: "image/webp" }));
        img.removeAttribute("data-locked");
        copyImages();
        if (viewer.open && set[at].dataset.image === img.id) picture.src = img.src;
      }).catch(function () {
        setTimeout(fetchImage, Math.min(1000 * Math.pow(2, tries), 30000), img, tries + 1);
      });
    };
    locked.forEach(function (img) { fetchImage(img, 0); });
  }

  // Findings print open, then go back to how the reader had them
  var printedOpen = [];
  window.addEventListener("beforeprint", function () {
    printedOpen = Array.prototype.slice.call(document.querySelectorAll(".finding:not([open])"));
    printedOpen.forEach(function (finding) { finding.open = true; });
  });
  window.addEventListener("afterprint", function () {
    printedOpen.forEach(function (finding) { finding.open = false; });
    printedOpen = [];
  });

  // A table too wide for the screen can be scrolled with the keyboard as well
  function markScrollAreas() {
    document.querySelectorAll(".scroll-area").forEach(function (area) {
      if (area.scrollWidth <= area.clientWidth) return ["tabindex", "role", "aria-label"].forEach(function (name) { area.removeAttribute(name); });
      area.tabIndex = 0;
      area.setAttribute("role", "region");
      area.setAttribute("aria-label", area.dataset.label || area.previousElementSibling.textContent);
    });
  }
  window.addEventListener("resize", markScrollAreas);
  document.fonts.ready.then(markScrollAreas);

  // Header: hides as soon as you scroll down past it. After that, 60px of steady
  // scrolling one way hides it or brings it back, so small nudges don't.
  header.classList.add("can-hide");
  var last = Math.max(0, window.scrollY), run = 0, atTop = last <= header.offsetHeight, jumping = 0;
  function setHidden(hidden) {
    header.classList.toggle("is-hidden", hidden);
    placeMenus();
  }
  // The menus move down while the header shows, so they never sit under it
  function placeMenus() {
    var shown = !header.classList.contains("is-hidden") || header.matches(":focus-within");
    root.style.setProperty("--header-shown", shown ? "var(--header-height)" : "0px");
  }
  header.addEventListener("focusin", placeMenus);
  header.addEventListener("focusout", function () { setTimeout(placeMenus, 0); });
  function menuOpen() { return header.querySelector('[aria-expanded="true"]'); }
  window.addEventListener("scroll", function () {
    var y = Math.max(0, window.scrollY), moved = y - last, hidden = header.classList.contains("is-hidden");
    last = y;
    if (jumping) { stayHidden(); run = 0; atTop = false; return; }
    if (y <= header.offsetHeight) { run = 0; atTop = true; if (hidden) setHidden(false); return; }
    if (atTop && moved > 0 && !hidden && !menuOpen()) { atTop = false; run = 0; setHidden(true); return; }
    atTop = false;
    if (moved > 0 !== run > 0) run = 0;
    run += moved;
    if (!hidden && run > 60 && !menuOpen()) { run = 0; setHidden(true); }
    else if (hidden && run < -60) { run = 0; setHidden(false); }
  }, { passive: true });
  if (!atTop) setHidden(true);
  // During a jump the header stays out of the way, even going back up, until
  // the page stops moving or the reader scrolls
  // (older browsers don't say when that is, so there it's half a second of stillness)
  function stayHidden() {
    clearTimeout(jumping);
    jumping = setTimeout(function () { jumping = 0; }, "onscrollend" in window ? 4000 : 500);
  }
  ["scrollend", "wheel", "touchstart"].forEach(function (type) {
    window.addEventListener(type, function () { clearTimeout(jumping); jumping = 0; }, { passive: true });
  });

  // On this page: mark the section being read, in both menus
  var links = Array.prototype.slice.call(document.querySelectorAll(".side-menu a, .page-menu a"));
  var sections = Array.prototype.slice.call(document.querySelectorAll(".study-section"));
  var idOf = function (section) { return section.querySelector("h2").id; };
  function markSection() {
    // Never above the spot where jumps land, so a jump marks its own section on short screens
    var button = pageMenu.querySelector("summary").offsetHeight;
    var line = Math.max(Math.min(window.innerHeight * 0.35, 220), button ? button + 48 : 80), now = sections[0];
    sections.forEach(function (s) { if (s.getBoundingClientRect().top <= line) now = s; });
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 4) now = sections[sections.length - 1];
    links.forEach(function (a) {
      if (a.hash === "#" + idOf(now)) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", markSection, { passive: true });
  window.addEventListener("resize", markSection);
  markSection();

  // Jumps land where the section before ends, so the gap shows above the title,
  // but never so close that the "On this page" button covers it
  function jumpTo(id, smooth) {
    var section = document.getElementById(id).closest(".study-section");
    var before = sections[sections.indexOf(section) - 1];
    var top = section.getBoundingClientRect().top + window.scrollY;
    var button = pageMenu.querySelector("summary").offsetHeight;
    var land = before ? before.getBoundingClientRect().bottom + window.scrollY : top - 48;
    land = Math.max(0, Math.min(land, top - (button ? 12 + button + 24 : 24)));
    smooth = smooth && !reduceMotion.matches;
    if (Math.abs(land - window.scrollY) < 2) return;
    stayHidden();
    if (land > header.offsetHeight) setHidden(true);
    window.scrollTo({ top: land, behavior: smooth ? "smooth" : "instant" });
  }
  links.concat(Array.prototype.slice.call(document.querySelectorAll(".jump a"))).forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      pageMenu.open = false;
      if (location.hash !== a.hash) history.pushState(null, "", a.hash);
      jumpTo(a.hash.slice(1), true);
      var title = document.getElementById(a.hash.slice(1));
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    });
  });
  var arrival = performance.getEntriesByType("navigation")[0];
  var opened = location.hash.slice(1);
  if (sections.some(function (s) { return idOf(s) === opened; }) && (!arrival || arrival.type === "navigate"))
    (function land() {
      if (document.readyState !== "complete") return window.addEventListener("load", land, { once: true });
      document.fonts.ready.then(function () { setTimeout(jumpTo, 0, opened, false); });
    })();
  document.addEventListener("click", function (e) {
    if (pageMenu.open && !pageMenu.contains(e.target)) pageMenu.open = false;
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !pageMenu.open) return;
    pageMenu.open = false;
    pageMenu.querySelector("summary").focus();
  });

  // A stack of slides: the arrow sends the front slide to the back
  document.querySelectorAll(".stack").forEach(function (stack) {
    var slides = Array.prototype.slice.call(stack.querySelectorAll(".stack-slide")), turns = 0;
    stack.querySelector(".stack-next").addEventListener("click", function () {
      turns++;
      slides.forEach(function (slide, i) {
        var place = (i + turns) % slides.length, front = place === slides.length - 1;
        slide.style.setProperty("--place", place);
        slide.inert = !front;
        if (front) stack.querySelector("figcaption").textContent = slide.querySelector(".enlarge").dataset.caption;
      });
    });
  });

  // Image viewer: steps through one set of images, without looping
  var viewer = document.querySelector(".viewer");
  var frame = viewer.querySelector(".viewer-frame"), picture = frame.querySelector("img");
  var caption = viewer.querySelector(".viewer-caption"), count = viewer.querySelector(".viewer-count");
  var control = function (name) { return viewer.querySelector('[data-viewer="' + name + '"]'); };
  var set = [], at = 0, opener;
  function show(i) {
    if (i < 0 || i >= set.length) return;
    at = i;
    var from = document.getElementById(set[at].dataset.image);
    picture.src = from.src;
    picture.alt = from.alt;
    frame.style.setProperty("--ratio", from.getAttribute("width") / from.getAttribute("height"));
    caption.textContent = set[at].dataset.caption;
    count.textContent = at + 1 + " of " + set.length;
    viewer.querySelector(".viewer-controls").hidden = set.length < 2;
    control("previous").setAttribute("aria-disabled", String(at === 0));
    control("next").setAttribute("aria-disabled", String(at === set.length - 1));
  }
  document.querySelectorAll(".enlarge").forEach(function (button) {
    button.addEventListener("click", function () {
      opener = button;
      set = Array.prototype.slice.call(document.querySelectorAll('.enlarge[data-set="' + button.dataset.set + '"]'));
      show(set.indexOf(button));
      viewer.showModal();
      root.style.overflow = "hidden";
    });
  });
  viewer.addEventListener("close", function () {
    root.style.overflow = "";
    if (opener) opener.focus({ preventScroll: true });
  });
  control("close").addEventListener("click", function () { viewer.close(); });
  control("previous").addEventListener("click", function () { show(at - 1); });
  control("next").addEventListener("click", function () { show(at + 1); });
  viewer.addEventListener("click", function (e) {
    if (!e.target.closest(".viewer-frame, .viewer-caption, .viewer-controls, .viewer-button")) viewer.close();
  });
  viewer.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(at - 1);
    else if (e.key === "ArrowRight") show(at + 1);
    else return;
    e.preventDefault();
  });
  var startX = null, startY;
  viewer.addEventListener("touchstart", function (e) {
    startX = e.touches.length === 1 ? e.touches[0].clientX : null;
    startY = e.touches[0].clientY;
  }, { passive: true });
  viewer.addEventListener("touchend", function (e) {
    if (startX === null) return;
    var x = e.changedTouches[0].clientX - startX, y = e.changedTouches[0].clientY - startY;
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.5) show(at + (x < 0 ? 1 : -1));
    startX = null;
  }, { passive: true });
})();
