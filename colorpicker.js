/* ============================================================
   POPPYJAM ✦ colorpicker.js — PJColorPicker (design-system component)
   ─────────────────────────────────────────────────────────
   A single, shared, self-contained color popover: a hue WHEEL + a
   saturation/value SQUARE (drag to pick) + hex input + eyedropper + a
   saved-color palette. One singleton element, appended to <body>, opened
   against any anchor. Callers get live colors through callbacks — the
   picker never touches the document/selection itself, so it works the
   same for boardtext's text pill, agentboard's stamps, or anything else.

   The saved palette (click to apply, right-click to remove) persists to
   localStorage key `pj_palette_v1`, shared across every caller.

   ── API ─────────────────────────────────────────────────────
   window.PJColorPicker.open({
     anchor,          // required  HTMLElement — the popover positions against it
     color,           // optional  initial hex, e.g. "#ff6ec7" (default "#ff6ec7")
     onChange,        // optional  onChange(hex) — fires LIVE on every real user
     //                            change: wheel drag, s/l slider, hex commit,
     //                            palette click, eyedropper. NOT fired by priming.
     onClose,         // optional  onClose(hex) — fires when the popover closes,
     //                            with the final color (the original color if the
     //                            user never interacted).
     onCommit,        // optional  onCommit(hex) — if given, a primary button is
     //                            shown (label = commitLabel || "+ add"); clicking
     //                            it calls onCommit(hex) then closes. "stamp" callers.
     commitLabel,     // optional  text for that commit button.
     onClear,         // optional  onClear() — if given, a subtle "clear" button is
     //                            shown (label = clearLabel || "clear"); clicking it
     //                            calls onClear() then closes. Reset-to-default callers
     //                            (e.g. canvas bg → the space gradient).
     clearLabel,      // optional  text for that clear button.
     primeAchromatic, // optional  bool, DEFAULT true. When the initial color is
     //                            achromatic (saturation < 15), prime saturation to
     //                            100 on open so dragging Lightness immediately shows
     //                            a color. Priming updates state/preview only — it
     //                            does NOT fire onChange until the user interacts.
     placement,       // optional  "above" | "below" | "auto" (default "auto").
     //                            Callers anchored to a bottom dock pass "above".
   })
   window.PJColorPicker.close()
   window.PJColorPicker.isOpen()  // -> boolean
   ============================================================ */

