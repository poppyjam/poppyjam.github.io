/* ============================================================
   POPPYJAM ✦ dashboard.js — the modular vaporwave dashboard
   ─────────────────────────────────────────────────────────
   HOW IT WORKS
   • Pick the ▭ Rectangle tool in the top bar, then drag on the
     grid to draw a panel. Each panel masks a random vaporwave
     clip from /assets/vaporwave (overflow:hidden does the mask).
   • Pick the ➤ Select tool to move panels (drag), resize them
     (corner grip), select them (click) and delete (× or Delete).
   • Snap-to-grid keeps everything aligned into a clean grid.
   • Layout persists in localStorage (clear-all wipes it).

   ADDING MORE TOOLS LATER (it's built to grow):
   • Add a <button class="tbtn" data-tool="myTool"> in the toolbar.
   • Handle its name in setTool() / the stage pointerdown switch.
   ============================================================ */

/* the clips a new panel can randomly pull from (swap freely) */
const CLIPS = [
  "/assets/vaporwave/tile-01.mp4",
  "/assets/vaporwave/tile-02.mp4",
  "/assets/vaporwave/tile-03.mp4",
  "/assets/vaporwave/tile-04.mp4",
  "/assets/vaporwave/tile-05.mp4",
  "/assets/vaporwave/tile-06.mp4",
];

const GRID  = 16;   // snap step in px (keep in sync with --grid in dashboard.css)
const MIN   = 64;   // smallest panel you can draw (px) — ignores accidental taps
const STORE = "pj_dash_v1";

