/* spark-fx.js — PJSparkFX  ⚡
 * A tiny holo spark burst for the site's rainbow (holo) buttons.
 *
 * Ported straight from the "Spark Button" micro-app: a canvas particle burst —
 * ~28 pink/cyan embers per hit, each with friction + gravity + a soft glow,
 * radiating out with a slight upward bias and fading as they fall.
 *
 * Shape of it:
 *   - ONE shared, lazily-created full-viewport <canvas> (pointer-events:none),
 *     appended on the first spark. Nothing exists on the page until then.
 *   - ONE delegated `pointerdown` listener on `document` — required, since
 *     several rainbow buttons (.pj-btn--go, .buy, .pj-colorpop__commit,
 *     the tray's #ago) are injected via innerHTML AFTER load.
 *   - a self-cancelling rAF loop: it (re)starts on a spark and STOPS itself the
 *     moment the last particle dies. Nothing spins at idle. (The one change from
 *     the micro-app, which ran its loop forever.)
 *
 * Colours are read LIVE from the shared tokens (--pink / --cyan) so the same
 * file drops into all three bundles unchanged (site: native; pet app: aliased
 * to --pj-*; extension: native). Vendored byte-identical into extension/ and
 * tauri-face/src/ — separate deployables, no shared static serving. Keep the
 * three copies in sync.
 *
 * Public API:
 *   PJSparkFX.spawn(x, y, {count})    — burst at viewport coords (x, y)
 *   PJSparkFX.burstFrom(el, {count})  — burst from an element's centre
 *
 * Auto-wires (click only — hover does nothing) to every rainbow button:
 *   .cta, .pj-btn--go, .pj-cta,
 *   .buy:not(.buy--soon):not(.buy--free):not(.buy--owned):not([data-mode="signup"]),
 *   .pj-colorpop__commit
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.PJSparkFX) return; // singleton — ignore a second script tag

  var REDUCED = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Every rainbow/holo BUTTON across the site, the pet app, and the extension.
  // Decorative holo rings (.tile::before, .pj-modal, tabs, …) are NOT buttons and
  // aren't listed. closest() simply won't match on pages missing a class — harmless.
  var SELECTOR = ".cta, .pj-btn--go, .pj-cta, " +
    '.buy:not(.buy--soon):not(.buy--free):not(.buy--owned):not([data-mode="signup"]), ' +
    ".pj-colorpop__commit";

  var PRESS_COUNT = 28; // the full burst on click — matches the micro-app

  // ---- colours: resolved live from the shared tokens -----------------------
  // getComputedStyle resolves the var() chain (site's native --pink, or the pet's
  // --pink:var(--pj-pink) alias) to a concrete hex the canvas can paint. Cached
  // after first read; falls back to the micro-app's literals if a token is missing.
  var PINK_FALLBACK = "#ff6ec7", CYAN_FALLBACK = "#7fe8e0";
  var _pink = null, _cyan = null;
  function token(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      if (v && v.indexOf("var(") === -1) return v; // resolved to a real value
    } catch (_) {}
    return fallback;
  }
  function pink() { return (_pink || (_pink = token("--pink", PINK_FALLBACK))); }
  function cyan() { return (_cyan || (_cyan = token("--cyan", CYAN_FALLBACK))); }

  // ---- the shared canvas (lazy) --------------------------------------------
  var cv = null, ctx = null, W = 0, H = 0,
      dpr = Math.min(2, window.devicePixelRatio || 1);
  function size() {
    W = cv.width = Math.floor(window.innerWidth * dpr);
    H = cv.height = Math.floor(window.innerHeight * dpr);
  }
  function ensureCanvas() {
    if (cv) return;
    cv = document.createElement("canvas");
    cv.id = "pj-spark-fx";
    cv.setAttribute("aria-hidden", "true");
    // pointer-events:none → never blocks a click; max z-index → over modals/tiles
    // (board tiles climb z-index unbounded, so clear them with the ceiling).
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;" +
      "pointer-events:none;z-index:2147483647";
    ctx = cv.getContext("2d");
    (document.body || document.documentElement).appendChild(cv);
    size();
    window.addEventListener("resize", size);
  }

  // ---- particles + self-cancelling loop ------------------------------------
  var parts = [], running = false;
  function tick() {
    ctx.clearRect(0, 0, W, H);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.vx *= 0.94; p.vy = p.vy * 0.94 + 0.13 * dpr; // friction + gravity
      p.x += p.vx; p.y += p.vy; p.life -= 0.021;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 9 * dpr;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    if (parts.length) {
      requestAnimationFrame(tick);
    } else {
      running = false; // idle → let the loop die
      ctx.clearRect(0, 0, W, H);
    }
  }
  function ensureLoop() {
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  }

  // ---- spawn (ported near-verbatim from the micro-app) ---------------------
  function spawn(x, y, opts) {
    if (REDUCED) return; // reduced-motion: never bursts
    ensureCanvas();
    var n = (opts && opts.count) || PRESS_COUNT;
    var pk = pink(), cy = cyan();
    x *= dpr; y *= dpr;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2,
          sp = (2 + Math.random() * 5.5) * dpr,
          c = Math.random() < 0.5 ? pk : cy;
      parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.6 * dpr, // slight upward kick
        life: 1, c: c,
        r: (1.4 + Math.random() * 2.6) * dpr
      });
    }
    ensureLoop();
  }
  function burstFrom(el, opts) {
    if (!el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect();
    spawn(r.left + r.width / 2, r.top + r.height / 2, opts);
  }

  // ---- delegated wiring: click only ----------------------------------------
  // `pointerdown` only — hover does nothing. (Used to also burst a light
  // sparkle on `pointerover`; that fired the goo/splash on hover, which read
  // as noisy, so it's press-only now.)
  if (!REDUCED) {
    document.addEventListener("pointerdown", function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest(SELECTOR) : null;
      if (el) burstFrom(el, { count: PRESS_COUNT });
    }, false);
  }

  window.PJSparkFX = { spawn: spawn, burstFrom: burstFrom, SELECTOR: SELECTOR };
})();
