/* ============================================================
   POPPYJAM ✦ searchbar.js — the glass search pills
   ─────────────────────────────────────────────────────────
   Search pills so the board doubles as a browser homepage —
   and there can be a few of them now, each locked to its own
   engine (one for google, one for amazon, ...).
     "/"    — focus the pill you used last (adds one if none)
     Enter  — search in the SAME tab (homepage convention)
     glyph  — engine menu per pill (choice sticks per pill)
     S      — add a pill, same as the dock search tool (max 5)
   Every pill is a board toy: drag it from anywhere but the
   input (drag.js), ✕ removes just that pill, "✕ clear" goes
   back to the default — one google pill under the logo.
   The whole list persists as [{engine,cx,cy}] —
   cx/cy null = the CSS default spot; `under` computes a spot
   below the previous pill once, then persists like any drag.
   Adding an engine = one line in ENGINES. A first-visit tip
   floats under the engine glyph until any glyph is clicked.
   Amazon pills show the associates disclosure under the pill
   while AMAZON_TAG is set — no tag, no affiliate link, no line.
   board.js is untouched; pointer events stop at each pill so
   clicks never stamp the board.
   ============================================================ */

(() => {
  // amazon associates tracking id — empty string disables tagging (and the disclosure line)
  const AMAZON_TAG = "poppyjam-20";

  /* optional extraParams on an engine = affiliate/etc params appended after the
     query (only when set, so URLs never grow an empty param) */
  const ENGINES = [
    { name: "Google",     glyph: "G", url: "https://www.google.com/search?q=" },
    { name: "DuckDuckGo", glyph: "D", url: "https://duckduckgo.com/?q=" },
    { name: "Bing",       glyph: "B", url: "https://www.bing.com/search?q=" },
    { name: "YouTube",    glyph: "Y", url: "https://www.youtube.com/results?search_query=" },
    { name: "Wikipedia",  glyph: "W", url: "https://en.wikipedia.org/wiki/Special:Search?search=" },
    { name: "Etsy",       glyph: "E", url: "https://www.etsy.com/search?q=" },
    { name: "Amazon",     glyph: "A", url: "https://www.amazon.com/s?k=", extraParams: AMAZON_TAG ? { tag: AMAZON_TAG } : null },
  ];
  const LIST_KEY = "pj_search_bars_v1"; // [{engine,cx,cy}] in board order
  const MAX_PILLS = 5;

  const tpl = document.getElementById("searchbar-template");
  const dockBtn = document.getElementById("tool-search");
  if (!tpl) return;

  let pills = []; // live pills, same order as saved
  let mru = null; // the pill "/" should focus — the last one touched

  /* first-visit tips — a tiny two-step tour, each step gone forever once it's done its job.
     step 1 rides the first pill's engine glyph (created in makePill); dismissing it — any
     glyph click, or removing that pill — reveals step 2 over the dock, which any dock
     press retires. */
  const TIP_KEY = "pj_search_tip_v1";
  const TIP2_KEY = "pj_board_tip_v1";
  let tipEl = null;
  let tip2El = null;
  const seen = (k) => { try { return localStorage.getItem(k) === "1"; } catch (_) { return true; } };
  const mark = (k) => { try { localStorage.setItem(k, "1"); } catch (_) {} };
  const tipSeen = () => seen(TIP_KEY);
  const dismissTip2 = () => {
    if (tip2El) { tip2El.remove(); tip2El = null; }
    mark(TIP2_KEY);
  };
  const showTip2 = () => {
    const dock = document.getElementById("dock");
    if (!dock || tip2El || seen(TIP2_KEY)) return;
    tip2El = document.createElement("span");
    tip2El.className = "dock__tip";
    tip2El.setAttribute("aria-hidden", "true"); // the dock tools all carry their own titles
    tip2El.textContent = "make this corner yours — decorate the page with these tools";
    dock.appendChild(tip2El);
    dock.addEventListener("pointerdown", dismissTip2, { once: true });
  };
  const dismissTip = () => {
    if (tipEl) { tipEl.remove(); tipEl = null; }
    mark(TIP_KEY);
    showTip2(); // step two: the dock
  };
  const save = () => { try { localStorage.setItem(LIST_KEY, JSON.stringify(pills.map((p) => p.rec))); } catch (_) {} };
  const closeMenus = (except) => pills.forEach((p) => { if (p !== except) p.closeMenu(); });
  const isEngine = (n) => ENGINES.some((e) => e.name === n);

  /* ---- load the list (migrates the old single-pill v1 keys once) ---- */
  const load = () => {
    try {
      const s = JSON.parse(localStorage.getItem(LIST_KEY) || "null");
      if (Array.isArray(s)) return s.slice(0, MAX_PILLS).map((b) => ({
        engine: isEngine(b.engine) ? b.engine : "Google",
        cx: typeof b.cx === "number" ? b.cx : null,
        cy: typeof b.cy === "number" ? b.cy : null,
      }));
    } catch (_) {}
    /* old keys: one pill — keep its engine/spot/removed-ness, then retire the keys */
    const on = localStorage.getItem("pj_search_on_v1");
    const eng = localStorage.getItem("pj_search_engine_v1");
    let p = null;
    try { p = JSON.parse(localStorage.getItem("pj_search_pos_v1") || "null"); } catch (_) {}
    /* brand-new visitor (no old keys either) — the default board: one google pill */
    if (on === null && eng === null && !p) return [
      { engine: "Google", cx: null, cy: null },
    ];
    ["pj_search_on_v1", "pj_search_engine_v1", "pj_search_pos_v1"].forEach((k) => { try { localStorage.removeItem(k); } catch (_) {} });
    if (on === "0") return [];
    return [{
      engine: isEngine(eng) ? eng : "Google",
      cx: p && typeof p.cx === "number" ? p.cx : null,
      cy: p && typeof p.cy === "number" ? p.cy : null,
    }];
  };

  /* ---- one pill, cloned from the template ---- */
  const makePill = (rec) => {
    const el = tpl.content.firstElementChild.cloneNode(true);
    const engineBtn = el.querySelector(".searchbar__engine");
    const input = el.querySelector(".searchbar__input");
    const menu = el.querySelector(".searchbar__menu");
    const delBtn = el.querySelector(".board-item__del");
    const note = el.querySelector(".searchbar__note");

    let engine = ENGINES.find((e) => e.name === rec.engine) || ENGINES[0];

    /* a rec marked `under` (the default amazon) takes its spot below the previous pill,
       once — after that it saves plain cx/cy like anything else on the board */
    if (rec.under) {
      delete rec.under;
      const prev = pills[pills.length - 1];
      if (prev) {
        const r = prev.el.getBoundingClientRect();
        const gap = tipEl ? 46 : 16; // leave room for the first-visit tip when it's showing
        rec.cx = Math.min((r.left + r.width / 2) / window.innerWidth, 0.94);
        rec.cy = Math.min((r.bottom + gap + r.height / 2) / window.innerHeight, 0.92);
      }
    }

    /* first pill teaches the engine glyph until any glyph gets clicked */
    if (pills.length === 0 && !tipSeen()) {
      tipEl = document.createElement("span");
      tipEl.className = "searchbar__tip";
      tipEl.setAttribute("aria-hidden", "true"); // the glyph's aria-label already says this
      tipEl.textContent = "click to switch sites / search engines";
      el.appendChild(tipEl);
    }

    const closeMenu = () => {
      menu.hidden = true;
      engineBtn.setAttribute("aria-expanded", "false");
    };
    const pill = { rec, el, closeMenu, focus() { input.focus(); input.select(); } };

    const openMenu = () => {
      // flip upward when the pill sits too low for the menu to fit below
      const room = window.innerHeight - el.getBoundingClientRect().bottom;
      menu.classList.toggle("searchbar__menu--up", room < 340);
      menu.hidden = false;
      engineBtn.setAttribute("aria-expanded", "true");
      (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild).focus();
    };

    const setEngine = (e) => {
      engine = e;
      rec.engine = e.name;
      engineBtn.textContent = e.glyph;
      engineBtn.title = `engine: ${e.name} — click to switch`;
      engineBtn.setAttribute("aria-label", `search engine: ${e.name} — click to switch`);
      input.placeholder = `search ${e.name.toLowerCase()}`; // engine feedback beyond the letter
      note.hidden = !(e.name === "Amazon" && AMAZON_TAG); // disclosure only while tagging is live
      [...menu.children].forEach((b, i) => b.setAttribute("aria-checked", ENGINES[i] === e ? "true" : "false"));
    };

    /* tiny engine menu, built from ENGINES */
    ENGINES.forEach((e) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "searchbar__opt";
      b.setAttribute("role", "menuitemradio");
      b.innerHTML = `<b aria-hidden="true">${e.glyph}</b>${e.name.toLowerCase()}`;
      b.setAttribute("aria-label", e.name);
      b.addEventListener("click", () => { setEngine(e); save(); closeMenu(); input.focus(); });
      menu.appendChild(b);
    });

    engineBtn.addEventListener("click", () => { dismissTip(); menu.hidden ? openMenu() : closeMenu(); });

    /* arrows walk the menu (wrapping), Escape backs out to the glyph */
    menu.addEventListener("keydown", (ev) => {
      const opts = [...menu.children];
      const i = opts.indexOf(document.activeElement);
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        opts[(i + (ev.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length].focus();
      } else if (ev.key === "Escape") {
        ev.stopPropagation(); // don't let board.js also see it
        closeMenu();
        engineBtn.focus();
      }
    });

    /* focus leaving the pill closes its menu */
    el.addEventListener("focusout", (ev) => {
      if (!el.contains(ev.relatedTarget)) closeMenu();
    });

    /* the whole pill is a drag handle — except the input (focus/caret/selection stay
       native) and the engine menu, which is an overlay, not pill body */
    const drag = window.pjDraggable(el, {
      exclude: ".searchbar__input,.searchbar__menu",
      preventDown: true,      // dragging must not blur the input or start a text selection
      onDragStart: closeMenu, // don't drag an open menu around
      pos: typeof rec.cx === "number" ? { cx: rec.cx, cy: rec.cy } : null,
      onSave: (p) => { rec.cx = p ? p.cx : null; rec.cy = p ? p.cy : null; save(); },
    });
    pill.drag = drag; // hold the handle so removePill can tear its listeners down

    /* ✕ removes just this pill */
    delBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // a click, never a drag
    delBtn.addEventListener("click", () => removePill(pill));

    /* Enter → search in the same tab */
    el.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      let url = engine.url + encodeURIComponent(q);
      if (engine.extraParams) {
        for (const [k, v] of Object.entries(engine.extraParams)) url += `&${k}=${encodeURIComponent(v)}`;
      }
      window.location.href = url;
    });

    /* Escape lets go of the pill and hands the keyboard back to the board */
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { ev.stopPropagation(); input.blur(); }
    });

    /* pointer events stop at the pill — clicks here must never stamp the board.
       a press on this pill also folds any other pill's open menu. */
    el.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); closeMenus(pill); });
    el.addEventListener("click", (ev) => ev.stopPropagation());
    el.addEventListener("focusin", () => { mru = pill; });

    setEngine(engine);
    tpl.before(el); // pills live where the template sits, in creation order
    drag.place();
    pills.push(pill);
    return pill;
  };

  const removePill = (pill) => {
    if (tipEl && pill.el.contains(tipEl)) dismissTip(); // exiting the tip's pill counts as step one done
    pill.closeMenu();
    if (pill.drag) pill.drag.destroy(); // remove its window 'resize' listener + handlers (no leak)
    pill.el.remove();
    pills = pills.filter((p) => p !== pill);
    if (mru === pill) mru = pills[pills.length - 1] || null;
    save();
    if (dockBtn) dockBtn.focus(); // hand focus to the way back
  };

  /* the dock search tool (and S) adds a pill — staggered below the last one */
  const addPill = () => {
    if (pills.length >= MAX_PILLS) return mru || pills[0]; // board's full — reuse the freshest pill
    const rec = { engine: "Google", cx: null, cy: null };
    const last = pills[pills.length - 1];
    if (last) {
      const r = last.el.getBoundingClientRect();
      const note = last.el.querySelector(".searchbar__note");
      // measure what the pill actually occupies — the disclosure can wrap to two lines on phones
      const bottom = note && !note.hidden ? Math.max(r.bottom, note.getBoundingClientRect().bottom) : r.bottom;
      rec.cx = Math.min((r.left + r.width / 2 + 40) / window.innerWidth, 0.94);
      rec.cy = Math.min((bottom + 16 + r.height / 2) / window.innerHeight, 0.92); // 16px below whatever it shows
    }
    const pill = makePill(rec);
    mru = pill;
    save();
    return pill;
  };
  if (dockBtn) dockBtn.addEventListener("click", () => addPill().focus());

  /* any press outside every pill closes all engine menus */
  document.addEventListener("pointerdown", () => closeMenus()); // pills stop their own pointerdowns

  /* "✕ clear" resets like it resets the logo: back to the default single google pill */
  const resetBtn = document.getElementById("board-reset");
  if (resetBtn) resetBtn.addEventListener("click", () => {
    [...pills].forEach((p) => { if (p.drag) p.drag.destroy(); p.el.remove(); });
    pills = [];
    mru = null;
    makePill({ engine: "Google", cx: null, cy: null });
    save();
  });

  /* ---- keyboard: "/" focuses from anywhere, S adds a pill like the dock tool ---- */
  document.addEventListener("keydown", (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.closest("input,textarea,[contenteditable]")) return; // same guard as board.js
    if (ev.key === "/") {
      ev.preventDefault(); // don't type the "/" into the field
      (mru || pills[0] || addPill()).focus(); // "/" means "I want to search"
    } else if (ev.key.toLowerCase() === "s") {
      addPill().focus();
    }
  });

  load().forEach(makePill);
  mru = pills[0] || null; // "/" starts on the first pill until one is touched
  save(); // write the (possibly migrated) list back
  if (tipSeen()) showTip2(); // step one already done in a past visit → pick the tour up at the dock
})();