const stage = document.getElementById("dash-stage");
if (stage) {
  const reduce  = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const preview = document.getElementById("draw-preview");
  const countEl = document.getElementById("dash-count");

  /* ---- state ---- */
  let tool     = "rect";        // "rect" | "select"
  let snap     = true;
  let modules  = load();        // [{id,x,y,w,h,clip}]
  let nextId   = modules.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  let selected = null;          // currently selected .module element
  let lastClip = -1;            // so consecutive panels don't repeat a clip
  let stageBox = stage.getBoundingClientRect(); // cached; refreshed on resize

  /* ---- tiny helpers ---- */
  const snapV  = (v) => (snap ? Math.round(v / GRID) * GRID : Math.round(v));
  const clamp  = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const local  = (e) => ({ x: e.clientX - stageBox.left, y: e.clientY - stageBox.top });
  const pickClip = () => {
    let i;
    do { i = Math.floor(Math.random() * CLIPS.length); }
    while (CLIPS.length > 1 && i === lastClip);
    lastClip = i;
    return CLIPS[i];
  };

  /* ---- inline filled icons (Ben likes filled, not outline) ---- */
  const SVG_X = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 4.6 12 10.6 18 4.6 19.4 6 13.4 12 19.4 18 18 19.4 12 13.4 6 19.4 4.6 18 10.6 12 4.6 6Z"/></svg>';

  /* ---- build any panels restored from storage ---- */
  modules.forEach(addEl);
  refreshUI();

  /* ============================================================
     TOOLBAR
     ============================================================ */
  document.querySelectorAll("[data-tool]").forEach((btn) =>
    btn.addEventListener("click", () => setTool(btn.dataset.tool))
  );
  function setTool(t) {
    tool = t;
    document.querySelectorAll("[data-tool]").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.tool === t)
    );
    document.body.classList.toggle("tool-rect", t === "rect");
    if (t !== "select") deselect();
  }

  const snapBtn = document.getElementById("tool-snap");
  snapBtn?.addEventListener("click", () => {
    snap = !snap;
    snapBtn.classList.toggle("is-on", snap);
    snapBtn.setAttribute("aria-pressed", String(snap));
  });

  document.getElementById("tool-clear")?.addEventListener("click", () => {
    if (!modules.length) return;
    if (!confirm("Clear the whole dashboard?")) return;
    modules = [];
    stage.querySelectorAll(".module").forEach((el) => el.remove());
    selected = null;
    save(); refreshUI();
  });

  /* keyboard: R = rectangle, V = select, Delete = remove selected */
  window.addEventListener("keydown", (e) => {
    if (e.target.matches("input,textarea")) return;
    if (e.key === "r" || e.key === "R") setTool("rect");
    else if (e.key === "v" || e.key === "V") setTool("select");
    else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      removeEl(selected);
    }
  });

  /* ============================================================
     DRAWING — rubber-band a rectangle, commit to a panel
     One reused preview element; pointermove batched in rAF.
     ============================================================ */
  let drawing = null;          // {x0,y0} origin in stage coords
  let pendRect = null, rafDraw = 0;

  stage.addEventListener("pointerdown", (e) => {
    // empty-canvas click in select tool = deselect
    if (tool === "select") { if (e.target === stage) deselect(); return; }
    if (tool !== "rect" || e.target !== stage) return; // started on a panel? ignore
    e.preventDefault();
    stageBox = stage.getBoundingClientRect();
    stage.setPointerCapture(e.pointerId);
    const p = local(e);
    drawing = { x0: p.x, y0: p.y };
    Object.assign(preview.style, { left: p.x + "px", top: p.y + "px", width: "0px", height: "0px", display: "block" });
    stage.addEventListener("pointermove", onDraw);
    stage.addEventListener("pointerup", endDraw, { once: true });
    stage.addEventListener("pointercancel", endDraw, { once: true });
  });

  function onDraw(e) {
    pendRect = e;
    if (!rafDraw) rafDraw = requestAnimationFrame(applyDraw);
  }
  function applyDraw() {
    rafDraw = 0;
    if (!drawing || !pendRect) return;
    const p = local(pendRect);
    const x = clamp(p.x, 0, stageBox.width), y = clamp(p.y, 0, stageBox.height);
    const left = Math.min(drawing.x0, x), top = Math.min(drawing.y0, y);
    preview.style.left = left + "px";
    preview.style.top = top + "px";
    preview.style.width = Math.abs(x - drawing.x0) + "px";
    preview.style.height = Math.abs(y - drawing.y0) + "px";
  }
  function endDraw() {
    if (rafDraw) { cancelAnimationFrame(rafDraw); rafDraw = 0; }
    stage.removeEventListener("pointermove", onDraw);
    preview.style.display = "none";
    if (!drawing) return;
    const x = snapV(parseFloat(preview.style.left));
    const y = snapV(parseFloat(preview.style.top));
    const w = snapV(parseFloat(preview.style.width));
    const h = snapV(parseFloat(preview.style.height));
    drawing = null; pendRect = null;
    if (w < MIN || h < MIN) return;     // too small → discard (was probably a click)
    const m = { id: nextId++, x, y, w, h, clip: pickClip() };
    modules.push(m);
    addEl(m);
    save(); refreshUI();
  }

  /* ============================================================
     A MODULE — build its DOM and wire move / resize / delete
     ============================================================ */
  function addEl(m) {
    const el = document.createElement("div");
    el.className = "module";
    el.dataset.id = m.id;
    el.style.cssText = `left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px`;

    const isVideo = /\.(mp4|webm|mov)$/i.test(m.clip);
    el.innerHTML =
      (isVideo
        ? `<video src="${m.clip}" ${reduce ? "" : "autoplay"} muted loop playsinline preload="metadata"></video>`
        : `<img src="${m.clip}" alt="" draggable="false">`) +
      `<button class="module__del" type="button" title="delete (Del)" aria-label="delete panel">${SVG_X}</button>` +
      `<span class="module__handle" aria-hidden="true"></span>`;

    el.addEventListener("pointerdown", (e) => startMove(e, el, m));
    el.querySelector(".module__handle").addEventListener("pointerdown", (e) => startResize(e, el, m));
    el.querySelector(".module__del").addEventListener("click", (e) => { e.stopPropagation(); removeEl(el); });
    stage.appendChild(el);
    return el;
  }

  function modelOf(el) { return modules.find((m) => m.id === +el.dataset.id); }

  function select(el) {
    if (selected === el) return;
    deselect();
    selected = el;
    el.classList.add("is-selected");
  }
  function deselect() {
    if (selected) selected.classList.remove("is-selected");
    selected = null;
  }
  function removeEl(el) {
    const m = modelOf(el);
    modules = modules.filter((x) => x !== m);
    if (selected === el) selected = null;
    el.remove();
    save(); refreshUI();
  }

  /* ---- MOVE (transform during drag → compositor only; commit on drop) ---- */
  function startMove(e, el, m) {
    if (e.target.closest(".module__handle, .module__del")) return; // those have their own jobs
    e.preventDefault();
    select(el);
    if (tool === "rect") return; // rectangle tool: select but don't move (keeps draw intent clean)
    el.setPointerCapture(e.pointerId);
    stageBox = stage.getBoundingClientRect();
    el.style.zIndex = 20;
    el.classList.add("dragging");
    el.style.willChange = "transform";

    const sx = e.clientX, sy = e.clientY;
    let dx = 0, dy = 0, moved = false, raf = 0, ev = null;
    const maxX = stageBox.width - m.w, maxY = stageBox.height - m.h;

    const apply = () => {
      raf = 0;
      dx = clamp(m.x + (ev.clientX - sx), 0, maxX) - m.x;
      dy = clamp(m.y + (ev.clientY - sy), 0, maxY) - m.y;
      el.style.transform = `translate(${dx}px,${dy}px)`;
    };
    const move = (pe) => { ev = pe; if (!moved && Math.hypot(pe.clientX - sx, pe.clientY - sy) > 3) moved = true; if (moved && !raf) raf = requestAnimationFrame(apply); };
    const up = () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.classList.remove("dragging");
      el.style.transform = "";
      el.style.willChange = "";
      el.style.zIndex = "";
      if (moved) {
        m.x = snapV(m.x + dx); m.y = snapV(m.y + dy);
        el.style.left = m.x + "px"; el.style.top = m.y + "px";
        save();
      }
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up, { once: true });
    el.addEventListener("pointercancel", up, { once: true });
  }

  /* ---- RESIZE (corner grip; width/height batched in rAF) ---- */
  function startResize(e, el, m) {
    e.preventDefault(); e.stopPropagation();
    select(el);
    el.setPointerCapture(e.pointerId);
    stageBox = stage.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const w0 = m.w, h0 = m.h;
    let nw = w0, nh = h0, raf = 0, ev = null;
    const maxW = stageBox.width - m.x, maxH = stageBox.height - m.y;

    const apply = () => {
      raf = 0;
      nw = clamp(w0 + (ev.clientX - sx), MIN, maxW);
      nh = clamp(h0 + (ev.clientY - sy), MIN, maxH);
      el.style.width = nw + "px"; el.style.height = nh + "px";
    };
    const move = (pe) => { ev = pe; if (!raf) raf = requestAnimationFrame(apply); };
    const up = () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      m.w = snapV(nw); m.h = snapV(nh);
      el.style.width = m.w + "px"; el.style.height = m.h + "px";
      save();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up, { once: true });
    el.addEventListener("pointercancel", up, { once: true });
  }

  /* ============================================================
     HOUSEKEEPING — persistence, counts, resize, video power-saving
     ============================================================ */
  function refreshUI() {
    document.body.classList.toggle("has-modules", modules.length > 0);
    if (countEl) countEl.textContent = modules.length + (modules.length === 1 ? " panel" : " panels");
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(modules)); } catch (_) {} }
  function load() {
    try {
      const a = JSON.parse(localStorage.getItem(STORE) || "[]");
      return Array.isArray(a) ? a.filter((m) => m && typeof m.x === "number") : [];
    } catch (_) { return []; }
  }

  /* keep panels on-screen if the window shrinks (px model, clamp only) */
  let rafResize = 0;
  window.addEventListener("resize", () => {
    if (rafResize) return;
    rafResize = requestAnimationFrame(() => {
      rafResize = 0;
      stageBox = stage.getBoundingClientRect();
      modules.forEach((m) => {
        m.w = Math.min(m.w, stageBox.width); m.h = Math.min(m.h, stageBox.height);
        m.x = clamp(m.x, 0, stageBox.width - m.w);
        m.y = clamp(m.y, 0, stageBox.height - m.h);
        const el = stage.querySelector(`.module[data-id="${m.id}"]`);
        if (el) el.style.cssText = `left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px`;
      });
      save();
    });
  });

  /* don't burn CPU decoding video for a tab nobody's looking at */
  document.addEventListener("visibilitychange", () => {
    const hidden = document.hidden;
    stage.querySelectorAll("video").forEach((v) => {
      if (hidden) v.pause();
      else if (!reduce) v.play().catch(() => {});
    });
  });

  setTool("rect"); // start armed to draw
}
