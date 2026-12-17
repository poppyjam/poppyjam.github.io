/* ============================================================
   POPPYJAM ✦ drag.js — everything on this page is draggable
   ─────────────────────────────────────────────────────────
   Tiny shared drag-anywhere helper for the board's floating
   chrome (tab nav here, search pills via searchbar.js).
   Click-vs-drag rules (trackpad-friendly):
     · under 8px of travel        → always a click
     · 8–10px on a press < 250ms  → still a click (down-up wobble)
     · past that                  → a drag, engaged immediately
   Pointer capture is taken only once a drag engages. Capturing
   on pointerdown makes the browser retarget the follow-up click
   at the captured container, which silently killed every click
   inside (engine glyph, tab links). Never capture a plain click.
   rAF-coalesced moves, viewport clamping, position persisted as
   {cx,cy} center ratios — via localStorage `key`, or via
   `pos`/`onSave` when the caller owns storage (multi-pill list).
   No saved position = the element's CSS default spot, so
   first-time visitors always get the tidy layout.
   ============================================================ */

window.pjDraggable = (el, { key, exclude = "", preventDown = false, onDragStart, threshold = 8, pos: pos0, onSave } = {}) => {
  let pos = pos0 !== undefined ? pos0 : (() => {
    try { const s = JSON.parse(localStorage.getItem(key) || "null"); if (s && typeof s.cx === "number") return s; } catch (_) {}
    return null; // null = untouched → CSS default
  })();
  let dragged = false; // the click right after a real drag must not count as a click
  const save = () => {
    if (onSave) { onSave(pos); return; }
    try { pos ? localStorage.setItem(key, JSON.stringify(pos)) : localStorage.removeItem(key); } catch (_) {}
  };

  /* put the element at its saved spot, clamped so it can't leave the viewport */
  const place = () => {
    if (!pos || !el.offsetWidth) return; // no saved spot, or hidden right now
    const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    el.style.transform = "none"; // out from under any CSS centering
    el.style.left = Math.max(0, Math.min(pos.cx * vw - w / 2, vw - w)) + "px";
    el.style.top = Math.max(0, Math.min(pos.cy * vh - h / 2, vh - h)) + "px";
  };
  place();
  window.addEventListener("resize", place);

  let active = false; // one gesture at a time
  const onPointerDown = (e) => {
    if (e.button !== 0 || active) return;
    if (exclude && e.target.closest(exclude)) return;
    if (preventDown) e.preventDefault(); // keeps focus + selection where they are (click still fires)
    active = true;
    const r = el.getBoundingClientRect();
    const w = r.width, h = r.height, vw = window.innerWidth, vh = window.innerHeight;
    const sx = e.clientX, sy = e.clientY, ol = r.left, ot = r.top;
    const t0 = performance.now(), pid = e.pointerId;
    let moved = false, px = ol, py = ot, raf = 0;
    const flush = () => { raf = 0; el.style.left = px + "px"; el.style.top = py + "px"; };
    const mv = (ev) => {
      if (ev.pointerId !== pid) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved) {
        const d = Math.hypot(dx, dy);
        if (d <= threshold) return;
        if (d < 10 && performance.now() - t0 < 250) return; // quick press wobble is a click, not a drag
        moved = true; dragged = true;
        try { el.setPointerCapture(pid); } catch (_) {} // capture only now — plain clicks stay native
        el.classList.add("dragging");
        el.style.transform = "none"; el.style.left = ol + "px"; el.style.top = ot + "px";
        if (onDragStart) onDragStart();
      }
      px = Math.max(0, Math.min(ol + dx, vw - w));
      py = Math.max(0, Math.min(ot + dy, vh - h));
      if (!raf) raf = requestAnimationFrame(flush); // one layout/paint per frame, like board.js
    };
    const up = (ev) => {
      if (ev.pointerId !== pid) return;
      active = false;
      if (raf) { cancelAnimationFrame(raf); flush(); }
      el.classList.remove("dragging");
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (moved) {
        pos = { cx: (parseFloat(el.style.left) + w / 2) / vw, cy: (parseFloat(el.style.top) + h / 2) / vh };
        save();
      }
      setTimeout(() => { dragged = false; }, 0); // clears even when no click follows (pointercancel)
    };
    /* window, not el: pre-capture the pointer can slip off the element — never leak listeners */
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  el.addEventListener("pointerdown", onPointerDown);

  /* swallow only the click that follows a genuine drag — never a plain click */
  const onClickCapture = (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
  };
  el.addEventListener("click", onClickCapture, true);

  return {
    place,
    reset() {
      pos = null;
      el.style.left = el.style.top = el.style.transform = "";
      save();
    },
    /* tear down every listener this helper attached — call when the element goes
       away (e.g. a search pill is removed) so its window 'resize' handler and the
       detached node it closes over don't pile up over a long session */
    destroy() {
      window.removeEventListener("resize", place);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("click", onClickCapture, true);
    },
  };
};

/* ---- the tab nav: pinned under the ticker by default, drags just for fun ---- */
{
  const tabs = document.querySelector(".pj-tabs");
  if (tabs) {
    tabs.querySelectorAll("a").forEach((a) => (a.draggable = false)); // no native link-drag ghosts
    const tabsDrag = window.pjDraggable(tabs, { key: "pj_tabs_pos_v1" });
    const resetBtn = document.getElementById("board-reset");
    if (resetBtn) resetBtn.addEventListener("click", tabsDrag.reset); // "clear" re-pins them, like the logo
  }
}