(() => {
  "use strict";

  /* ---- constants ---- */
  const PALETTE_KEY = "pj_palette_v1";
  const PALETTE_MAX = 24;
  const DEFAULT_COLOR = "#ff6ec7";
  const EYEDROP_SVG =
    '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M20.71 3.29a3 3 0 0 0-4.24 0L14.5 5.26l-1-1a1 1 0 1 0-1.42 1.42l1 1-7.6 7.6a2 2 0 0 0-.55 1.02l-.9 4.06a1 1 0 0 0 1.2 1.19l4.06-.9a2 2 0 0 0 1.02-.55l7.6-7.6 1 1a1 1 0 0 0 1.42-1.42l-1-1 1.98-1.97a3 3 0 0 0 0-4.25zM8.05 16.24l6.4-6.4 1.7 1.71-6.4 6.4a.5.5 0 0 1-.26.14l-2.2.49.5-2.2a.5.5 0 0 1 .13-.26z"/>' +
    "</svg>";

  /* ---- color math: hsl <-> rgb <-> hex ---- */
  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }
  function rgbToHex(r, g, b) { return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join(""); }
  function hslToHex(h, s, l) { const [r, g, b] = hslToRgb(h, s, l); return rgbToHex(r, g, b); }
  function hexToRgb(hex) {
    let h = (hex || "").replace("#", "").trim();
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    if (h.length !== 6) return null;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s;
    const l = (max + min) / 2;
    if (max === min) { h = 0; s = 0; }
    else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4;
      }
      h *= 60;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }
  function hexToHsl(hex) { const rgb = hexToRgb(hex); return rgb ? rgbToHsl(rgb[0], rgb[1], rgb[2]) : null; }

  /* ---- hsl <-> hsv, direct (no rgb round-trip) — the SV square lives in HSV
     space (sat/value) while the rest of the picker's state stays HSL (sat/
     light), so these convert between the two without ever touching hue —
     an rgb round-trip loses hue at s=0/l=0/l=100, which would make the wheel
     hue jump to red the moment you drag to a white/black corner of the square. */
  function hslToHsv(h, s, l) {
    s /= 100; l /= 100;
    const v = l + s * Math.min(l, 1 - l);
    const sv = v === 0 ? 0 : 2 * (1 - l / v);
    return [h, Math.round(sv * 100), Math.round(v * 100)];
  }
  function hsvToHsl(h, s, v) {
    s /= 100; v /= 100;
    const l = v * (1 - s / 2);
    const sl = (l === 0 || l === 1) ? 0 : (v - l) / Math.min(l, 1 - l);
    return [h, Math.round(sl * 100), Math.round(l * 100)];
  }

  /* ---- persisted palette (shared across every caller) ---- */
  let palette = [];
  try {
    const saved = JSON.parse(localStorage.getItem(PALETTE_KEY) || "[]");
    if (Array.isArray(saved)) palette = saved.filter((x) => typeof x === "string");
  } catch (_) {}
  function savePalette() {
    try { localStorage.setItem(PALETTE_KEY, JSON.stringify(palette)); }
    catch (_) { window.pjToast?.("couldn't save that color"); }
  }
  function addToPalette(hex) {
    const low = hex.toLowerCase();
    palette = palette.filter((c) => c.toLowerCase() !== low);
    palette.unshift(hex);
    if (palette.length > PALETTE_MAX) palette.length = PALETTE_MAX;
    savePalette();
    renderPalette();
  }
  function removeFromPalette(hex) {
    palette = palette.filter((c) => c !== hex);
    savePalette();
    renderPalette();
  }

  /* ---- live state ---- */
  let popEl = null;         // the singleton popover element (built once)
  const cp = {};            // element refs, filled in on build
  let hue = 323, sat = 100, light = 72; // ~poppyjam pink until a real color is read
  let opts = null;          // the current open() options
  let originalHex = DEFAULT_COLOR; // the color we opened on (for onClose when untouched)
  let interacted = false;   // has the user made a real change since open?

  /* ============================================================
     BUILD (once)
     ============================================================ */
  function ensureBuilt() { if (!popEl) build(); }
  function build() {
    popEl = document.createElement("div");
    popEl.className = "pj-colorpop";
    popEl.hidden = true;
    popEl.style.zIndex = "120"; // above pills/menus (91) and docks
    popEl.setAttribute("role", "dialog");
    popEl.setAttribute("aria-label", "color");

    // Eyedropper is available two ways: a host-provided screen sampler (the pet wires
    // window.pjSampleColor → macOS NSColorSampler, since WKWebView has no EyeDropper API)
    // or the browser's native EyeDropper (poppyjam.com in Chrome). Show the button if
    // EITHER exists; the click handler prefers the host sampler, then the native API.
    const hasEyedropper = (typeof window.pjSampleColor === "function") || ("EyeDropper" in window);
    const eyedropHtml = hasEyedropper
      ? `<button type="button" class="pj-colorpop__eyedrop" title="pick from screen" aria-label="pick color from screen">${EYEDROP_SVG}</button>`
      : "";

    popEl.innerHTML =
      `<div class="pj-colorpop__top">` +
        `<div class="pj-colorpop__wheel" role="slider" aria-label="hue" aria-valuemin="0" aria-valuemax="360" tabindex="0">` +
          `<div class="pj-colorpop__preview"></div>` +
          `<div class="pj-colorpop__thumb"></div>` +
        `</div>` +
        `<div class="pj-colorpop__svsquare" role="slider" aria-label="saturation and brightness" tabindex="0">` +
          `<div class="pj-colorpop__svcursor"></div>` +
        `</div>` +
      `</div>` +
      `<div class="pj-colorpop__row">` +
        `<input class="pj-colorpop__hex" maxlength="7" spellcheck="false" aria-label="hex color">` +
        eyedropHtml +
        `<button type="button" class="pj-colorpop__save">+ save</button>` +
      `</div>` +
      `<div class="pj-colorpop__palette" role="group" aria-label="saved colors"></div>` +
      `<button type="button" class="pj-colorpop__commit" hidden></button>` +
      `<button type="button" class="pj-colorpop__clear" hidden></button>`;

    document.body.appendChild(popEl);

    cp.wheel = popEl.querySelector(".pj-colorpop__wheel");
    cp.preview = popEl.querySelector(".pj-colorpop__preview");
    cp.thumb = popEl.querySelector(".pj-colorpop__thumb");
    cp.svsquare = popEl.querySelector(".pj-colorpop__svsquare");
    cp.svcursor = popEl.querySelector(".pj-colorpop__svcursor");
    cp.hexInput = popEl.querySelector(".pj-colorpop__hex");
    cp.eyedropBtn = popEl.querySelector(".pj-colorpop__eyedrop");
    cp.saveBtn = popEl.querySelector(".pj-colorpop__save");
    cp.paletteEl = popEl.querySelector(".pj-colorpop__palette");
    cp.commitBtn = popEl.querySelector(".pj-colorpop__commit");
    cp.clearBtn = popEl.querySelector(".pj-colorpop__clear");
    cp.wheel.style.touchAction = "none"; // it's a drag surface, not a scroll surface
    cp.svsquare.style.touchAction = "none";

    // only the plain buttons get the focus-guard; the hex input + wheel/square drag surfaces need real native focus/drag
    popEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".pj-colorpop__eyedrop, .pj-colorpop__save, .pj-colorpop__swatch, .pj-colorpop__commit, .pj-colorpop__clear")) e.preventDefault();
    });

    cp.wheel.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cp.wheel.setPointerCapture(e.pointerId);
      updateHueFromEvent(e);
      const mv = (ev) => updateHueFromEvent(ev);
      const up = () => {
        cp.wheel.removeEventListener("pointermove", mv);
        cp.wheel.removeEventListener("pointerup", up);
        cp.wheel.removeEventListener("pointercancel", up);
      };
      cp.wheel.addEventListener("pointermove", mv);
      cp.wheel.addEventListener("pointerup", up);
      cp.wheel.addEventListener("pointercancel", up);
    });

    cp.svsquare.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cp.svsquare.setPointerCapture(e.pointerId);
      updateSVFromEvent(e);
      const mv = (ev) => updateSVFromEvent(ev);
      const up = () => {
        cp.svsquare.removeEventListener("pointermove", mv);
        cp.svsquare.removeEventListener("pointerup", up);
        cp.svsquare.removeEventListener("pointercancel", up);
      };
      cp.svsquare.addEventListener("pointermove", mv);
      cp.svsquare.addEventListener("pointerup", up);
      cp.svsquare.addEventListener("pointercancel", up);
    });

    cp.hexInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitHexInput(); } });
    cp.hexInput.addEventListener("blur", commitHexInput);

    if (cp.eyedropBtn) {
      cp.eyedropBtn.addEventListener("click", async () => {
        try {
          // Host sampler first (pet's native macOS loupe → picks from ANYWHERE on
          // screen), native EyeDropper second (Chrome). Both resolve to "#rrggbb",
          // or a falsy value when the user escapes the loupe.
          let hex = null;
          if (typeof window.pjSampleColor === "function") {
            hex = await window.pjSampleColor();
          } else if ("EyeDropper" in window) {
            const res = await new window.EyeDropper().open();
            hex = res && res.sRGBHex;
          }
          if (!hex) return; // cancelled / escaped — leave the color as-is
          const rgb = hexToRgb(hex);
          if (rgb) { const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]); hue = hsl[0]; sat = hsl[1]; light = hsl[2]; applyColor(); }
        } catch (_) { /* user cancelled the eyedropper, or the sampler was unavailable — leave color as-is */ }
      });
    }

    cp.saveBtn.addEventListener("click", () => addToPalette(hslToHex(hue, sat, light)));
    cp.paletteEl.addEventListener("click", (e) => {
      const b = e.target.closest(".pj-colorpop__swatch");
      if (!b) return;
      const hsl = hexToHsl(b.dataset.hex);
      if (hsl) { hue = hsl[0]; sat = hsl[1]; light = hsl[2]; applyColor(); }
    });
    cp.paletteEl.addEventListener("contextmenu", (e) => {
      const b = e.target.closest(".pj-colorpop__swatch");
      if (!b) return;
      e.preventDefault();
      removeFromPalette(b.dataset.hex);
    });
    cp.commitBtn.addEventListener("click", () => {
      const hex = hslToHex(hue, sat, light);
      interacted = true;
      try { opts && opts.onCommit && opts.onCommit(hex); } catch (_) {}
      close();
    });
    cp.clearBtn.addEventListener("click", () => {
      // reset to the caller's default (e.g. canvas bg → the space gradient) then close.
      try { opts && opts.onClear && opts.onClear(); } catch (_) {}
      close();
    });
  }

  /* ============================================================
     PAINT (no side effects on the caller) vs APPLY (fires onChange)
     ============================================================ */
  function positionThumb() {
    if (!cp.wheel) return;
    const rect = cp.wheel.getBoundingClientRect();
    const r = rect.width / 2;
    const ringR = Math.max(0, r - 8);
    const rad = (hue - 90) * Math.PI / 180; // 0° at top, clockwise
    cp.thumb.style.left = (r + ringR * Math.cos(rad)) + "px";
    cp.thumb.style.top = (r + ringR * Math.sin(rad)) + "px";
    cp.wheel.setAttribute("aria-valuenow", Math.round(hue));
  }
  function updateHueFromEvent(e) {
    const rect = cp.wheel.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    let deg = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;
    hue = (deg + 90 + 360) % 360;
    // touching the WHEEL means "give me a color" — but white/black/gray text
    // primes sat 0 and lightness ~100/0, where EVERY hue computes back to the
    // same white/black. Kick the channels somewhere chromatic so it shows up.
    if (sat < 15) sat = 100;
    if (light > 92 || light < 8) light = 50;
    applyColor();
  }
  // square: x (0→1, left→right) is HSV saturation, y (0→1, top→bottom) is
  // inverse HSV value. Hue is untouched — it's whatever the wheel last set.
  function updateSVFromEvent(e) {
    const rect = cp.svsquare.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const hsl = hsvToHsl(hue, x * 100, (1 - y) * 100);
    sat = hsl[1]; light = hsl[2];
    applyColor();
  }
  function paintSVSquare() {
    cp.svsquare.style.background =
      `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hue},100%,50%))`;
    const hsv = hslToHsv(hue, sat, light);
    cp.svcursor.style.left = hsv[1] + "%";
    cp.svcursor.style.top = (100 - hsv[2]) + "%";
  }
  // paint the picker's own UI from (hue,sat,light). Returns the hex. No caller callback.
  function paintColorUI() {
    positionThumb();
    paintSVSquare();
    const hex = hslToHex(hue, sat, light);
    cp.preview.style.background = hex;
    if (document.activeElement !== cp.hexInput) cp.hexInput.value = hex;
    return hex;
  }
  // a real user-driven change — repaint AND notify the caller
  function applyColor() {
    interacted = true;
    const hex = paintColorUI();
    try { opts && opts.onChange && opts.onChange(hex); } catch (_) {}
  }
  function commitHexInput() {
    const rgb = hexToRgb(cp.hexInput.value.trim());
    if (!rgb) { cp.hexInput.value = hslToHex(hue, sat, light); return; } // junk input — just revert the field
    const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    hue = hsl[0]; sat = hsl[1]; light = hsl[2];
    applyColor();
  }
  function renderPalette() {
    if (!cp.paletteEl) return;
    cp.paletteEl.innerHTML = "";
    palette.forEach((hex) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pj-colorpop__swatch";
      b.style.background = hex;
      b.dataset.hex = hex;
      b.title = hex;
      b.setAttribute("aria-label", "apply color " + hex);
      cp.paletteEl.appendChild(b);
    });
  }

  /* ============================================================
     POSITIONING
     ============================================================ */
  function positionPopover(anchor, placement) {
    const r = anchor.getBoundingClientRect();
    const margin = 8;
    popEl.style.visibility = "hidden";
    popEl.hidden = false; // needs a layout box to measure
    const w = popEl.offsetWidth, h = popEl.offsetHeight;
    let left = r.left;
    left = Math.max(margin, Math.min(left, innerWidth - w - margin));
    const belowTop = r.bottom + 6;
    const aboveTop = r.top - 6 - h;
    let place = placement || "auto";
    if (place === "auto") {
      place = (belowTop + h + margin > innerHeight && aboveTop >= margin) ? "above" : "below";
    }
    let top = place === "above" ? aboveTop : belowTop;
    top = Math.max(margin, Math.min(top, innerHeight - h - margin));
    popEl.style.left = left + "px";
    popEl.style.top = top + "px";
    popEl.style.visibility = "";
  }

  /* ============================================================
     OPEN / CLOSE
     ============================================================ */
  function open(options) {
    options = options || {};
    if (!options.anchor) { console.warn("PJColorPicker.open: an `anchor` element is required"); return; }
    ensureBuilt();
    opts = options;
    interacted = false;

    originalHex = options.color || DEFAULT_COLOR;
    const hsl = hexToHsl(originalHex) || [323, 100, 72];
    hue = hsl[0]; sat = hsl[1]; light = hsl[2];

    // PRIME: opening on achromatic (white/gray/black) text leaves sat ~0, where
    // dragging Lightness only yields grays. Kick saturation to 100 so a color
    // appears the moment Lightness moves. State/preview only — does NOT apply.
    const prime = options.primeAchromatic !== false; // default true
    if (prime && sat < 15) sat = 100;

    // commit button (stamp-style callers)
    if (typeof options.onCommit === "function") {
      cp.commitBtn.textContent = options.commitLabel || "+ add";
      cp.commitBtn.hidden = false;
    } else {
      cp.commitBtn.hidden = true;
    }
    // clear button (reset-to-default callers, e.g. canvas bg → space gradient)
    if (typeof options.onClear === "function") {
      cp.clearBtn.textContent = options.clearLabel || "clear";
      cp.clearBtn.hidden = false;
    } else {
      cp.clearBtn.hidden = true;
    }

    renderPalette();      // build palette DOM first so the height we measure is complete
    positionPopover(options.anchor, options.placement); // un-hides + measures (matters for "above")
    paintColorUI();       // wheel now has layout → thumb aligns; priming shows in the preview, no onChange

    if (options.anchor.setAttribute) options.anchor.setAttribute("aria-expanded", "true");
  }

  function close() {
    if (!popEl || popEl.hidden) return;
    popEl.hidden = true;
    const finalHex = interacted ? hslToHex(hue, sat, light) : originalHex;
    if (opts && opts.anchor && opts.anchor.setAttribute) opts.anchor.setAttribute("aria-expanded", "false");
    const cb = opts && opts.onClose;
    opts = null;
    if (typeof cb === "function") { try { cb(finalHex); } catch (_) {} }
  }

  function isOpen() { return !!(popEl && !popEl.hidden); }

  /* ============================================================
     SELF-CONTAINED DISMISSAL (works for any caller, no host needed)
     Listeners are registered ONCE at load (colorpicker.js loads before
     boardtext.js, so these run first) and gated on isOpen().
     ============================================================ */
  // Escape closes the popover — and, being first-registered, stops the host's
  // own Escape handler so only ONE layer closes per press.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isOpen()) return;
    e.stopImmediatePropagation();
    close();
  }, true);

  // pointerdown outside the popover (and outside the anchor) dismisses it. We do
  // NOT stop propagation — the host may still want the click for its own UI.
  document.addEventListener("pointerdown", (e) => {
    if (!isOpen()) return;
    if (popEl.contains(e.target)) return;
    if (opts && opts.anchor && opts.anchor.contains && opts.anchor.contains(e.target)) return;
    close();
  }, true);

  // the anchor moved out from under us — just close (its trigger moved too)
  window.addEventListener("scroll", () => { if (isOpen()) close(); }, { passive: true, capture: true });
  window.addEventListener("resize", () => { if (isOpen()) close(); }, { passive: true });

  /* ---- public singleton ---- */
  window.PJColorPicker = { open, close, isOpen };
})();
