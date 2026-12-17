/* POPPYJAM ✦ agents-data.js: turns cast.js into window.AGENTS, plus the tile + playback code. */
window.AGENTS = window.PJ_CAST.CHARACTERS
  .map((c) => ({
    id: c.slug,
    aka: c.aka || null, // old slug from rebrands (white-kitty → kitty) — capture.html matches it
    name: c.name,
    role: c.page.role,
    accent: c.accent,
    featured: !!c.featured,
    category: c.page.category,
    clip: c.page.clip,
    poster: c.page.poster,
    idles: c.page.idles || [c.page.clip], // idle wardrobe — old single-clip characters still work
    eat: c.page.eat || null, // nom one-shot (feeding); null = no eat clip yet
    working: c.page.working,
    workingPoster: c.page.workingPoster,
    terminal: c.page.terminal,
    anims: c.page.anims,
    moods: c.page.moods,
    blurb: c.blurb,
    skills: c.page.skills,
  }));

/* ---- buddy playback: idle rotation + the eat one-shot ----
   Shared by the board tiles (board.js) and the agent-page hero (agent.js).
   One <video>, dumb and robust: rotation is driven purely by `ended` — an
   agent with several idles plays each clip through (loop off), then hops to
   a random DIFFERENT idle. Single-idle agents keep native looping. eat()
   plays the nom clip once; its `ended` hands her straight back to the idles,
   so rotation can never fight the snack. Guard: `ended` arrives as a queued
   task, so a feed can land between playback finishing and the event firing —
   the handler re-checks vid.ended (swapping src resets it to false), and a
   stale hop just no-ops. The poster never moves, so any swap flash is still
   her face. */
window.pjBuddyPlayer = function (vid, a) {
  const idles = (Array.isArray(a.idles) && a.idles.length ? a.idles : [a.clip]).filter(Boolean);
  const rotate = idles.length > 1;

  const setSrc = (src, loop) => {
    vid.loop = loop;
    if (vid.getAttribute("src") !== src) vid.src = src;
    else { try { vid.currentTime = 0; } catch (_) {} } // re-feed mid-nom → restart the clip
    vid.play().catch(() => {});
  };
  const nextIdle = () => {
    const cur = vid.getAttribute("src");
    const pool = idles.filter((s) => s !== cur);
    const from = pool.length ? pool : idles;
    return from[Math.floor(Math.random() * from.length)];
  };
  // `ended` only fires when loop=false: a rotation hop, or the eat clip finishing.
  // vid.ended re-check drops the stale one queued behind a same-tick feed().
  vid.addEventListener("ended", () => { if (vid.ended) setSrc(nextIdle(), !rotate); });
  // a missing/broken clip must not strand her frozen — fall back to THE clip, looped
  vid.addEventListener("error", () => {
    if (vid.getAttribute("src") !== a.clip) setSrc(a.clip, true);
  });

  vid.loop = !rotate; // arm rotation (`ended` must fire) or keep native looping
  return {
    eat() {
      if (!a.eat) return false;
      setSrc(a.eat, false); // one-shot; `ended` settles her back into the idles
      return true;
    },
  };
};

/* ---- feed drop zone: drag a snack over a buddy ----
   Mirrors the buddy extension's own pattern (content.js): cancel
   dragenter/dragover so the drop is allowed, stopPropagation so NOTHING
   else on the page may claim it, dropEffect "copy", a .feeding class while
   the snack hovers (depth-counted — child enters/leaves can't flicker it),
   then onFeed(e) on drop. */
window.pjFeedDropZone = function (el, onFeed) {
  let depth = 0;
  const off = () => { depth = 0; el.classList.remove("feeding"); };
  el.addEventListener("dragenter", (e) => {
    e.preventDefault(); e.stopPropagation();
    depth++; el.classList.add("feeding");
  });
  el.addEventListener("dragover", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  el.addEventListener("dragleave", (e) => {
    e.stopPropagation();
    if (--depth <= 0) off();
  });
  el.addEventListener("drop", (e) => {
    e.preventDefault(); e.stopPropagation(); // hers alone — the page must not also act on it
    off();
    onFeed(e);
  });
};

/* build one living-face tile (clickable → opens the detail drawer) */
window.agentTileHTML = function (a) {
  return `
    <div class="agent" style="--accent:${a.accent}" data-agent="${a.name}"
         role="button" tabindex="0" aria-label="${a.name} — open details">
      <video class="agent__vid" src="${a.clip}" poster="${a.poster}"
             loop muted playsinline preload="none"></video>
      <div class="agent__cap">
        <span class="agent__name">${a.name}</span>
        <span class="agent__role">${a.role}</span>
      </div>
    </div>`;
};

/* ---- face playback manager ----
   plays each face only while it's on screen, and pauses EVERY face when the tab
   is hidden or a detail drawer is open — so we never decode video we can't see.
   reduced-motion leaves the posters still. */
window.__faces = window.__faces || { items: [], drawerOpen: false, hidden: false, io: null };

/* Drop entries whose <video> has left the DOM (e.g. after the grid is re-rendered on a
   filter change) so the items array can't grow without bound and we never call play/pause
   on a detached node. */
function facesPrune() {
  const f = window.__faces;
  if (f.io) for (const it of f.items) { if (!it.el.isConnected) f.io.unobserve(it.el); }
  f.items = f.items.filter((it) => it.el.isConnected);
}
function facesApply() {
  const f = window.__faces;
  facesPrune();
  const suspend = f.drawerOpen || f.hidden;
  for (const it of f.items) {
    if (!suspend && it.visible) it.el.play().catch(() => {});
    else it.el.pause();
  }
}
window.setFacesDrawerOpen = function (b) {
  window.__faces.drawerOpen = !!b;
  facesApply();
};
/* Register every .agent__vid under `root` with ONE shared IntersectionObserver so each face
   plays only while it's on screen. Idempotent + self-cleaning: safe to call again after a
   re-render — stale entries are pruned and already-tracked videos are skipped, so no
   duplicate entries and no leaked observers pile up. */
window.playAgentsOnVisible = function (root) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  const f = window.__faces;
  facesPrune();
  const tracked = new Set(f.items.map((it) => it.el));
  const vids = [...root.querySelectorAll(".agent__vid")].filter((v) => !tracked.has(v));
  if (!vids.length) return;
  if ("IntersectionObserver" in window) {
    if (!f.io) {
      f.io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const it = f.items.find((x) => x.el === e.target);
            if (it) it.visible = e.isIntersecting;
          }
          facesApply();
        },
        { threshold: 0.25 }
      );
    }
    vids.forEach((v) => { f.items.push({ el: v, visible: false }); f.io.observe(v); });
  } else {
    vids.forEach((v) => f.items.push({ el: v, visible: true }));
    facesApply();
  }
};
if (!window.__facesVisWired) {
  window.__facesVisWired = true;
  document.addEventListener("visibilitychange", () => {
    window.__faces.hidden = document.hidden;
    facesApply();
  });
}
