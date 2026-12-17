/* ============================================================
   POPPYJAM ✦ board-kit.js — tiny shared toolkit for BOTH boards
   ─────────────────────────────────────────────────────────
   The homepage board (board.js) and the agent capture-board
   (agentboard.js) are deliberately separate engines — different
   geometry (fixed viewport vs scrolling canvas) and different
   persistence. But their leaf features are identical, and they
   used to be copy-pasted with "keep in sync" comments. Those
   live here now, exactly once:

     PJKit.uid / PJKit.esc      tiny helpers
     PJKit.toast(msg)           the .pj-toast singleton
                                (also exposed as window.pjToast —
                                boardtext.js consumes the global)
     PJKit.modal({...})         the poppyjam inline modal
     PJKit.sanitizeHtml(html)   rich-text allowlist sanitizer
     PJKit.createPen({...})     the freehand holo-ink pen engine

   Load this BEFORE board.js / agentboard.js. All styling rides
   the classes style.css already ships (.pj-toast, .pj-modal,
   .board-ink, .ink-stroke, .ink-spark).
   ============================================================ */
(function () {
  "use strict";

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => (s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---- one reusable toast for "hey, that didn't save" type moments ---- */
  let toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "pj-toast"; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }
  window.pjToast = toast;

  /* ---- one reusable "undo" pill — single slot, drops in from the top ----
     A destructive action (right now: delete) calls undoPill(label, onResolve).
     onResolve is invoked EXACTLY once with true (restore) or false (finalize):
       • click the button → true
       • ~5s elapse untouched → false
       • a NEW undoPill lands while this one's pending → the old one resolves
         false first, so a second delete cleanly finalizes the first (one pill
         at a time, never a stack — matches the "don't gold-plate" scope).
     undoNow() is the ⌘/Ctrl+Z hook: resolve the pending pill with true. */
  let undoEl = null, undoTimer = 0, undoResolve = null;
  function settleUndo(restored) {
    if (!undoResolve) return; // nothing pending
    const fn = undoResolve; undoResolve = null;
    clearTimeout(undoTimer);
    if (undoEl) undoEl.classList.remove("show");
    document.body.classList.remove("pj-undo-open"); // pill's gone → whatever ducked for it (agentboard's trash can) slides back up
    fn(restored);
  }
  function undoPill(label, onResolve) {
    settleUndo(false); // a pill already up? finalize it before showing the new one
    if (!undoEl) {
      undoEl = document.createElement("div");
      undoEl.className = "pj-undo";
      undoEl.innerHTML = `<span class="pj-undo__label"></span><button class="pj-undo__btn" type="button">undo</button>`;
      document.body.appendChild(undoEl);
      undoEl.querySelector(".pj-undo__btn").addEventListener("click", () => settleUndo(true));
    }
    undoEl.querySelector(".pj-undo__label").textContent = label;
    undoResolve = onResolve;
    undoEl.classList.add("show");
    document.body.classList.add("pj-undo-open"); // top-center real estate is claimed — agentboard.css pushes .ab-trash down so the pill doesn't crowd it
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => settleUndo(false), 5000);
  }
  function undoNow() {
    if (!undoResolve) return false; // nothing to take back
    settleUndo(true);
    return true;
  }

  /* ---- cute inline poppyjam modal (replaces native prompt) ---- */
  function modal({ x, y, title, submitLabel = "add", fields, onsubmit }) {
    const backdrop = document.createElement("div");
    backdrop.className = "pj-modal-backdrop";
    const box = document.createElement("div");
    box.className = "pj-modal";
    box.innerHTML =
      `<div class="pj-modal__title"><span class="pj-modal__dot"></span>${esc(title)}</div>` +
      fields.map((f) =>
        `<label class="pj-field" for="pjf-${f.key}"><span>${esc(f.label)}</span>` +
        (f.textarea
          ? `<textarea id="pjf-${f.key}" placeholder="${esc(f.placeholder || "")}">${esc(f.value || "")}</textarea>`
          : `<input id="pjf-${f.key}" type="text" placeholder="${esc(f.placeholder || "")}" value="${esc(f.value || "")}" />`) +
        `</label>`).join("") +
      `<div class="pj-modal__actions">
         <button class="pj-btn pj-btn--ghost" data-act="cancel" type="button">cancel</button>
         <button class="pj-btn pj-btn--go" data-act="ok" type="button">${esc(submitLabel)}</button>
       </div>`;
    document.body.appendChild(backdrop);
    document.body.appendChild(box);

    requestAnimationFrame(() => {
      const w = box.offsetWidth, h = box.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      let left = (x == null ? vw / 2 : x) - w / 2;
      let top = (y == null ? vh / 2 : y) - h / 2;
      box.style.left = Math.max(12, Math.min(left, vw - w - 12)) + "px";
      box.style.top = Math.max(12, Math.min(top, vh - h - 12)) + "px";
      backdrop.classList.add("show");
      box.classList.add("show");
      const first = box.querySelector("input,textarea");
      if (first) { first.focus(); first.select && first.select(); }
    });

    const close = () => { box.remove(); backdrop.remove(); document.removeEventListener("keydown", onKey, true); };
    const submit = () => {
      const values = {};
      fields.forEach((f) => { const el = box.querySelector(`#pjf-${f.key}`); values[f.key] = (el.value || "").trim(); });
      close();
      onsubmit(values);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") { e.preventDefault(); submit(); }
    };
    document.addEventListener("keydown", onKey, true);
    backdrop.addEventListener("pointerdown", close);
    box.addEventListener("pointerdown", (e) => e.stopPropagation());
    box.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]");
      if (!act) return;
      act.dataset.act === "cancel" ? close() : submit();
    });
  }

  /* ============================================================
     RICH-TEXT SANITIZER — allowlist walk over a DETACHED <div>.
     Never touches the live DOM; returns a clean innerHTML string.
     Used for note bodies + to-do rows before either is trusted.
     ============================================================ */
  const SANITIZE_TAGS = new Set(["SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DIV", "BR", "P"]);
  const SANITIZE_STYLE_PROPS = ["color", "font-weight", "font-style", "text-decoration", "font-size", "font-family"];
  function sanitizeHtml(html) {
    const tmp = document.createElement("div"); // detached — this div is never appended anywhere
    tmp.innerHTML = html || "";
    const clean = (parent) => {
      Array.from(parent.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) return; // text passes through untouched
        if (node.nodeType !== Node.ELEMENT_NODE) { node.remove(); return; } // comments etc — gone
        const tag = node.tagName;
        if (tag === "SCRIPT" || tag === "STYLE") { node.remove(); return; } // code, not copy — drop whole
        if (!SANITIZE_TAGS.has(tag)) {
          clean(node); // sanitize its children first…
          while (node.firstChild) parent.insertBefore(node.firstChild, node); // …then unwrap, keeping the text
          node.remove();
          return;
        }
        // an allowed tag: strip every attribute, then (SPAN only) rebuild style from the allowlist
        let keptStyle = "";
        if (tag === "SPAN" && node.style && node.style.length) {
          keptStyle = SANITIZE_STYLE_PROPS
            .map((p) => { const v = node.style.getPropertyValue(p); return v ? `${p}:${v}` : ""; })
            .filter(Boolean).join(";");
        }
        Array.from(node.attributes).forEach((a) => node.removeAttribute(a.name));
        if (keptStyle) node.setAttribute("style", keptStyle);
        clean(node);
      });
    };
    clean(tmp);
    return tmp.innerHTML;
  }

  /* ============================================================
     PEN — freehand white holo ink (its own persistent layer).
     The engine is board-agnostic; each board hands in the two
     things that genuinely differ:
       toLocal     clientX/Y → stored coords (identity for the
                   fixed-viewport homepage; root-local for the
                   scrolling agent canvas)
       getStrokes  live ref to wherever strokes persist (own
                   localStorage key vs the per-agent state blob)
       onChange    fired after stroke-end / undo — the board's
                   own save (+ canvas refit) hook
     The ink svg + sparks are appended to `host`, which is also
     what pointer events bind to during a stroke.
     ============================================================ */
  const SVGNS = "http://www.w3.org/2000/svg";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPARK = ["var(--pink)", "var(--lilac)", "var(--blue)", "var(--cyan)", "var(--white)"];

  /* Ink shape — a skinny, speed-aware nib. Width comes from how far apart the
     sampled points sit: fast strokes space points wide → thin line; slow strokes
     bunch them → fat line. That's derived from the stored geometry alone, so a
     stroke re-renders identically after a reload (no timing to persist). */
  const INK = { min: 1.3, max: 3.4, fast: 26, taper: 4 }; // world units; `fast` = spacing at which the line goes fully thin

  /* Build a FILLED variable-width outline around the centerline (not a stroked
     polyline — a stroke can't taper). We offset each point left/right by the local
     half-width along the normal, smooth both edges with midpoint quadratics, and
     round-cap the two ends into a nib. One <path>, filled — so the glow filter and
     any picked color ride the whole ribbon. */
  function inkOutline(pts, cfg) {
    const n = pts.length, MIN = cfg.min, MAX = cfg.max, FAST = cfg.fast, TAPER = cfg.taper;
    const f = (v) => Math.round(v * 100) / 100;
    if (!n) return "";
    if (n === 1) { // a tap → a small round dot
      const r = MAX * 0.85, x = pts[0][0], y = pts[0][1];
      return `M ${f(x - r)} ${f(y)} a ${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`;
    }
    // per-point half-width from local point spacing (bigger gap = faster = thinner)
    const hw = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const span = (Math.min(n - 1, i + 1) - Math.max(0, i - 1)) || 1;
      const speed = Math.hypot(b[0] - a[0], b[1] - a[1]) / span;
      hw[i] = (MAX - (MAX - MIN) * Math.min(1, speed / FAST)) / 2;
    }
    // smooth the widths (weighted window ±2) so the ribbon breathes, never jitters
    const sw = hw.map((_, i) => {
      let s = 0, w = 0;
      for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < n) { const wk = 3 - Math.abs(k); s += hw[j] * wk; w += wk; } }
      return s / w;
    });
    // taper the last few points at each end down to a fine nib
    for (let i = 0; i < n; i++) { const d = Math.min(i, n - 1 - i); if (d < TAPER) sw[i] *= (0.25 + 0.75 * (d / TAPER)); }
    // offset each centerline point to the two edges along its normal
    const Ls = [], Rs = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const nx = -ty, ny = tx, h = sw[i];
      Ls.push([p[0] + nx * h, p[1] + ny * h]); Rs.push([p[0] - nx * h, p[1] - ny * h]);
    }
    const edge = (P) => {
      if (P.length < 3) return P.slice(1).map((p) => `L ${f(p[0])} ${f(p[1])}`).join(" ");
      let d = "";
      for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; d += ` Q ${f(P[i][0])} ${f(P[i][1])} ${f(mx)} ${f(my)}`; }
      const last = P[P.length - 1]; return d + ` L ${f(last[0])} ${f(last[1])}`;
    };
    const capEnd = `A ${f(sw[n - 1])} ${f(sw[n - 1])} 0 0 1 ${f(Rs[n - 1][0])} ${f(Rs[n - 1][1])}`;
    const capStart = `A ${f(sw[0])} ${f(sw[0])} 0 0 1 ${f(Ls[0][0])} ${f(Ls[0][1])}`;
    return `M ${f(Ls[0][0])} ${f(Ls[0][1])} ${edge(Ls)} ${capEnd} ${edge(Rs.slice().reverse())} ${capStart} Z`;
  }

  /* The glow lives in a native SVG <filter>, NOT a CSS `filter` — WebKit (the pet's
     WKWebView) silently drops CSS filters on SVG paths (that was the no-glow-in-pet bug),
     and a CSS filter on the giant ink <svg> itself makes the whole layer vanish in WebKit
     too, so the cheap "hue-rotate the whole layer" trick is off the table. One native
     filter instead — #pj-ink-glow: white core + a pink→blue rainbow halo whose hue slowly
     CYCLES (feColorMatrix hueRotate, SMIL). Picked-color strokes wear NO filter at all —
     a clean flat line, no glow (Ben's ask), and immune to the cycle for free.
     PERF — two guards keep the cycle honest (an animated filter re-rasterizes its stroke
     every frame, which is what made ink-heavy boards drag): (1) the blur is suppressed
     WHILE drawing (see down()), so it never re-evaluates over a growing stroke each frame;
     (2) the cycle auto-PAUSES (ink.pauseAnimations, see gateHue) once the board passes
     HUE_MAX holo strokes — past a few dozen doodles the hue freezes and the rasters cache. */
  function inkDefsMarkup(reduce) {
    const anim = reduce ? "" : `<animate attributeName="values" from="0" to="360" dur="9s" repeatCount="indefinite"/>`;
    return `<defs>
      <filter id="pj-ink-glow" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="ba"/>
        <feFlood flood-color="#ff6ec7" flood-opacity="0.95"/><feComposite in2="ba" operator="in" result="ga"/>
        <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="bb"/>
        <feFlood flood-color="#5b8cff" flood-opacity="0.8"/><feComposite in2="bb" operator="in" result="gb"/>
        <feMerge result="glow"><feMergeNode in="gb"/><feMergeNode in="ga"/></feMerge>
        <feColorMatrix in="glow" type="hueRotate" values="0" result="glowh">${anim}</feColorMatrix>
        <feMerge><feMergeNode in="glowh"/><feMergeNode in="glowh"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>`;
  }

  function createPen({ host, toLocal, getStrokes, onChange }) {
    const local = toLocal || ((x, y) => ({ x, y }));
    const ink = document.createElementNS(SVGNS, "svg");
    ink.setAttribute("class", "board-ink" + (reduce ? "" : " animate"));
    // A big, origin-centered viewBox (paired with the .board-ink sizing in style.css).
    // An outer <svg> sized 0×0 with overflow:visible paints its overflow in WebKit
    // but Blink/Chrome clips it to the 0×0 viewport → strokes vanish in Chrome. A real,
    // large box centered on the world origin (user 0,0 = world 0,0, 1:1 scale) paints
    // strokes at any world coord in every engine.
    ink.setAttribute("viewBox", "-100000 -100000 200000 200000");
    host.appendChild(ink);

    // the glow/hue filters live once, inside this ink layer's <defs> (innerHTML on an
    // <svg> parses its children in the SVG namespace — works in every engine we ship to)
    const defsWrap = document.createElementNS(SVGNS, "svg");
    defsWrap.innerHTML = inkDefsMarkup(reduce);
    if (defsWrap.firstElementChild) ink.appendChild(defsWrap.firstElementChild);

    // eraser: a rub-out mode, a little bigger than the pen line so it's easy to catch ink.
    const ERASER_R = 20;               // world units — comfortably bigger than the ~few-px pen stroke
    let erasing = false;

    // redo: strokes popped by undo() land here so ⌘⇧Z can bring them back. a fresh stroke
    // invalidates the redo history, same as any standard undo/redo model.
    let redoStack = [];

    // soft ring that follows the pointer while erasing — inline-styled, no CSS dependency.
    // positioned in world coords inside `host`, exactly like the sparks are.
    const eraserCursor = document.createElement("div");
    eraserCursor.className = "ink-eraser-cursor";
    Object.assign(eraserCursor.style, {
      position: "absolute", left: "0px", top: "0px",
      width: (ERASER_R * 2) + "px", height: (ERASER_R * 2) + "px",
      borderRadius: "50%",
      border: "1.5px solid rgba(255,255,255,0.85)",
      background: "rgba(255,95,208,0.12)",
      boxShadow: "0 0 8px rgba(255,95,208,0.5)",
      pointerEvents: "none",
      transform: "translate(-50%,-50%)",
      display: "none",
      zIndex: "5",
    });
    host.appendChild(eraserCursor);
    const moveCursor = (x, y) => { eraserCursor.style.left = x + "px"; eraserCursor.style.top = y + "px"; };
    const showCursor = (on) => { eraserCursor.style.display = on ? "block" : "none"; };

    // does this stroke pass within ERASER_R of (px,py)? test each vertex + each segment midpoint
    const strokeHit = (rec, px, py) => {
      const pts = rec.pts || [], r2 = ERASER_R * ERASER_R;
      for (let i = 0; i < pts.length; i++) {
        const dx = pts[i][0] - px, dy = pts[i][1] - py;
        if (dx * dx + dy * dy <= r2) return true;
        if (i < pts.length - 1) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
          const ex = mx - px, ey = my - py;
          if (ex * ex + ey * ey <= r2) return true;
        }
      }
      return false;
    };

    // paint a stroke's fill + glow: a PICKED color is a clean flat line (no filter, no
    // glow); the default white ink wears the holo (pink→blue, hue-cycling) glow.
    const paintInk = (p, rec) => {
      if (rec.color) { p.setAttribute("fill", rec.color); p.removeAttribute("filter"); }
      else { p.setAttribute("fill", "#fff"); p.setAttribute("filter", "url(#pj-ink-glow)"); }
    };
    // Pause the hue cycle once the board gets ink-heavy (an animated filter re-rasters
    // its stroke every frame). Called after any change to the stroke set.
    const HUE_MAX = 24; // holo strokes past which the shimmer freezes (rasters then cache)
    function gateHue() {
      if (reduce) return; // nothing is animating anyway
      const holo = getStrokes().reduce((n, s) => n + (s && s.color ? 0 : 1), 0);
      try { if (holo > HUE_MAX) ink.pauseAnimations(); else ink.unpauseAnimations(); } catch (_) {}
    }
    const renderStroke = (rec) => {
      const p = document.createElementNS(SVGNS, "path");
      p.setAttribute("class", "ink-stroke");
      if (rec.id) p.dataset.id = rec.id;
      paintInk(p, rec);
      p.setAttribute("d", inkOutline(rec.pts || [], INK));
      ink.appendChild(p);
      return p;
    };

    // little embers that shoot off the tip — pure sugar, never persisted.
    // each ember gets its own angle/distance/length/speed so the burst scatters.
    const spark = (x, y) => {
      const n = 2 + Math.floor(Math.random() * 2); // 2–3 embers per tick
      for (let k = 0; k < n; k++) {
        const s = document.createElement("span");
        s.className = "ink-spark";
        s.style.left = x + "px"; s.style.top = y + "px";
        s.style.color = SPARK[Math.floor(Math.random() * SPARK.length)];
        s.style.setProperty("--ang", (Math.random() * 360).toFixed(1) + "deg"); // any direction
        s.style.setProperty("--dist", (12 + Math.random() * 30).toFixed(1) + "px"); // how far it flies
        s.style.setProperty("--len", (5 + Math.random() * 7).toFixed(1) + "px");     // streak length
        s.style.setProperty("--dur", (0.4 + Math.random() * 0.45).toFixed(2) + "s"); // vary the speed
        host.appendChild(s);
        s.addEventListener("animationend", () => s.remove());
      }
    };

    function down(e) {
      if (erasing) { return startErase(e); }
      e.preventDefault();
      try { host.setPointerCapture(e.pointerId); } catch (_) {} // keep moves on the board; harmless if unsupported
      const p0 = local(e.clientX, e.clientY);
      const rec = { id: uid(), pts: [[Math.round(p0.x), Math.round(p0.y)]] };
      const pts = rec.pts;
      const path = renderStroke(rec);
      // PERF: suppress the blur glow WHILE drawing. The filter re-evaluates over the
      // stroke's whole bounding box every frame, and the box only grows — so a long
      // stroke got laggier the longer it went. A CSS `filter:none` overrides the SVG
      // `filter="url(#…)"` attribute for the duration; on pointerup we clear it and the
      // glow snaps in on the finished path (one filter eval, then cached).
      path.style.filter = "none";
      let raf = 0, lastSpark = 0;
      const paint = () => { raf = 0; path.setAttribute("d", inkOutline(pts, INK)); };
      const mv = (ev) => {
        const p = local(ev.clientX, ev.clientY);
        const x = Math.round(p.x), y = Math.round(p.y);
        const [lx, ly] = pts[pts.length - 1];
        if (Math.abs(x - lx) < 2 && Math.abs(y - ly) < 2) return; // drop micro-jitter
        pts.push([x, y]);
        if (!raf) raf = requestAnimationFrame(paint);
        if (!reduce && pts.length - lastSpark >= 7) { lastSpark = pts.length; spark(x, y); } // sparser embers = less DOM churn on fast strokes
      };
      const up = () => {
        if (raf) cancelAnimationFrame(raf);
        path.setAttribute("d", inkOutline(pts, INK));
        path.style.filter = ""; // hand the glow back to the SVG filter attribute now the shape is final
        host.removeEventListener("pointermove", mv);
        host.removeEventListener("pointerup", up);
        host.removeEventListener("pointercancel", up);
        getStrokes().push(rec);
        redoStack = []; // a new stroke invalidates whatever was pending for redo
        gateHue(); // one more holo stroke may tip us over the freeze threshold
        onChange && onChange();
      };
      host.addEventListener("pointermove", mv);
      host.addEventListener("pointerup", up);
      host.addEventListener("pointercancel", up);
    }

    // rub-out drag: erase any stroke passing under the pointer, live, for the whole gesture.
    function startErase(e) {
      e.preventDefault();
      try { host.setPointerCapture(e.pointerId); } catch (_) {}
      let erased = false; // did we remove anything this gesture? -> persist once on up
      const eraseAt = (clientX, clientY) => {
        const p = local(clientX, clientY);
        showCursor(true); moveCursor(p.x, p.y);
        const strokes = getStrokes();
        let changed = false;
        for (let i = strokes.length - 1; i >= 0; i--) {
          if (strokeHit(strokes[i], p.x, p.y)) { strokes.splice(i, 1); changed = true; }
        }
        if (changed) { erased = true; renderAll(); } // resync paths to the mutated array
      };
      eraseAt(e.clientX, e.clientY); // erase on the initial press too
      const mv = (ev) => eraseAt(ev.clientX, ev.clientY);
      const up = () => {
        host.removeEventListener("pointermove", mv);
        host.removeEventListener("pointerup", up);
        host.removeEventListener("pointercancel", up);
        showCursor(false);
        if (erased) onChange && onChange();
      };
      host.addEventListener("pointermove", mv);
      host.addEventListener("pointerup", up);
      host.addEventListener("pointercancel", up);
    }

    function setEraser(on) {
      erasing = !!on;
      if (!erasing) showCursor(false); // leaving eraser mode hides the ring
    }

    function undo() {
      const strokes = getStrokes();
      if (!strokes.length) return;
      const gone = strokes.pop();
      redoStack.push(gone); // parked here so redo() can bring it back
      if (gone && selId === gone.id) selId = null; // popped the selected one → drop the selection
      const last = ink.querySelector(".ink-stroke:last-of-type");
      if (last) last.remove();
      onChange && onChange();
    }

    function redo() {
      if (!redoStack.length) return;
      const back = redoStack.pop();
      getStrokes().push(back);
      renderStroke(back);
      gateHue(); // one more holo stroke may tip us over the freeze threshold
      onChange && onChange();
    }

    function renderAll() {
      ink.querySelectorAll(".ink-stroke").forEach((p) => p.remove());
      getStrokes().forEach(renderStroke);
      if (selId) { const el = pathById(selId); if (el) el.classList.add("is-sel"); else selId = null; } // keep the highlight across a full repaint (tidy/undo)
      gateHue(); // (re)load may cross the freeze threshold either way
    }

    /* ---- stroke SELECTION + per-stroke color (the board layers its own toolbar on top) ----
       Ink is pointer-events:none, so the board hit-tests in JS: hitStroke maps a click to
       whichever stroke passes under it (topmost first), then the board floats its color
       wheel over it. Everything keys off the stroke's own id. */
    let selId = null;
    const pathById = (id) => (id ? ink.querySelector(`.ink-stroke[data-id="${id}"]`) : null);
    const findRec = (id) => getStrokes().find((s) => s.id === id) || null;
    const pointSeg = (px, py, ax, ay, bx, by) => { // distance from a point to a segment
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };
    function hitStroke(clientX, clientY) {
      const p = local(clientX, clientY), strokes = getStrokes(), TOL = 10; // world units of slop
      for (let i = strokes.length - 1; i >= 0; i--) { // topmost (last drawn) wins
        const pts = strokes[i].pts || [];
        if (pts.length === 1) { if (Math.hypot(pts[0][0] - p.x, pts[0][1] - p.y) <= TOL) return strokes[i]; continue; }
        for (let j = 0; j < pts.length - 1; j++) { if (pointSeg(p.x, p.y, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= TOL) return strokes[i]; }
      }
      return null;
    }
    function selectStroke(id) { clearSelection(); const el = pathById(id); if (el) { el.classList.add("is-sel"); selId = id; } }
    function clearSelection() { const el = pathById(selId); if (el) el.classList.remove("is-sel"); selId = null; }
    function recolorStroke(id, color) { // color=falsy → back to the default holo ink
      const rec = findRec(id); if (!rec) return;
      if (color) rec.color = color; else delete rec.color;
      const el = pathById(id); if (el) paintInk(el, rec);
      gateHue(); // holo↔color changes the holo count → may flip the freeze
    }
    function deleteStroke(id) {
      const strokes = getStrokes(), i = strokes.findIndex((s) => s.id === id);
      if (i < 0) return false;
      strokes.splice(i, 1);
      const el = pathById(id); if (el) el.remove();
      if (selId === id) selId = null;
      gateHue(); // one fewer holo stroke may let the shimmer resume
      onChange && onChange();
      return true;
    }
    const strokeClientRect = (id) => { const el = pathById(id); return el ? el.getBoundingClientRect() : null; };

    /* ---- MARQUEE/GROUP stroke selection — a parallel Set alongside the single `selId` above.
       A rubberband can catch many strokes at once for a group move+delete; that's a different
       job from selId's click-to-recolor (mutually exclusive by construction — the board only
       ever drives one or the other at a time), so it gets its own bookkeeping + highlight sync
       instead of overloading selId into an array. */
    let gsel = new Set();
    function setGroupSelection(ids) { // sync .is-sel to exactly this id list; diffed so a live marquee drag doesn't thrash classList
      const want = new Set(ids);
      gsel.forEach((id) => { if (!want.has(id)) { const el = pathById(id); if (el) el.classList.remove("is-sel"); } });
      want.forEach((id) => { if (!gsel.has(id)) { const el = pathById(id); if (el) el.classList.add("is-sel"); } });
      gsel = want;
    }
    // shift a stroke's whole geometry by dx/dy (world units). `basePts` is the ORIGINAL pts
    // captured once at drag-start by the caller — recomputed from that each frame (never
    // incrementally mutated) so repeated calls during one drag never compound drift.
    function moveStroke(id, basePts, dx, dy) {
      const rec = findRec(id); if (!rec) return;
      rec.pts = basePts.map((p) => [p[0] + dx, p[1] + dy]);
      const el = pathById(id); if (el) el.setAttribute("d", inkOutline(rec.pts, INK));
    }
    function deleteStrokes(ids) { // batch delete — one shared onChange, mirrors removeItems' one-save-per-batch
      const set = new Set(ids), strokes = getStrokes();
      let removed = false;
      for (let i = strokes.length - 1; i >= 0; i--) {
        if (!set.has(strokes[i].id)) continue;
        const el = pathById(strokes[i].id); if (el) el.remove();
        strokes.splice(i, 1); removed = true;
      }
      if (!removed) return false;
      setGroupSelection([...gsel].filter((id) => !set.has(id)));
      gateHue(); // fewer holo strokes may let the shimmer resume
      onChange && onChange();
      return true;
    }

    return {
      down, undo, redo, renderAll, setEraser, get erasing() { return erasing; }, ERASER_R,
      hitStroke, selectStroke, clearSelection, recolorStroke, deleteStroke, strokeClientRect,
      get selectedStrokeId() { return selId; },
      setGroupSelection, moveStroke, deleteStrokes,
    };
  }

  window.PJKit = { uid, esc, toast, modal, sanitizeHtml, createPen, undoPill, undoNow };
})();
