(function () {
  "use strict";
  var header = document.querySelector(".site-header");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // The header's height, for jump targets and the phone menu's maximum height
  function setHeaderHeight() {
    document.documentElement.style.setProperty("--header-height", header.getBoundingClientRect().height + "px");
  }
  setHeaderHeight();
  window.addEventListener("resize", setHeaderHeight);
  // Safari can measure it before the styles arrive, so measure again if it changes
  if ("ResizeObserver" in window) new ResizeObserver(setHeaderHeight).observe(header);

  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // Get in touch menu and phone menu
  var menus = Array.prototype.map.call(document.querySelectorAll("[data-menu]"), function (button) {
    return { button: button, panel: document.getElementById(button.dataset.menu) };
  });
  var openedAt = 0;
  function setOpen(menu, open) {
    menu.panel.hidden = !open;
    menu.button.setAttribute("aria-expanded", String(open));
    if (menu.button.dataset.labelOpen)
      menu.button.setAttribute("aria-label", open ? menu.button.dataset.labelOpen : menu.button.dataset.labelClosed);
  }
  function closeAll(except) {
    menus.forEach(function (m) { if (m !== except && !m.panel.hidden) setOpen(m, false); });
  }
  menus.forEach(function (m) {
    m.button.addEventListener("click", function () {
      closeAll(m);
      openedAt = window.scrollY;
      setOpen(m, m.panel.hidden);
    });
  });
  document.addEventListener("click", function (e) {
    menus.forEach(function (m) {
      if (m.panel.hidden || m.button.contains(e.target)) return;
      var inside = m.panel.contains(e.target);
      if (!inside || (m.panel.id === "phone-menu" && e.target.closest("a"))) setOpen(m, false);
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    menus.forEach(function (m) {
      if (m.panel.hidden) return;
      var hadFocus = m.panel.contains(document.activeElement);
      setOpen(m, false);
      if (hadFocus) m.button.focus();
    });
  });
  window.addEventListener("scroll", function () {
    if (Math.abs(window.scrollY - openedAt) > 4) closeAll();
  }, { passive: true });

  // Copy email buttons
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText)
      return navigator.clipboard.writeText(text).catch(function () { return copyOldWay(text); });
    return copyOldWay(text);
  }
  function copyOldWay(text) {
    var from = document.activeElement;
    var box = document.createElement("textarea");
    box.value = text;
    box.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.appendChild(box);
    box.select();
    var ok = document.execCommand("copy");
    box.remove();
    if (from) from.focus({ preventScroll: true });
    return ok ? Promise.resolve() : Promise.reject(new Error("Copy failed"));
  }
  document.querySelectorAll("[data-copy]").forEach(function (button) {
    var status = button.nextElementSibling;
    var timer;
    button.addEventListener("click", function () {
      copyText(button.dataset.copy).then(function () {
        button.classList.add("is-copied");
        status.textContent = status.dataset.copyStatus;
        clearTimeout(timer);
        timer = setTimeout(function () {
          button.classList.remove("is-copied");
          status.textContent = "";
        }, 2000);
      }, function () {});
    });
  });

  // Work jump: stop with the header's bottom edge on the #work marker
  function jumpToWork(smooth) {
    var marker = document.getElementById("work");
    var top = marker.getBoundingClientRect().top + window.scrollY - header.getBoundingClientRect().height;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth && !reduceMotion.matches ? "smooth" : "instant" });
  }
  if (document.getElementById("work")) {
    document.addEventListener("click", function (e) {
      var link = e.target.closest('a[href="#work"], a[href="/#work"]');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (location.hash !== "#work") history.pushState(null, "", "#work");
      jumpToWork(true);
    });
    // Going back, or reloading, returns to where the reader was instead
    var arrival = performance.getEntriesByType("navigation")[0];
    if (location.hash === "#work" && (!arrival || arrival.type === "navigate")) {
      jumpToWork(false);
      // Styles and fonts can move the marker as the page loads. Land again each time
      // the page changes size, before it's drawn so no jump shows, and once more when
      // everything is in, unless the reader has already started moving
      var moved = false;
      ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (type) {
        window.addEventListener(type, function () { moved = true; }, { passive: true, once: true });
      });
      var landAgain = function () { if (!moved) jumpToWork(false); };
      var sizes = "ResizeObserver" in window && new ResizeObserver(landAgain);
      if (sizes) { sizes.observe(header); sizes.observe(document.body); }
      document.fonts.ready.then(landAgain);
      window.addEventListener("load", function () {
        requestAnimationFrame(function () { landAgain(); if (sizes) sizes.disconnect(); });
      });
    }
  }
})();
