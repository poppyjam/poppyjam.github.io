/* ============================================================
   POPPYJAM ✦ board.js  — the draggable vaporwave board
   ─────────────────────────────────────────────────────────
   The board starts BLANK — just the logo, the dock, the corner chip.
   Dock tools:
     V cursor   — move things
     R rectangle— draw → stamp a random vaporwave clip
     A agent    — pick an agent, draw → place her (click her → her page)
     L link     — opens the add-link modal → a favicon tile (desktop-board style)
     N note     — draw → a note box (preset tints + any color)
     D todo     — draw → a checklist (select first, click again to type)
     T text     — click or draw → bare display text, no card chrome
   Everything you add is PERSISTENT (localStorage). "clear" wipes it
   all and leaves just the logo.
   ============================================================ */

const TILES = []; // board starts blank; all content is user-stamped
const STORE_KEY = "pj_board_v1";

const board = document.getElementById("board");
if (board) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const positions = loadPositions();
  let topZ = 10;
  let selectedEl = null; // the currently-selected stamp (so the ✕ / Delete key can remove it)

  /* ---- cloud sync (wired at the BOTTOM of this file, after the boot render) ----
     cloudBoard is the primed PJBoardCloud adapter — null means local-only (signed
     out, or auth still booting), and every cloudSave() below is a free no-op. */
  let cloudBoard = null;
  let applyingRemote = false; // a remote blob is mid-apply — its saves must not push back (echo loop)
  const cloudSave = () => { if (cloudBoard && !applyingRemote) cloudBoard.save(boardBlob()); };
  const LOGO_KEY = "pj_logo_v1"; // shared by the logo block and the cloud mirror below
  let getLogoState = () => null; // both hooks are set inside the logo block — the logo may be absent
  let applyLogoState = () => {};

  /* ---- (legacy default tiles — empty now, kept for the resize machinery) ---- */
  const els = TILES.map((t, i) => {
    const el = document.createElement("div");
    el.className = "tile";
    el.style.width = "0px";
    el.innerHTML = `<img src="${t.src}" alt="" draggable="false">`;
    board.appendChild(el);
    return el;
  });
  const dimsOf = (i) => {
    const t = TILES[i];
    const ar = t.ar || 1;
    const vw = window.innerWidth, vh = window.innerHeight;
    let w = Math.min(t.w, vw * (ar >= 1.5 ? 0.9 : 0.42));
    let h = w / ar;
    const maxH = vh * 0.7;
    if (h > maxH) { h = maxH; w = h * ar; }
    return { w, h };
  };
  const place = (i) => {
    const el = els[i];
    const { w, h } = dimsOf(i);
    const vw = window.innerWidth, vh = window.innerHeight;
    el.style.width = w + "px"; el.style.height = h + "px";
    let left = positions[i].cx * vw - w / 2;
    let top = positions[i].cy * vh - h / 2;
    left = Math.max(0, Math.min(left, vw - w));
    top = Math.max(0, Math.min(top, vh - h));
    el.style.left = left + "px"; el.style.top = top + "px";
  };
  const layout = () => TILES.forEach((_, i) => place(i));
  layout();
  window.addEventListener("resize", layout);

  /* ---- persistence for the (empty) default tiles ---- */
  function loadPositions() {
    const defaults = TILES.map((t) => ({ cx: t.cx, cy: t.cy }));
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (saved && Array.isArray(saved)) {
        return defaults.map((d, i) =>
          saved[i] && typeof saved[i].cx === "number" ? saved[i] : d
        );
      }
    } catch (_) {}
    return defaults;
  }
  function savePositions() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(positions)); } catch (_) {}
  }

  /* ---- toolbar: clear + show/hide the parked page ---- */
  const resetBtn = document.getElementById("board-reset");
  if (resetBtn) resetBtn.addEventListener("click", () => {
    try { localStorage.removeItem(STORE_KEY); } catch (_) {}
    TILES.forEach((t, i) => { positions[i] = { cx: t.cx, cy: t.cy }; });
    layout();
  });

  const toggleBtn = document.getElementById("board-toggle");
  if (toggleBtn) toggleBtn.addEventListener("click", () => {
    const showing = document.body.classList.toggle("show-page");
    toggleBtn.textContent = showing ? "back to the board ↑" : "see the stuff ↓";
    if (showing) window.scrollTo({ top: 0 });
  });

  /* ---- centerpiece logo: draggable, recentered on clear ---- */
  const logo = board.querySelector(".board__logo");
  if (logo) {
    let lpos = (() => {
      try { const s = JSON.parse(localStorage.getItem(LOGO_KEY) || "null"); if (s && typeof s.cx === "number") return s; } catch (_) {}
      return { cx: 0.5, cy: 0.5 };
    })();
    if (lpos.w) logo.style.width = lpos.w + "px"; // restore the saved size
    const placeLogo = () => {
      const w = logo.offsetWidth, h = logo.offsetHeight;
      const vw = window.innerWidth, vh = window.innerHeight;
      logo.style.left = Math.max(0, Math.min(lpos.cx * vw - w / 2, vw - w)) + "px";
      logo.style.top = Math.max(0, Math.min(lpos.cy * vh - h / 2, vh - h)) + "px";
    };
    placeLogo();
    window.addEventListener("resize", placeLogo);

    // the cloud-sync hooks: hand the current logo state up, take a synced one down
    getLogoState = () => lpos;
    applyLogoState = (l) => {
      if (!l || typeof l.cx !== "number") return; // blob without a logo → keep ours
      lpos = { cx: l.cx, cy: l.cy, w: l.w };
      logo.style.width = lpos.w ? lpos.w + "px" : "";
      placeLogo();
    };

    /* drag the corner handle → scale the logo (size persists, like the other board items) */
    const lhandle = document.createElement("span");
    lhandle.className = "board-item__resize";
    lhandle.title = "drag to resize";
    logo.appendChild(lhandle);
    lhandle.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation(); // resize, not a drag
      lhandle.setPointerCapture(e.pointerId);
      const left = parseFloat(logo.style.left) || 0, top = parseFloat(logo.style.top) || 0;
      const minW = 120, maxW = Math.min(window.innerWidth * 0.9, 900);
      let w = logo.offsetWidth, raf = 0;
      const apply = () => { raf = 0; logo.style.width = w + "px"; };
      const mv = (ev) => {
        w = Math.max(minW, Math.min(ev.clientX - left, maxW));
        if (!raf) raf = requestAnimationFrame(apply); // one resize/paint per frame
      };
      const up = () => {
        if (raf) { cancelAnimationFrame(raf); apply(); }
        lhandle.removeEventListener("pointermove", mv);
        lhandle.removeEventListener("pointerup", up);
        lhandle.removeEventListener("pointercancel", up);
        const vw = window.innerWidth, vh = window.innerHeight;
        const nl = Math.max(0, Math.min(left, vw - logo.offsetWidth));
        const nt = Math.max(0, Math.min(top, vh - logo.offsetHeight));
        logo.style.left = nl + "px"; logo.style.top = nt + "px";
        lpos = { cx: (nl + logo.offsetWidth / 2) / vw, cy: (nt + logo.offsetHeight / 2) / vh, w: logo.offsetWidth };
        try { localStorage.setItem(LOGO_KEY, JSON.stringify(lpos)); } catch (_) {}
        cloudSave();
      };
      lhandle.addEventListener("pointermove", mv);
      lhandle.addEventListener("pointerup", up);
      lhandle.addEventListener("pointercancel", up);
    });

    logo.addEventListener("pointerdown", (e) => {
      if (document.body.classList.contains("draw-mode")) return;
      e.preventDefault();
      logo.setPointerCapture(e.pointerId);
      logo.style.zIndex = ++topZ;
      const w = logo.offsetWidth, h = logo.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      const startX = e.clientX, startY = e.clientY;
      const origLeft = parseFloat(logo.style.left) || 0, origTop = parseFloat(logo.style.top) || 0;
      let moved = false;
      let px = origLeft, py = origTop, raf = 0;
      const flush = () => { raf = 0; logo.style.left = px + "px"; logo.style.top = py + "px"; };
      const onMove = (ev) => {
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 8) { moved = true; logo.classList.add("dragging"); } /* 8px — trackpad clicks wobble */
        if (!moved) return;
        px = Math.max(0, Math.min(origLeft + dx, vw - w));
        py = Math.max(0, Math.min(origTop + dy, vh - h));
        if (!raf) raf = requestAnimationFrame(flush); // coalesce to one layout/paint per frame
      };
      const onUp = () => {
        if (raf) { cancelAnimationFrame(raf); flush(); }
        logo.classList.remove("dragging");
        logo.removeEventListener("pointermove", onMove);
        logo.removeEventListener("pointerup", onUp);
        logo.removeEventListener("pointercancel", onUp);
        if (moved) {
          lpos = {
            cx: (parseFloat(logo.style.left) + logo.offsetWidth / 2) / window.innerWidth,
            cy: (parseFloat(logo.style.top) + logo.offsetHeight / 2) / window.innerHeight,
            w: lpos.w, // keep any resized width so moving doesn't reset the size
          };
          try { localStorage.setItem(LOGO_KEY, JSON.stringify(lpos)); } catch (_) {}
          cloudSave();
        }
      };
      logo.addEventListener("pointermove", onMove);
      logo.addEventListener("pointerup", onUp);
      logo.addEventListener("pointercancel", onUp);
    });

    if (resetBtn) resetBtn.addEventListener("click", () => {
      lpos = { cx: 0.5, cy: 0.5 };
      logo.style.width = ""; // back to the CSS default size
      try { localStorage.removeItem(LOGO_KEY); } catch (_) {}
      placeLogo();
      cloudSave();
    });
  }

  /* ============================================================
     DOCK + persistent board items (stamps / agents / links / notes)
     ============================================================ */
  let VAPOR = [1, 2, 3, 4, 5, 6].map((n) => `/assets/vaporwave/tile-0${n}.mp4`);
  fetch("/assets/vaporwave/clips.json")
    .then((r) => r.json())
    .then((list) => { if (Array.isArray(list) && list.length) VAPOR = list.map((n) => `/assets/vaporwave/${n}`); })
    .catch(() => {});

  const cursorBtn = document.getElementById("tool-cursor");
  const rectBtn = document.getElementById("tool-rect");
  const agentBtn = document.getElementById("tool-agent");
  const linkBtn = document.getElementById("tool-link");
  const noteBtn = document.getElementById("tool-note");
  const todoBtn = document.getElementById("tool-todo");
  const textBtn = document.getElementById("tool-text");
  const penBtn = document.getElementById("tool-pen");
  const CAT_AR = 400 / 608;

  const roster = window.AGENTS || [];
  const agentIdOf = (a) => a.name.toLowerCase();
  const agentMeta = (id) =>
    roster.find((a) => agentIdOf(a) === id) ||
    roster[0] || { name: "Kitty", accent: "#ffb27a", clip: "/assets/agents/kitty.mp4", poster: "/assets/agents/kitty.jpg" };

  /* small helpers — shared bits live in board-kit.js (PJKit) */
  const { uid, esc, toast: pjToast, modal: pjModal, sanitizeHtml } = window.PJKit;
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

  /* ---- the persistent item store ---- */
  const ITEMS_KEY = "pj_items_v1";
  let items = [];
  try { const s = JSON.parse(localStorage.getItem(ITEMS_KEY) || "null"); if (Array.isArray(s)) items = s; } catch (_) {}
  // one-time migration from the old cat-only store
  if (items.length === 0 && !localStorage.getItem(ITEMS_KEY)) {
    try {
      const old = JSON.parse(localStorage.getItem("pj_agents_v1") || "[]");
      if (Array.isArray(old)) old.forEach((a) =>
        items.push({ id: a.id || uid(), type: "agent", agent: "cat", x: a.x, y: a.y, w: a.w, lastFed: a.lastFed })
      );
    } catch (_) {}
  }
  const saveItems = () => {
    try { localStorage.setItem(ITEMS_KEY, JSON.stringify(items)); cloudSave(); return true; }
    catch (_) { pjToast("couldn't save — board's full (an image, probably)"); return false; }
  };
  // per-keystroke edits defer the heavy stringify+write; structural changes still save now.
  let _saveTimer = 0;
  const saveItemsSoon = () => {
    if (_saveTimer) clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => { _saveTimer = 0; saveItems(); }, 400);
  };
  const flushSave = () => { if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = 0; saveItems(); } };
  // never lose a pending edit to a tab close / hide
  window.addEventListener("pagehide", flushSave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });
  const removeItem = (id, el) => {
    if (selectedEl === el) selectedEl = null;
    items = items.filter((r) => r.id !== id);
    saveItems();
    el.remove();
    if (typeof renderPicker === "function") renderPicker();
  };

  /* ---- selection: a click selects, the ✕ button or Delete/Backspace removes.
     leaving a tile runs its _onDeselect (notes/texts drop their format pill,
     todos exit edit mode + commit — the desktop board's selection contract) ---- */
  const selectItem = (el) => {
    if (selectedEl && selectedEl !== el) {
      selectedEl.classList.remove("selected");
      if (selectedEl._onDeselect) selectedEl._onDeselect();
    }
    selectedEl = el;
    el.classList.add("selected");
  };
  const deselect = () => {
    if (!selectedEl) return;
    selectedEl.classList.remove("selected");
    if (selectedEl._onDeselect) selectedEl._onDeselect();
    selectedEl = null;
  };

  /* ---- hover-copy (links / notes / texts): clipboard API first, throwaway-
     textarea execCommand as the older-webview fallback ---- */
  function copyPlain(text, msg) {
    const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject();
    p.then(() => pjToast(msg || "copied ✦")).catch(() => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        pjToast(ok ? (msg || "copied ✦") : "couldn't copy that — sorry");
      } catch (_) { pjToast("couldn't copy that — sorry"); }
    });
  }
  function wireCopy(el, getText, msg) {
    const btn = el.querySelector(".board-item__copy, .board-link__copy");
    if (!btn) return;
    btn.addEventListener("pointerdown", (e) => e.stopPropagation()); // never starts a drag
    btn.addEventListener("click", (e) => { e.stopPropagation(); copyPlain(getText(), msg); }); // never opens editing
  }

  const DECAY_MS = 24 * 60 * 60 * 1000;
  const hungerOf = (rec) => Math.max(0, Math.min(100, 100 * (1 - (Date.now() - (rec.lastFed || Date.now())) / DECAY_MS)));

  /* ---- element builders (one per item type) ---- */
  function buildStamp(rec) {
    const el = document.createElement("div");
    el.className = "tile stamp board-item";
    el.title = "drag to move · click to select";
    el.style.width = rec.w + "px"; el.style.height = rec.h + "px";
    el.innerHTML = `<video src="${rec.src}" autoplay muted loop playsinline></video>` +
      `<button class="board-item__del" type="button" title="remove">✕</button>`;
    return el;
  }

  function buildAgent(rec) {
    const a = agentMeta(rec.agent);
    const el = document.createElement("div");
    el.className = "tile agent board-item tile--link";
    el.style.setProperty("--accent", a.accent);
    el.style.width = rec.w + "px"; el.style.height = rec.w / CAT_AR + "px";
    el.title = `open ${a.name}'s page`;
    el.innerHTML =
      `<video src="${a.clip}" autoplay muted loop playsinline poster="${a.poster}"></video>` +
      `<div class="agent__hunger"><span></span></div>` +
      `<button class="agent__del board-item__del" type="button" title="remove">✕</button>` +
      `<div class="agent__heart">❤</div>` +
      `<span class="tile__go">open ${esc(a.name)} ↗</span>` +
      `<span class="board-item__resize" title="drag to resize"></span>`;
    const refresh = () => {
      const hp = hungerOf(rec);
      const bar = el.querySelector(".agent__hunger span");
      bar.style.height = hp + "%"; // vertical bar — fills bottom-up
      bar.style.background = hp > 50 ? "#5bffa0" : hp > 20 ? "#ffd45b" : "#ff5b7a";
      el.classList.toggle("hungry", hp <= 20);
    };
    refresh();
    el._refresh = refresh;
    el.style.transformOrigin = "top left";
    if (rec.scale && rec.scale !== 1) el.style.transform = `scale(${rec.scale})`;
    addResize(el, rec);
    // idle wardrobe + the nom one-shot (multi-idle agents rotate; others keep looping)
    const player = window.pjBuddyPlayer ? window.pjBuddyPlayer(el.querySelector("video"), a) : null;
    const feed = () => {
      // each snack is +40, not a top-off — back-date lastFed so hungerOf() reads the new level
      const hp = Math.min(100, hungerOf(rec) + 40);
      rec.lastFed = Date.now() - (1 - hp / 100) * DECAY_MS;
      saveItems(); refresh();
      if (player) player.eat(); // nom clip (if she has one) → settles back into the idles
      const heart = el.querySelector(".agent__heart");
      heart.classList.remove("pop"); void heart.offsetWidth; heart.classList.add("pop");
    };
    // drop a file/link straight onto her → she eats it (same +40 as the menu)
    if (window.pjFeedDropZone) window.pjFeedDropZone(el, feed);
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault(); // right-click → her little menu (more options land here over time)
      agentMenu(e.clientX, e.clientY, [
        { label: "🍗 feed", act: feed },
      ]);
    });
    return el;
  }

  /* ---- agent right-click menu (one shared element; items passed per open) ---- */
  let agentMenuEl = null;
  function closeAgentMenu() {
    if (!agentMenuEl) return;
    agentMenuEl._teardown?.();
    agentMenuEl.remove();
    agentMenuEl = null;
  }
  function agentMenu(x, y, items) {
    closeAgentMenu();
    const m = document.createElement("div");
    m.className = "agent-menu";
    for (const it of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "agent-menu__item";
      b.textContent = it.label;
      b.addEventListener("click", () => { closeAgentMenu(); it.act(); });
      m.appendChild(b);
    }
    document.body.appendChild(m);
    const r = m.getBoundingClientRect(); // keep it on screen
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    const away = (e) => { if (!m.contains(e.target)) closeAgentMenu(); };
    const esc = (e) => { if (e.key === "Escape") closeAgentMenu(); };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", esc);
    m._teardown = () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("keydown", esc);
    };
    agentMenuEl = m;
  }

  /* ---- link — the desktop board's favicon tile (icon + name + domain),
     added/edited through the pj-modal instead of typed inline ---- */
  const favhost = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }; // "" (not the input) — relative urls get no favicon
  const favicon = (u) => { const h = favhost(u); return h ? `https://www.google.com/s2/favicons?domain=${h}&sz=64` : ""; };
  const LINK_GLYPH = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9.5 14.5 14.5 9.5M8.5 11 6.7 12.8a3 3 0 0 0 4.2 4.2l1.8-1.8M15.5 13l1.8-1.8a3 3 0 0 0-4.2-4.2L11.3 8.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  function buildLink(rec) {
    const el = document.createElement("div");
    el.className = "board-item board-link";
    el.title = "drag to move · click to open · ✎ to edit";
    if (rec.w) el.style.width = rec.w + "px";
    if (rec.h) el.style.height = rec.h + "px";
    el.innerHTML =
      `<div class="board-link__body"></div>` +
      `<button class="board-link__edit" type="button" title="edit">✎</button>` +
      `<button class="board-item__del" type="button" title="remove">✕</button>` +
      `<span class="board-item__resize" title="drag to resize"></span>`;
    el.style.transformOrigin = "top left";
    if (rec.scale && rec.scale !== 1) el.style.transform = `scale(${rec.scale})`;
    const render = () => { // re-run after a modal edit; old saved {url,title} recs render through this same path
      const fav = favicon(rec.url);
      el.querySelector(".board-link__body").innerHTML =
        `<span class="board-link__icon">${fav ? `<img src="${esc(fav)}" alt="">` : LINK_GLYPH}</span>` +
        `<span class="board-link__main">` +
          `<span class="board-link__title">${esc(rec.title || (rec.url ? host(rec.url) : "") || "link")}</span>` +
          `<span class="board-link__url">${esc(rec.url ? host(rec.url) : "")}</span>` +
        `</span>` +
        `<button class="board-link__copy" type="button" title="copy link">⧉</button>` +
        `<span class="board-link__go">open ↗</span>`;
      wireCopy(el, () => rec.url || "", "link copied ✦");
    };
    render();
    el._refreshLink = render;
    const editBtn = el.querySelector(".board-link__edit");
    editBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
    editBtn.addEventListener("click", (e) => { e.stopPropagation(); openLinkModal(rec, el); });
    addResize(el, rec);
    return el;
  }

  /* the desktop board's add-link modal (PJKit.modal) — doing double duty for ✎ edits */
  function openLinkModal(rec, el) {
    pjModal({
      title: rec ? "edit link" : "add a link",
      submitLabel: rec ? "save" : "add",
      fields: [
        { key: "url", label: "url", placeholder: "https://…", value: rec ? rec.url : "" },
        { key: "title", label: "title (optional)", placeholder: "name it", value: rec ? rec.title : "" },
      ],
      onsubmit: ({ url, title }) => {
        if (!url) return; // nothing to link → nothing happens (dismiss = cancel)
        if (!/^https?:\/\//i.test(url) && !url.startsWith("/")) url = "https://" + url; // "/" survives — seeded links are site-relative
        if (rec) {
          rec.url = url; rec.title = title;
          saveItems();
          if (el && el._refreshLink) el._refreshLink();
          return;
        }
        // new tile → land it center-ish, cascaded so repeats don't stack (no camera to spawn into)
        const n = items.filter((r) => r.type === "link").length % 6;
        const w = 300, h = 72;
        const nrec = { id: uid(), type: "link", url, title: title || "",
          x: Math.max(8, Math.round((window.innerWidth - w) / 2) + n * 28),
          y: Math.max(8, Math.round(window.innerHeight * 0.36) + n * 26), w, h };
        items.push(nrec); saveItems(); createItemEl(nrec);
      },
    });
  }

  /* drag the corner handle → scale the tile (the link's "size") */
  function addResize(el, rec) {
    const handle = el.querySelector(".board-item__resize");
    if (!handle) return;
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation(); // not a move
      handle.setPointerCapture(e.pointerId);
      const left = parseFloat(el.style.left) || 0;
      const baseW = el.offsetWidth; // layout width (unaffected by transform)
      const mv = (ev) => {
        let scale = (ev.clientX - left) / baseW;
        scale = Math.max(0.6, Math.min(3, scale));
        el.style.transform = `scale(${scale})`;
        rec.scale = scale;
      };
      const up = () => {
        handle.removeEventListener("pointermove", mv);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        saveItems();
      };
      handle.addEventListener("pointermove", mv);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);
    });
  }

  /* todos + texts own their height (content-driven) — their handle drags a real
     width so the content re-wraps, not a transform scale (mirrors the desktop board) */
  function addWidthResize(el, rec) {
    const handle = el.querySelector(".board-item__resize");
    if (!handle) return;
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation(); // resize, not a move
      handle.setPointerCapture(e.pointerId);
      if (el.classList.contains("board-text")) el.style.maxWidth = "none"; // dragging takes over from the max-content cap
      const startW = el.offsetWidth, sx = e.clientX;
      let raf = 0, w = startW;
      const apply = () => { raf = 0; el.style.width = w + "px"; };
      const mv = (ev) => {
        w = Math.max(120, Math.min(startW + ev.clientX - sx, 900));
        if (!raf) raf = requestAnimationFrame(apply);
      };
      const up = () => {
        if (raf) { cancelAnimationFrame(raf); apply(); }
        handle.removeEventListener("pointermove", mv);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        rec.w = el.offsetWidth;
        saveItems();
      };
      handle.addEventListener("pointermove", mv);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);
    });
  }

  /* rich-text sanitizer — shared, see board-kit.js (PJKit.sanitizeHtml) */

  /* ---- note/todo color: the preset tint dots + a clear chip + the rainbow
     custom chip (any color via the shared PJColorPicker) — ported from the
     desktop board, keeping the homepage's preset dots ---- */
  const TINTS = ["pink", "blue", "lilac", "cyan", "cream"];
  let lastNoteTint = "", lastNoteColor = ""; // remember the last note look → seed the next new note (mirrors PJTextStyle for text)
  const tintRowHTML = (active, hasCustom) =>
    `<div class="board-note__tints">` +
    TINTS.map((t) => `<button class="board-note__tint board-note__tint--${t}${(!hasCustom && active === t) ? " is-on" : ""}" data-tint="${t}" title="${t}"></button>`).join("") +
    `<button class="board-note__tint board-note__tint--none${(!active && !hasCustom) ? " is-on" : ""}" data-tint="" title="clear color"></button>` +
    `<button class="board-note__tint board-note__tint--custom${hasCustom ? " is-on" : ""}" data-custom="1" title="custom color…"></button>` +
    `</div>`;
  // YIQ luminance — a light background wants dark ink
  function swatchIsLight(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return false;
    const v = parseInt(m[1], 16);
    return (((v >> 16) & 255) * 299 + ((v >> 8) & 255) * 587 + (v & 255) * 114) / 1000 >= 150;
  }
  // paint a note/todo's free (non-preset) background, flipping the text to dark ink on a light pick
  function applyNoteColor(el, rec) {
    if (rec.color) {
      el.style.background = rec.color;
      el.classList.toggle("board-note--lightbg", swatchIsLight(rec.color));
    } else {
      el.style.background = "";
      el.classList.remove("board-note--lightbg");
    }
  }
  // only NOTES feed the look-memory — not the todos that share these same handlers
  function rememberNoteLook(el, rec) {
    if (!el.classList.contains("board-note")) return;
    lastNoteColor = rec.color || "";
    lastNoteTint = rec.color ? "" : (rec.tint || "");
  }
  function wireTintRow(el, rec) {
    const row = el.querySelector(".board-note__tints");
    if (!row) return;
    row.addEventListener("pointerdown", (e) => e.stopPropagation()); // never starts a drag
    row.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tint]");
      if (!b) return; // the --custom chip has no data-tint — wireNoteColorBtn owns it
      const t = b.dataset.tint;
      row.querySelectorAll(".board-note__tint").forEach((x) => x.classList.remove("is-on"));
      b.classList.add("is-on");
      TINTS.forEach((tt) => el.classList.remove("tint-" + tt));
      if (rec.color) { delete rec.color; applyNoteColor(el, rec); } // a preset tint clears any custom color
      if (t) { el.classList.add("tint-" + t); rec.tint = t; } else delete rec.tint;
      rememberNoteLook(el, rec); // seed the next new note with this look
      saveItems();
    });
  }
  // the --custom chip: opens the shared PJColorPicker (live preview, persist on close).
  // picker presence is checked per-click — colorpicker.js loads AFTER this file here.
  function wireNoteColorBtn(el, rec) {
    const btn = el.querySelector(".board-note__tint--custom");
    if (!btn) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!window.PJColorPicker) return;
      if (PJColorPicker.isOpen()) { PJColorPicker.close(); return; } // second tap dismisses
      PJColorPicker.open({
        anchor: btn,
        color: /^#[0-9a-f]{6}$/i.test(rec.color || "") ? rec.color : "#ff6ec7",
        onChange: (hex) => {
          rec.color = hex;
          TINTS.forEach((t) => el.classList.remove("tint-" + t)); delete rec.tint; // custom wins over presets
          applyNoteColor(el, rec);
          el.querySelectorAll(".board-note__tint").forEach((x) => x.classList.remove("is-on"));
          btn.classList.add("is-on");
          rememberNoteLook(el, rec);
        },
        onClose: () => saveItems(),
        onClear: () => {
          delete rec.color; applyNoteColor(el, rec);
          btn.classList.remove("is-on");
          const none = el.querySelector(".board-note__tint--none"); if (none) none.classList.add("is-on");
          rememberNoteLook(el, rec);
          saveItems();
        },
        clearLabel: "∅ clear color",
      });
    });
  }

  function buildNote(rec) {
    const el = document.createElement("div");
    el.className = "board-item board-note";
    if (rec.tint) el.classList.add("tint-" + rec.tint);
    el.title = "drag to move · click to type";
    if (rec.w) el.style.width = rec.w + "px";
    if (rec.h) el.style.height = rec.h + "px";
    el.innerHTML =
      `<div class="board-note__text" spellcheck="false"></div>` +
      tintRowHTML(rec.tint, !!rec.color) +
      `<button class="board-item__copy" type="button" title="copy text">⧉</button>` +
      `<button class="board-item__del" type="button" title="remove">✕</button>`;
    applyNoteColor(el, rec); // a saved custom background beats the preset-tint classes
    const txt = el.querySelector(".board-note__text");
    // legacy plain-text notes fall back to esc()+<br>; rich notes are ALWAYS sanitized on load
    txt.innerHTML = rec.html != null ? sanitizeHtml(rec.html) : esc(rec.text || "").replace(/\n/g, "<br>");
    // every keystroke: cheap raw commit (matches the old per-keystroke persistence)
    const commitRaw = () => { rec.html = txt.innerHTML; delete rec.text; saveItemsSoon(); }; // debounce: don't re-stringify the whole board every keystroke
    // leaving edit mode: sanitize for real, once
    const commitClean = () => { rec.html = sanitizeHtml(txt.innerHTML); delete rec.text; saveItems(); };
    txt.addEventListener("input", commitRaw);
    txt.addEventListener("blur", () => {
      el.classList.remove("editing");
      txt.removeAttribute("contenteditable");
      if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = 0; } // commitClean below supersedes any pending debounced save
      commitClean(); // blank notes STAY (desktop rule: "don't auto-delete a blank note") — ✕ / Delete removes
    });
    wireTintRow(el, rec);
    wireNoteColorBtn(el, rec); // the --custom chip opens the shared color picker
    wireCopy(el, () => txt.innerText); // innerText keeps rendered line breaks; textContent wouldn't
    // 1st click selects (pill floats via _selectPill), 2nd click edits — see dragItem
    el._enterEdit = () => {
      el.classList.add("editing");
      txt.setAttribute("contenteditable", "true");
      txt.focus();
      const r = document.createRange(); r.selectNodeContents(txt); r.collapse(false);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    el._selectPill = () => { // tile-select: whole text as ONE range → boardtext floats its format pill; no .editing, so the tile still drags
      txt.setAttribute("contenteditable", "true"); // the pill's exec/style commands need a live editable
      txt.focus();
      const r = document.createRange(); r.selectNodeContents(txt);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    el._onDeselect = () => { if (txt.isContentEditable) txt.blur(); }; // leaving the tile drops the pill + commits (blur handler)
    return el;
  }

  /* ---- text — the desktop board's chrome-less canvas text: display text
     straight on the board, no card. Same lifecycle as a note (select, then
     edit); left empty on blur → removes itself. The format pill
     (boardtext.js) targets .board-text__text for free. ---- */
  // seed a text tile's base look from the text tool's last-used {font,size,color};
  // per-char pill edits still win via their own inline spans
  function applyTextStyle(txt, style) {
    if (!txt || !style) return;
    if (style.font) txt.style.fontFamily = "'" + style.font + "', var(--font-display), sans-serif";
    if (style.size) txt.style.fontSize = style.size + "px";
    if (style.color) txt.style.color = style.color;
  }
  function buildText(rec) {
    const el = document.createElement("div");
    el.className = "board-item board-text";
    el.title = "drag to move · click to type";
    if (rec.w) { el.style.width = rec.w + "px"; el.style.maxWidth = "none"; } // an explicit width beats the max-content cap
    el.innerHTML =
      `<div class="board-text__text" spellcheck="false"></div>` +
      `<button class="board-item__copy" type="button" title="copy text">⧉</button>` +
      `<button class="board-item__del" type="button" title="remove">✕</button>` +
      `<span class="board-item__resize" title="drag to resize"></span>`;
    const txt = el.querySelector(".board-text__text");
    applyTextStyle(txt, rec.style); // the last-used text-tool style, persisted per-tile
    txt.innerHTML = sanitizeHtml(rec.html || "");
    const commitRaw = () => { rec.html = txt.innerHTML; saveItemsSoon(); };
    const commitClean = () => { rec.html = sanitizeHtml(txt.innerHTML); saveItems(); };
    txt.addEventListener("input", commitRaw);
    txt.addEventListener("blur", () => {
      el.classList.remove("editing");
      txt.removeAttribute("contenteditable");
      if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = 0; } // commitClean / removal supersedes the debounce
      if (!txt.textContent.trim()) removeItem(rec.id, el); // clicked away empty — it just vanishes (mirrors the desktop text tool)
      else commitClean();
    });
    wireCopy(el, () => txt.innerText);
    el._enterEdit = () => {
      el.classList.add("editing");
      txt.setAttribute("contenteditable", "true");
      txt.focus();
      const r = document.createRange(); r.selectNodeContents(txt); r.collapse(false);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    el._selectPill = () => { // mirrors buildNote: whole-text pill on select, tile stays draggable
      txt.setAttribute("contenteditable", "true");
      txt.focus();
      const r = document.createRange(); r.selectNodeContents(txt);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    el._onDeselect = () => { if (txt.isContentEditable) txt.blur(); };
    addWidthResize(el, rec);
    return el;
  }

  /* ============================================================
     TODO — a little checklist tile. rec.items: [{text, done}],
     text holds sanitized inline HTML (rows are short, sanitize is cheap).
     Desktop-board manners: auto-grows to its rows (no fixed height),
     shares the note's tint dots + custom color, and rows only go
     editable once the tile's picked (1st click selects/moves).
     ============================================================ */
  const todoRowHTML = (it) =>
    `<div class="todo__row${it.done ? " is-done" : ""}">` +
    `<button class="todo__check" type="button" aria-pressed="${it.done ? "true" : "false"}"></button>` +
    `<span class="todo__text" spellcheck="false">${sanitizeHtml(it.text || "")}</span>` + // editable only via el._enterEdit
    `</div>`;

  function buildTodo(rec) {
    const el = document.createElement("div");
    el.className = "board-item board-todo";
    if (rec.tint) el.classList.add("tint-" + rec.tint);
    el.title = "drag to move · click a row to check it off";
    if (rec.w) el.style.width = rec.w + "px";
    // no inline height — the card grows to its rows (old recs' saved h is ignored on purpose)
    const rows = rec.items && rec.items.length ? rec.items : [{ text: "", done: false }];
    el.innerHTML =
      rows.map(todoRowHTML).join("") +
      `<button class="todo__add" type="button">+ add</button>` +
      tintRowHTML(rec.tint, !!rec.color) + // the same color affordances the notes have
      `<button class="board-item__del" type="button" title="remove">✕</button>` +
      `<span class="board-item__resize" title="drag to resize"></span>`;
    applyNoteColor(el, rec); // restore a saved custom background (beats a preset-tint class)
    wireTodo(el, rec);
    wireTintRow(el, rec);
    wireNoteColorBtn(el, rec);
    addWidthResize(el, rec);
    return el;
  }

  function wireTodo(el, rec) {
    const addBtn = el.querySelector(".todo__add");
    const readRows = () => {
      rec.items = Array.from(el.querySelectorAll(".todo__row")).map((row) => ({
        text: sanitizeHtml(row.querySelector(".todo__text").innerHTML),
        done: row.classList.contains("is-done"),
      }));
    };
    const commit = () => { readRows(); saveItems(); };         // structural change (check / add / delete row) → save now
    const commitSoon = () => { readRows(); saveItemsSoon(); }; // per-keystroke text → keep rec current, defer the write
    const focusEnd = (span) => {
      span.focus();
      const r = document.createRange(); r.selectNodeContents(span); r.collapse(false);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    const addRow = (after, text = "") => {
      const row = document.createElement("div");
      row.className = "todo__row";
      const ce = el.classList.contains("editing") ? ` contenteditable="true"` : ""; // a row added mid-edit is typable straight away
      row.innerHTML =
        `<button class="todo__check" type="button" aria-pressed="false"></button>` +
        `<span class="todo__text"${ce} spellcheck="false">${text}</span>`;
      el.insertBefore(row, after ? after.nextSibling : addBtn);
      return row;
    };
    el._enterEdit = (ev) => { // 2nd click on a selected todo → rows go editable, caret lands in the clicked row
      el.classList.add("editing");
      el.querySelectorAll(".todo__text").forEach((s) => s.setAttribute("contenteditable", "true"));
      const row = ev && ev.target && ev.target.closest ? ev.target.closest(".todo__row") : null;
      const span = (row && row.querySelector(".todo__text")) || el.querySelector(".todo__text");
      if (span) focusEnd(span);
    };
    el._onDeselect = () => { // clicked away → leave edit mode + persist (rows go inert/movable again)
      if (!el.classList.contains("editing")) return;
      el.classList.remove("editing");
      el.querySelectorAll(".todo__text").forEach((s) => s.removeAttribute("contenteditable"));
      commit();
    };
    el.addEventListener("click", (e) => {
      const check = e.target.closest(".todo__check");
      if (!check) return;
      const row = check.closest(".todo__row");
      const done = row.classList.toggle("is-done");
      check.setAttribute("aria-pressed", done ? "true" : "false");
      commit();
    });
    el.addEventListener("input", (e) => { if (e.target.closest(".todo__text")) commitSoon(); });
    el.addEventListener("keydown", (e) => {
      const span = e.target.closest(".todo__text");
      if (!span) return;
      if (e.key === "Enter") {
        e.preventDefault();
        const newRow = addRow(span.closest(".todo__row"));
        commit();
        focusEnd(newRow.querySelector(".todo__text"));
      } else if (e.key === "Backspace" && !span.textContent.trim()) {
        const row = span.closest(".todo__row");
        const all = Array.from(el.querySelectorAll(".todo__row"));
        if (all.length <= 1) return; // always keep at least one row
        e.preventDefault();
        const idx = all.indexOf(row);
        const prev = all[idx - 1] || all[idx + 1];
        row.remove();
        commit();
        if (prev) focusEnd(prev.querySelector(".todo__text"));
      }
    });
    addBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
    addBtn.addEventListener("click", () => {
      if (!el.classList.contains("editing")) { selectItem(el); el._enterEdit(); } // adding a row implies typing → select + edit first
      const all = el.querySelectorAll(".todo__row");
      const newRow = addRow(all[all.length - 1] || null);
      commit();
      focusEnd(newRow.querySelector(".todo__text"));
    });
  }

  function stampTodo(x, y, w) {
    const rec = { id: uid(), type: "todo", items: [{ text: "", done: false }], x, y, w }; // no h — the card grows to its rows
    items.push(rec); saveItems();
    const el = createItemEl(rec);
    // fresh list → straight into typing (rows aren't editable until then); select so
    // the next empty-board click runs _onDeselect and puts the rows back to inert.
    // synchronous on purpose — a deferred (rAF) focus can land after the gesture's
    // trailing click and silently lose, leaving an inert empty tile
    if (el && el._enterEdit) { selectItem(el); el._enterEdit(); }
  }

  /* ============================================================
     IMG — drop an image file straight onto the board.
     ============================================================ */
  function buildImg(rec) {
    const el = document.createElement("div");
    el.className = "board-item board-img";
    el.title = "drag to move · click to select";
    if (rec.w) el.style.width = rec.w + "px";
    if (rec.h) el.style.height = rec.h + "px";
    // a synced img from another device arrives without its bytes (board-cloud strips
    // data: srcs — they'd blow the Realtime payload cap) → render an honest ghost
    el.innerHTML =
      (rec.src
        ? `<img src="${rec.src}" draggable="false" alt="">`
        : `<span class="board-img__ghost">image on another device ✦</span>`) +
      `<button class="board-item__del" type="button" title="remove">✕</button>` +
      `<span class="board-item__resize" title="drag to resize"></span>`;
    if (!rec.src) el.classList.add("board-img--ghost");
    el.style.transformOrigin = "top left";
    if (rec.scale && rec.scale !== 1) el.style.transform = `scale(${rec.scale})`;
    addResize(el, rec);
    return el;
  }

  // #board wins the drop (stopPropagation) over the window-level catch-all below,
  // which otherwise would let the browser navigate away with the dropped file.
  board.addEventListener("dragover", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  board.addEventListener("drop", (e) => {
    e.preventDefault(); e.stopPropagation();
    const file = e.dataTransfer && Array.from(e.dataTransfer.files || []).find((f) => f.type.startsWith("image/"));
    if (!file) return; // non-image drops: ignored, no navigation
    const dropX = e.clientX, dropY = e.clientY;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 1024;
        const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const dw = Math.max(1, Math.round(img.naturalWidth * scale));
        const dh = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas"); // offscreen — never attached to the page
        canvas.width = dw; canvas.height = dh;
        canvas.getContext("2d").drawImage(img, 0, 0, dw, dh);
        const src = canvas.toDataURL("image/jpeg", 0.82);
        const w = Math.min(320, dw), h = w * (dh / dw);
        const rec = { id: uid(), type: "img", src, x: Math.max(0, dropX - w / 2), y: Math.max(0, dropY - h / 2), w, h };
        items.push(rec);
        if (saveItems()) createItemEl(rec); // only place it if it actually persisted
        else { items.pop(); pjToast("board's full — that image was too big to save, so i left it off"); } // roll back: no phantom, no cascade
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  function createItemEl(rec) {
    let el;
    if (rec.type === "stamp") el = buildStamp(rec);
    else if (rec.type === "agent") el = buildAgent(rec);
    else if (rec.type === "link") el = buildLink(rec);
    else if (rec.type === "note") el = buildNote(rec);
    else if (rec.type === "todo") el = buildTodo(rec);
    else if (rec.type === "text") el = buildText(rec);
    else if (rec.type === "img") el = buildImg(rec);
    else return;
    el.dataset.id = rec.id;
    el.style.left = (rec.x || 0) + "px"; el.style.top = (rec.y || 0) + "px";
    el.style.zIndex = ++topZ;
    board.appendChild(el);
    dragItem(el, rec);
    return el;
  }

  /* ---- shared drag + per-type click ---- */
  // what a plain click (not a drag) does, per type — "edit" kinds select first;
  // a 2nd click on the lone selection drops the caret in (the desktop contract)
  function clickItem(rec) {
    if (rec.type === "stamp" || rec.type === "img") return "select";
    if (rec.type === "agent") { location.href = "/agent.html"; return null; } // homepage board agent → the agents page
    if (rec.type === "link") { if (rec.url) window.open(rec.url, "_blank", "noopener"); return null; }
    if (rec.type === "note" || rec.type === "todo" || rec.type === "text") return "edit";
    return null;
  }

  function dragItem(el, rec) {
    const del = el.querySelector(".board-item__del");
    if (del) {
      del.addEventListener("pointerdown", (e) => e.stopPropagation());
      del.addEventListener("click", (e) => { e.stopPropagation(); removeItem(rec.id, el); });
    }
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || document.body.classList.contains("draw-mode")) return;
      // .todo__text routes through select/drag now — rows aren't editable until the tile's picked
      if (e.target.closest(".board-item__del,.board-item__copy,.board-link__copy,.todo__check,.todo__add,.board-note__tints")) return;
      if (el.classList.contains("editing")) return; // note/todo/text is being typed in — let native editing work
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.style.zIndex = ++topZ;
      const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      const sx = e.clientX, sy = e.clientY;
      const ol = parseFloat(el.style.left) || 0, ot = parseFloat(el.style.top) || 0;
      let moved = false;
      let px = ol, py = ot, raf = 0;
      const flush = () => { raf = 0; el.style.left = px + "px"; el.style.top = py + "px"; };
      const mv = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > 8) { moved = true; el.classList.add("dragging"); } /* 8px — trackpad clicks wobble */
        if (!moved) return;
        px = Math.max(0, Math.min(ol + dx, vw - w));
        py = Math.max(0, Math.min(ot + dy, vh - h));
        if (!raf) raf = requestAnimationFrame(flush); // coalesce to one layout/paint per frame
      };
      const up = (ev) => {
        if (raf) { cancelAnimationFrame(raf); flush(); }
        el.classList.remove("dragging");
        el.removeEventListener("pointermove", mv);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        if (moved) { rec.x = parseFloat(el.style.left) || 0; rec.y = parseFloat(el.style.top) || 0; saveItems(); }
        else {
          const act = clickItem(rec);
          if (act === "select") selectItem(el); // click a stamp → select it (delete via ✕ or Delete key)
          else if (act === "edit") {
            const reEdit = selectedEl === el; // 2nd click on the lone selection → drop the caret in
            selectItem(el);
            if (reEdit && el._enterEdit) el._enterEdit(ev);
            else if (el._selectPill) el._selectPill(); // 1st click: whole-text pill floats, tile still drags
          } else deselect(); // links/agents — the action ran; nothing stays selected
        }
      };
      el.addEventListener("pointermove", mv);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
    });
  }

  /* ---- creators ---- */
  function stampTile(x, y, w, h) {
    const src = VAPOR[Math.floor(Math.random() * VAPOR.length)];
    const rec = { id: uid(), type: "stamp", src, x, y, w, h };
    items.push(rec); saveItems(); createItemEl(rec);
  }
  // click a face in the picker → drop her on the board (staggered so they don't stack)
  function placeAgentAuto(id) {
    const n = items.filter((r) => r.type === "agent").length;
    const w = 150, h = w / CAT_AR;
    const x = Math.max(20, Math.min(window.innerWidth - w - 30, 70 + n * 46));
    const y = Math.max(20, Math.min(window.innerHeight - h - 30, 90 + n * 34));
    const rec = { id: uid(), type: "agent", agent: id, x, y, w, lastFed: Date.now() };
    items.push(rec); saveItems(); createItemEl(rec);
    renderPicker();
  }
  function stampNote(x, y, w, h) {
    const rec = { id: uid(), type: "note", html: "", x, y, w, h };
    if (lastNoteColor) rec.color = lastNoteColor;   // seed the last-used note look — custom color wins,
    else if (lastNoteTint) rec.tint = lastNoteTint; // else the last preset tint; neither → the default glass note
    items.push(rec); saveItems();
    const el = createItemEl(rec);
    if (el && el._enterEdit) el._enterEdit(); // sync — see stampTodo
  }
  function stampText(x, y, w) {
    const rec = { id: uid(), type: "text", html: "", x, y }; // no h — always hugs vertically; w only when drag-drawn
    if (w) rec.w = w;
    const style = window.PJTextStyle && window.PJTextStyle.last(); // seed with the last-used text-tool font/size/color
    if (style && (style.font || style.size || style.color)) rec.style = style;
    items.push(rec); saveItems();
    const el = createItemEl(rec);
    if (el && el._enterEdit) el._enterEdit(); // sync — see stampTodo
  }

  /* ---- the agent picker: click a face → auto-place; placed agents drop out; "see all" → shop ---- */
  let picker = null;
  const placedAgentIds = () => new Set(items.filter((r) => r.type === "agent").map((r) => r.agent));
  function renderPicker() {
    if (!picker) return;
    const placed = placedAgentIds();
    const avail = roster.filter((a) => !placed.has(agentIdOf(a)));
    picker.innerHTML =
      `<div class="agent-picker__row">` +
        (avail.length
          ? avail.map((a) => {
              const id = agentIdOf(a);
              return `<button class="agent-picker__face" type="button" data-id="${id}" style="--ac:${a.accent}" title="${esc(a.name)}">
                <video src="${a.clip}" poster="${a.poster}" muted loop autoplay playsinline></video>
                <span>${esc(a.name)}</span></button>`;
            }).join("")
          : `<span class="agent-picker__empty">all on the board ✦</span>`) +
      `</div>` +
      `<a class="agent-picker__all" href="/agent.html">see all →</a>`;
  }
  if (roster.length) {
    picker = document.createElement("div");
    picker.className = "agent-picker";
    document.body.appendChild(picker);
    picker.addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (b) placeAgentAuto(b.dataset.id);
    });
    renderPicker();
  }

  /* ============================================================
     PEN — freehand white holo ink (its own persistent layer)
     Engine lives in board-kit.js (PJKit.createPen); this board
     keeps only its store. Points are viewport px — the board is
     position:fixed inset:0, so clientX/Y == svg units and no
     toLocal conversion is needed.
     ============================================================ */
  const STROKES_KEY = "pj_strokes_v1";
  let strokes = [];
  try { const s = JSON.parse(localStorage.getItem(STROKES_KEY) || "null"); if (Array.isArray(s)) strokes = s; } catch (_) {}
  const saveStrokes = () => {
    try { localStorage.setItem(STROKES_KEY, JSON.stringify(strokes)); cloudSave(); }
    catch (_) { pjToast("couldn't save — board's too big (that image maybe?)"); }
  };
  const pen = PJKit.createPen({ host: board, getStrokes: () => strokes, onChange: saveStrokes });
  pen.renderAll(); // paint saved doodles on load

  /* ---- modes (link is no longer a mode — its dock button opens the modal, like the desktop) ---- */
  let mode = "select"; // select | rect | agent | note | todo | text | pen
  const BTNS = { select: cursorBtn, rect: rectBtn, agent: agentBtn, note: noteBtn, todo: todoBtn, text: textBtn, pen: penBtn };
  const setMode = (m) => {
    mode = m;
    document.body.classList.toggle("draw-mode", m === "rect" || m === "note" || m === "todo" || m === "text" || m === "pen");
    Object.entries(BTNS).forEach(([k, btn]) => btn && btn.setAttribute("aria-pressed", m === k ? "true" : "false"));
    if (picker) picker.classList.toggle("show", m === "agent");
  };
  rectBtn && rectBtn.addEventListener("click", () => setMode("rect"));
  cursorBtn && cursorBtn.addEventListener("click", () => setMode("select"));
  agentBtn && agentBtn.addEventListener("click", () => setMode("agent"));
  linkBtn && linkBtn.addEventListener("click", () => { setMode("select"); openLinkModal(); }); // disarm any draw tool first
  noteBtn && noteBtn.addEventListener("click", () => setMode("note"));
  todoBtn && todoBtn.addEventListener("click", () => setMode("todo"));
  textBtn && textBtn.addEventListener("click", () => setMode("text"));
  penBtn && penBtn.addEventListener("click", () => setMode("pen"));
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input,textarea,[contenteditable]")) return;
    // ⌘⇧Z / ⌘Y / ⌘R → redo a stroke taken back by undo. checked before plain ⌘Z below since
    // Shift+Z's key is still "z"/"Z". ⌘R doubles as reload — preventDefault so it redoes instead.
    if ((e.metaKey || e.ctrlKey) && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y" || e.key.toLowerCase() === "r")) { e.preventDefault(); pen.redo(); return; }
    // ⌘/Ctrl+Z → take back the last pen stroke
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); pen.undo(); return; }
    // Delete / Backspace removes the selected stamp
    if ((e.key === "Delete" || e.key === "Backspace") && selectedEl) {
      e.preventDefault();
      const el = selectedEl; selectedEl = null;
      removeItem(el.dataset.id, el);
      return;
    }
    if (e.metaKey || e.ctrlKey) return; // plain single-key tools only — never ride ⌘/Ctrl combos (⌘L, ⌘T…)
    const k = e.key.toLowerCase();
    if (k === "r") setMode("rect");
    else if (k === "a") setMode("agent");
    else if (k === "l") { setMode("select"); openLinkModal(); } // mirrors the desktop 'l' → add-link modal
    else if (k === "n") setMode("note");
    else if (k === "t") setMode("text"); // desktop keys: T text…
    else if (k === "d") setMode("todo"); // …D todo (todo gave its key to text)
    else if (k === "p") setMode("pen");
    else if (k === "v" || e.key === "Escape") { setMode("select"); deselect(); }
  });
  setMode("select");

  /* ---- board interactions: rect/note/todo/text draw a box; agents auto-place
     via the picker; links go through the modal ---- */
  board.addEventListener("pointerdown", (e) => {
    // a click on empty board space clears any stamp selection
    if (e.button === 0 && !e.target.closest(".board-item") && !e.target.closest(".dock")) deselect();
    // pen → freehand ink (its own capture); everything else falls through
    if (mode === "pen" && e.button === 0 && !e.target.closest(".dock")) { pen.down(e); return; }
    if (mode === "select" || mode === "agent" || mode === "pen" || e.button !== 0 || e.target.closest(".dock")) return;

    // rect / note / todo / text → rubber-band draw (the dashed box becomes the item)
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    const rb = document.createElement("div");
    rb.className = "draw-rect";
    document.body.appendChild(rb);
    const geom = (ev) => {
      const x = Math.min(sx, ev.clientX);
      const w = Math.abs(ev.clientX - sx);
      const y = Math.min(sy, ev.clientY);
      const h = Math.abs(ev.clientY - sy);
      return { x, y, w, h };
    };
    const draw = (ev) => {
      const g = geom(ev);
      rb.style.left = g.x + "px"; rb.style.top = g.y + "px";
      rb.style.width = g.w + "px"; rb.style.height = g.h + "px";
    };
    const done = (ev) => {
      window.removeEventListener("pointermove", draw);
      window.removeEventListener("pointerup", done);
      const g = geom(ev);
      rb.remove();
      if (mode === "text") { // plain click → hug-content text; a sideways drag sets the wrap width
        setMode("select");
        if (g.w > 30) stampText(g.x, g.y, Math.max(120, g.w));
        else stampText(Math.max(0, ev.clientX - 8), Math.max(0, ev.clientY - 22)); // caret offsets the pad + half the first line
        return;
      }
      if (g.w > 30 && g.h > 30) {
        if (mode === "note") { stampNote(g.x, g.y, g.w, g.h); setMode("select"); }
        else if (mode === "todo") { stampTodo(g.x, g.y, g.w); setMode("select"); } // width only — the list owns its height
        else stampTile(g.x, g.y, g.w, g.h);
      }
    };
    window.addEventListener("pointermove", draw);
    window.addEventListener("pointerup", done);
  });

  /* ---- double-click empty board space (select mode only) → instant note ---- */
  board.addEventListener("dblclick", (e) => {
    if (mode !== "select") return;
    if (e.target.closest(".board-item, .dock, .board__logo, .searchbar, .agent-menu")) return;
    stampNote(Math.max(0, e.clientX - 100), Math.max(0, e.clientY - 60), 200, 140);
  });

  /* ---- stray drops: only the buddies accept them (their zones stopPropagation
     before these fire). Anywhere else, cancel — otherwise the browser navigates
     the whole board away to the dropped file. ---- */
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "none"; // honest no-drop cursor off-buddy
  });
  window.addEventListener("drop", (e) => e.preventDefault());

  /* ---- clear: wipe every item + every pen stroke, keep the logo ---- */
  if (resetBtn) resetBtn.addEventListener("click", () => {
    board.querySelectorAll(".board-item").forEach((el) => el.remove());
    items = []; saveItems(); renderPicker();
    strokes = []; saveStrokes();
    pen.renderAll(); // repaint from the now-empty store
  });

  /* ============================================================
     FIRST-RUN WELCOME — a brand-new visitor lands on a near-blank
     canvas (just the logo + one search pill), which reads as broken.
     Seed a small, charming arrangement ONCE so a newcomer instantly
     gets that this page is a draggable freeform board. Mirrors the
     agent board's seedDemoBoard() in spirit — but the home board has
     NO camera (items render at raw viewport px), so every seeded tile
     is placed relative to the LIVE viewport (cx = innerWidth/2) and
     clamped to always land on-screen. Each tile carries a harmless
     `demo` tag (survives save/load, ignored by the builders).
     ============================================================ */
  const HOME_SEEDED_KEY = "pj_home_seeded_v1";
  const homeSeeded = () => { try { return localStorage.getItem(HOME_SEEDED_KEY) === "1"; } catch (_) { return true; } };
  const markHomeSeeded = () => { try { localStorage.setItem(HOME_SEEDED_KEY, "1"); } catch (_) {} };

  function seedHomeBoard() {
    const vw = window.innerWidth;
    const cx = Math.round(vw / 2);
    // two-column cluster, centered on the viewport; fixed widths total ~584px so it fits a laptop
    const clusterW = 584;
    const originX = Math.round(cx - clusterW / 2);
    const ax = originX;         // left column x
    const bx = originX + 314;   // right column x
    const fit = (x, w) => Math.max(8, Math.min(x, vw - w - 8)); // no camera — never let a tile fall off-screen
    const wx = fit(ax, 290);    // welcome-note left (reused to anchor the doodle underline)

    const seeded = [
      // welcome — the "this whole thing is a board" note
      { id: uid(), type: "note", demo: "welcome", tint: "cream",
        text: "welcome to poppyjam ✦\n\nthis whole page is a board — grab anything and fling it around. it's yours, nothing here is precious.",
        x: wx, y: 96, w: 290, h: 156 },
      // todo — a real checklist, with one row already done so "done" explains itself
      { id: uid(), type: "todo", demo: "todo",
        items: [
          { text: "drag me somewhere ✋", done: false },
          { text: "double-click empty space to type", done: false },
          { text: "hit “see the stuff ↓” for Ben's apps", done: false },
          { text: "this is what done looks like", done: true },
        ],
        x: fit(bx, 270), y: 96, w: 270 },
      // pink note — the recolor hint
      { id: uid(), type: "note", demo: "note", tint: "pink",
        text: "double-click me to write ✍️\nrecolor me with the dots ↓",
        x: fit(ax, 250), y: 272, w: 250, h: 140 },
      // kitty — a living face, so the page feels alive on the very first visit
      { id: uid(), type: "agent", demo: "agent", agent: "kitty",
        x: fit(bx, 150), y: 304, w: 150, lastFed: Date.now() },
      // link — the on-ramp to the shop / the agents
      { id: uid(), type: "link", demo: "link", url: "/agent.html",
        title: "meet the agents — desktop pets that live on your screen ↗",
        x: fit(ax, 300), y: 448, w: 300, h: 72 },
    ];
    items.push(...seeded);

    // one short hand-drawn flourish: a wavy underline under the welcome title (viewport px, like the tiles)
    const uy = 140;
    strokes.push({ id: uid(), pts: [
      [wx + 14, uy + 2], [wx + 54, uy - 4], [wx + 96, uy + 3], [wx + 138, uy - 3],
      [wx + 180, uy + 3], [wx + 218, uy - 2],
    ] });

    saveItems();
    saveStrokes();
    pen.renderAll();   // paint the freshly-seeded doodle (the load-time renderAll ran on an empty store)
    markHomeSeeded();
  }

  // seed ONLY a truly-new visitor: no saved items, no saved ink, and not already seeded.
  // (a cleared board writes "[]" to both keys, so === null is false there — the demo never
  //  resurrects after a clear; homeSeeded() double-guards it. reads are wrapped so a locked-
  //  down localStorage defaults to "don't seed" instead of throwing during board init.)
  // a stored session on a FRESH device means this person's cloud board is about to
  // land (cloud sync below) — don't flash the welcome seed over it. Same sb-* key
  // family pjSignOut torches; auth itself hasn't loaded yet (script order), so the
  // raw localStorage token is the only signed-in signal available this early.
  const hasCloudSession = (() => {
    try { return Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.includes("auth-token")); }
    catch (_) { return false; }
  })();
  const firstVisit = (() => {
    try {
      return localStorage.getItem(ITEMS_KEY) === null &&
             localStorage.getItem(STROKES_KEY) === null &&
             !homeSeeded() && !hasCloudSession;
    } catch (_) { return false; }
  })();
  if (firstVisit) seedHomeBoard();

  /* ---- restore saved items + keep hunger ticking ---- */
  // prune invisible ghosts first: an empty text item normally removes itself on blur,
  // but one orphaned mid-gesture (tab close, crash) would haunt the board forever
  let pruned = false;
  for (let i = items.length - 1; i >= 0; i--) {
    const r = items[i];
    if (r.type === "text" && !String(r.html || r.text || "").replace(/<[^>]*>/g, "").trim()) { items.splice(i, 1); pruned = true; }
  }
  if (pruned) saveItems(); // write the exorcism back, or the ghosts return next load
  items.forEach(createItemEl);
  // the centerpiece logo sits ON TOP of the restored stamps by default
  const topLogo = board.querySelector(".board__logo");
  if (topLogo) topLogo.style.zIndex = ++topZ;
  setInterval(() => board.querySelectorAll(".agent").forEach((el) => el._refresh && el._refresh()), 60000);

  /* ============================================================
     CLOUD SYNC — the home board joins board_state as agent 'home'.
     Everything above boots from localStorage (fast first paint,
     fully working signed out). Once the late-loading auth stack
     resolves — script order is board.js → … → supa.js → pj-auth.js
     → board-cloud.js — this wires the SAME PJBoardCloud adapter the
     agent board (capture.html) uses: prime() pulls the cloud copy
     (cloud wins on web), every local save above pushes via
     cloudSave() (debounced in the adapter), and Realtime applies
     edits from other devices live. Signed out, none of this runs.
     ============================================================ */
  const boardBlob = () => JSON.stringify({ v: 1, items, strokes, logo: getLogoState() });

  // jsonb reorders object keys, so a plain string compare of local vs cloud
  // false-alarms (and repaints) every boot — compare key-order-independently.
  const canon = (v) => {
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    if (v && typeof v === "object")
      return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
    return JSON.stringify(v);
  };
  const sameBoard = (a, b) => {
    if (a == null || b == null) return a === b;
    try { return canon(JSON.parse(a)) === canon(JSON.parse(b)); } catch (_) { return a === b; }
  };

  // the "local" half the cloud adapter reads/mirrors — the same stores boot reads
  const cloudLocal = {
    load() {
      try { // an untouched board reads as null, not "{empty}" — never seed the cloud with blankness
        if (localStorage.getItem(ITEMS_KEY) === null && localStorage.getItem(STROKES_KEY) === null) return null;
      } catch (_) {}
      return boardBlob();
    },
    save(json) {
      let s; try { s = JSON.parse(json); } catch (_) { return; }
      if (!s) return;
      try {
        if (Array.isArray(s.items)) localStorage.setItem(ITEMS_KEY, JSON.stringify(s.items));
        if (Array.isArray(s.strokes)) localStorage.setItem(STROKES_KEY, JSON.stringify(s.strokes));
        if (s.logo && typeof s.logo.cx === "number") localStorage.setItem(LOGO_KEY, JSON.stringify(s.logo));
      } catch (_) {}
    },
  };

  // a blob from another device (or the boot pull) becomes THE board: replace
  // memory + DOM wholesale — the same last-write-wins the agent board lives by.
  // A tile mid-edit gets blur-committed by deselect() first, but under the
  // applyingRemote guard that commit stays local — accepted V1 race.
  function applyRemote(blobStr) {
    let s; try { s = JSON.parse(blobStr); } catch (_) { return; }
    if (!s || typeof s !== "object") return;
    applyingRemote = true;
    try {
      deselect();
      closeAgentMenu();
      if (Array.isArray(s.items)) {
        board.querySelectorAll(".board-item").forEach((el) => el.remove());
        items = s.items;
        items.forEach(createItemEl);
        renderPicker();
      }
      if (Array.isArray(s.strokes)) { strokes = s.strokes; pen.renderAll(); }
      applyLogoState(s.logo);
      const lg = board.querySelector(".board__logo");
      if (lg) lg.style.zIndex = ++topZ; // centerpiece back on top, same as boot
    } finally { applyingRemote = false; }
  }

  let cloudWiring = false;
  async function wireCloud() {
    if (cloudBoard || cloudWiring || !window.pjAuth || !window.PJBoardCloud) return;
    if (!window.pjAuth.user()) return; // signed out — a later sign-in re-runs this via onChange
    cloudWiring = true;
    const before = cloudLocal.load(); // snapshot BEFORE prime mirrors the cloud into the stores
    const cloud = window.PJBoardCloud.create({
      supa: window.pjAuth.client,
      agent: "home",
      local: cloudLocal,
      onRemote: (blob) => {
        try { if (!sameBoard(blob, boardBlob())) applyRemote(blob); } // skip content-identical echoes — no needless repaint
        catch (e) { console.warn("[poppyjam] home board remote:", e); }
      },
    });
    try {
      await cloud.prime();
      cloudBoard = cloud;
      const primed = cloud.load();
      if (primed != null && !sameBoard(primed, before)) applyRemote(primed); // the cloud copy won boot — repaint
    } catch (e) { console.warn("[poppyjam] home board cloud:", e); }
    cloudWiring = false;
  }

  // classic body scripts (incl. pj-auth.js) have all run by "load"; pjAuth.ready()
  // then settles the session (zombie-verified) before we decide to wire.
  window.addEventListener("load", () => {
    if (!window.pjAuth) return; // supabase vendor missing — the page already degrades to local everywhere else
    window.pjAuth.ready().then(wireCloud).catch(() => {});
    window.pjAuth.onChange((u) => {
      if (u) wireCloud(); // signed in without a page nav — start syncing now
      else if (cloudBoard) { try { cloudBoard.stop(); } catch (_) {} cloudBoard = null; } // signed out → back to local-only
    });
  });
}
