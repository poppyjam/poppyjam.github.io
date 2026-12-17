/* ============================================================
   POPPYJAM ✦ share.js — "✦ share" turns your board into a PNG
   ─────────────────────────────────────────────────────────
   Snapshots the CURRENT board — cosmic bg + glows + the live
   starfield canvas, then the logo, stamps, agents, links,
   notes and search pills at their real dragged spots — onto
   an offscreen canvas (2x for crispness) and downloads it.
   No html2canvas: everything is hand-painted from each
   element's getBoundingClientRect + computed styles, and
   videos contribute their current frame (same-origin, so the
   canvas never taints). A small poppyjam.com watermark rides
   the corner so shared boards point back home.
   Page chrome (ticker / tabs / dock / corner pills) stays out
   of the shot on purpose — the board is the picture.
   ============================================================ */

(() => {
  const btn = document.getElementById("board-share");
  const board = document.getElementById("board");
  if (!btn || !board) return;

  const SCALE = 2; // export at 2x — big enough to look sharp in a feed
  const WORDMARK = "poppyjam.com";

  /* rounded-rect path (r clamped so tiny boxes don't glitch) */
  const rr = (ctx, x, y, w, h, r) => {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* draw a video/img into a box like object-fit:cover */
  const cover = (ctx, media, x, y, w, h) => {
    const mw = media.videoWidth || media.naturalWidth, mh = media.videoHeight || media.naturalHeight;
    if (!mw || !mh) return false;
    const s = Math.max(w / mw, h / mh);
    const sw = w / s, sh = h / s;
    ctx.drawImage(media, (mw - sw) / 2, (mh - sh) / 2, sw, sh, x, y, w, h);
    return true;
  };

  /* one line of text from a live element: its own font, color and spot */
  const fontOf = (cs) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const drawTextEl = (ctx, el, { wrap = false } = {}) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const text = el.textContent;
    if (!text.trim() || r.width < 2) return;
    ctx.font = fontOf(cs);
    ctx.fillStyle = cs.color;
    ctx.textBaseline = "top";
    const fs = parseFloat(cs.fontSize);
    const lh = parseFloat(cs.lineHeight) || fs * 1.4;
    const pad = (lh - fs) / 2; // sit the glyphs inside the line box like the browser does
    if (!wrap) { ctx.fillText(text, r.left, r.top + pad, r.width); return; }
    /* word-wrap into the element's box (notes are pre-wrap, so \n counts too) */
    let y = r.top + pad;
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const probe = line ? line + " " + word : word;
        if (line && ctx.measureText(probe).width > r.width) {
          ctx.fillText(line, r.left, y); y += lh; line = word;
        } else line = probe;
        if (y > r.bottom) return; // the element clips — so do we
      }
      ctx.fillText(line, r.left, y); y += lh;
      if (y > r.bottom) return;
    }
  };

  /* ---- background: body gradient + the two glows + the live starfield ---- */
  const paintBackground = (ctx, W, H) => {
    // body: radial-gradient(120% 120% at 50% -10%, #2a1f6b, #12123f 40%, #0a0a24) — keep in sync with style.css
    const g = ctx.createRadialGradient(W / 2, -0.1 * H, 0, W / 2, -0.1 * H, Math.max(W, H) * 1.2);
    g.addColorStop(0, "#2a1f6b"); g.addColorStop(0.4, "#12123f"); g.addColorStop(1, "#0a0a24");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // glows: real element rects, colors from style.css (.glow-pink / .glow-blue)
    [["glow-pink", "255,110,199"], ["glow-blue", "91,140,255"]].forEach(([cls, rgb]) => {
      const el = document.querySelector("." + cls);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width * 0.707; // farthest-corner of the square box
      const gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gl.addColorStop(0, `rgba(${rgb},.40)`); gl.addColorStop(0.7, `rgba(${rgb},0)`); gl.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, W, H);
    });
    const stars = document.getElementById("stars");
    if (stars && stars.width) ctx.drawImage(stars, 0, 0, W, H); // current twinkle, pixel-for-pixel
  };

  /* ---- per-item painters (colors mirror style.css) ---- */
  const paintLogo = (ctx, el) => {
    const img = el.querySelector("img");
    if (!img || !img.naturalWidth) return;
    const r = img.getBoundingClientRect(); // includes the bob's translateY
    ctx.save();
    try { ctx.filter = getComputedStyle(img).filter; } catch (_) {} // the pink/blue drop-shadow glow (Chrome/FF)
    ctx.drawImage(img, r.left, r.top, r.width, r.height);
    ctx.restore();
  };

  const paintVideoTile = (ctx, el, radius) => {
    const r = el.getBoundingClientRect();
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#101030";
    rr(ctx, r.left, r.top, r.width, r.height, radius);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, r.left, r.top, r.width, r.height, radius);
    ctx.clip();
    const v = el.querySelector("video");
    if (v) cover(ctx, v, r.left, r.top, r.width, r.height);
    ctx.restore();
    // agents carry their hunger bar
    const bar = el.querySelector(".agent__hunger");
    if (bar) {
      const br = bar.getBoundingClientRect();
      ctx.fillStyle = "rgba(0,0,0,.55)";
      rr(ctx, br.left, br.top, br.width, br.height, Math.min(br.width, br.height) / 2); ctx.fill();
      const span = bar.querySelector("span");
      if (span) {
        const sr = span.getBoundingClientRect();
        ctx.fillStyle = getComputedStyle(span).backgroundColor;
        rr(ctx, sr.left, sr.top, sr.width, sr.height, Math.min(sr.width, sr.height) / 2); ctx.fill();
      }
    }
  };

  const paintBox = (ctx, r, radius, bg, borderColor, borderW) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = bg;
    rr(ctx, r.left, r.top, r.width, r.height, radius);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderW;
    rr(ctx, r.left + borderW / 2, r.top + borderW / 2, r.width - borderW, r.height - borderW, radius - borderW / 2);
    ctx.stroke();
  };

  const paintLink = (ctx, el) => {
    paintBox(ctx, el.getBoundingClientRect(), 16, "rgba(22,22,58,.92)", "rgba(255,255,255,.12)", 2);
    drawTextEl(ctx, el.querySelector(".board-link__title"), { wrap: true });
    drawTextEl(ctx, el.querySelector(".board-link__url"));
    drawTextEl(ctx, el.querySelector(".board-link__go"));
  };

  const paintNote = (ctx, el) => {
    // NOTE: every other paintBox call hardcodes its fill to mirror a single style.css
    // rule — but a note's bg is one of six rules (base + 5 tint-* classes), so instead
    // of duplicating all six rgba()s here we read the live computed style. CSS stays
    // the single source of truth; if a tint's color changes there, this just follows.
    const bg = getComputedStyle(el).backgroundColor;
    paintBox(ctx, el.getBoundingClientRect(), 14, bg, "rgba(255,255,255,.1)", 1);
    // scope cut: drawTextEl paints one flat font/color/size per block, so mixed
    // inline bold/color/size runs (board.js's rich-text sanitizer allows them in both
    // notes and todo rows) flatten to plain text here — good enough for a share PNG.
    drawTextEl(ctx, el.querySelector(".board-note__text"), { wrap: true });
  };

  const paintTodo = (ctx, el) => {
    // same glass box as a note (.board-todo in style.css: radius 14, same bg/border)
    paintBox(ctx, el.getBoundingClientRect(), 14, "rgba(14,12,28,.94)", "rgba(255,255,255,.1)", 1);
    el.querySelectorAll(".todo__row").forEach((row) => {
      const done = row.classList.contains("is-done");
      const check = row.querySelector(".todo__check");
      const text = row.querySelector(".todo__text");
      if (check) {
        const cr = check.getBoundingClientRect();
        const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2, rad = cr.width / 2;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        if (done) {
          ctx.fillStyle = "#ff6ec7"; ctx.fill(); // var(--pink), solid — matches .is-done .todo__check
          ctx.save(); // hand-drawn ✓ — canvas has no ::after, so no free checkmark glyph
          ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(cx - rad * 0.45, cy);
          ctx.lineTo(cx - rad * 0.05, cy + rad * 0.4);
          ctx.lineTo(cx + rad * 0.5, cy - rad * 0.35);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = "rgba(10,10,30,.6)"; ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1; ctx.stroke(); // thin ring
        }
      }
      if (!text) return;
      drawTextEl(ctx, text, { wrap: true }); // color already comes from cs.color (CSS dims done rows to 45% white)
      if (done) {
        // manual strike-through: canvas text has no text-decoration, so fake the line by hand
        const cs = getComputedStyle(text);
        ctx.font = fontOf(cs);
        const r = text.getBoundingClientRect();
        const tw = Math.min(r.width, ctx.measureText(text.textContent).width);
        ctx.fillStyle = cs.color;
        ctx.fillRect(r.left, r.top + r.height / 2 - 0.75, tw, 1.5);
      }
    });
  };

  const paintImg = (ctx, el) => {
    // mirrors paintVideoTile's fill+clip+cover recipe, just with an <img> and .board-img's own radius
    const r = el.getBoundingClientRect();
    const radius = 12; // .board-img { border-radius:12px }
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = "rgba(20,20,60,.55)"; // .board-img background — same glass family as .tile
    rr(ctx, r.left, r.top, r.width, r.height, radius);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, r.left, r.top, r.width, r.height, radius);
    ctx.clip();
    const img = el.querySelector("img");
    if (img) cover(ctx, img, r.left, r.top, r.width, r.height); // cover() duck-types on naturalWidth — works unchanged for <img>
    ctx.restore();
  };

  const paintPill = (ctx, el) => {
    const r = el.getBoundingClientRect();
    paintBox(ctx, r, r.height / 2, "rgba(14,14,42,.88)", "rgba(255,255,255,.18)", 1);
    const eng = el.querySelector(".searchbar__engine");
    if (eng) {
      const er = eng.getBoundingClientRect();
      ctx.fillStyle = "rgba(127,232,224,.14)";
      rr(ctx, er.left, er.top, er.width, er.height, er.height / 2); ctx.fill();
      const cs = getComputedStyle(eng);
      ctx.font = fontOf(cs);
      ctx.fillStyle = cs.color;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(eng.textContent, er.left + er.width / 2, er.top + er.height / 2 + 1);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    }
    const input = el.querySelector(".searchbar__input");
    if (input) {
      const ir = input.getBoundingClientRect();
      const cs = getComputedStyle(input);
      ctx.font = fontOf(cs);
      ctx.fillStyle = input.value ? cs.color : "rgba(255,255,255,.55)";
      ctx.textBaseline = "middle";
      ctx.fillText(input.value || input.placeholder, ir.left, ir.top + ir.height / 2 + 1, ir.width);
      ctx.textBaseline = "alphabetic";
    }
    const note = el.querySelector(".searchbar__note");
    if (note && !note.hidden) { // the amazon disclosure ships with the picture too — proper is proper
      const cs = getComputedStyle(note);
      const nr = note.getBoundingClientRect();
      ctx.font = fontOf(cs);
      ctx.fillStyle = cs.color;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(note.textContent, nr.left + nr.width / 2, nr.top);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    }
  };

  /* ---- the corner watermark: tiny logo + poppyjam.com on a quiet dark pill ---- */
  const tinyLogo = new Image();
  tinyLogo.src = "/assets/tiny-logo.png";
  const paintWatermark = (ctx, W, H) => {
    ctx.font = "13px Silkscreen, monospace";
    const tw = ctx.measureText(WORDMARK).width;
    const lw = tinyLogo.naturalWidth ? 22 * (tinyLogo.naturalWidth / tinyLogo.naturalHeight) : 0;
    const pad = 10, gap = lw ? 8 : 0;
    const w = pad * 2 + lw + gap + tw, h = 34;
    const x = W - w - 14, y = H - h - 14;
    ctx.fillStyle = "rgba(10,10,36,.6)";
    rr(ctx, x, y, w, h, h / 2); ctx.fill();
    if (lw) ctx.drawImage(tinyLogo, x + pad, y + (h - 22) / 2, lw, 22);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.textBaseline = "middle";
    ctx.fillText(WORDMARK, x + pad + lw + gap, y + h / 2 + 1);
    ctx.textBaseline = "alphabetic";
  };

  /* ---- assemble + download ---- */
  const dispatch = (ctx, el) => {
    const c = el.classList;
    if (c.contains("board__logo")) paintLogo(ctx, el);
    else if (c.contains("stamp") || c.contains("agent")) paintVideoTile(ctx, el, 22);
    else if (c.contains("board-link")) paintLink(ctx, el);
    else if (c.contains("board-note")) paintNote(ctx, el);
    else if (c.contains("board-todo")) paintTodo(ctx, el);
    else if (c.contains("board-img")) paintImg(ctx, el);
    else if (c.contains("searchbar")) paintPill(ctx, el);
  };
  const zOf = (el) => {
    const z = parseInt(getComputedStyle(el).zIndex, 10);
    return Number.isNaN(z) ? 0 : z;
  };

  /* the pen layer lives in an SVG (not a .board-item), so paint it straight
     from its saved points — same midpoint-smoothing + white-core/holo-glow as board.js */
  function paintInk(ctx) {
    let strokes = [];
    try { strokes = JSON.parse(localStorage.getItem("pj_strokes_v1") || "[]"); } catch (_) {}
    if (!Array.isArray(strokes) || !strokes.length) return;
    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "#fff";
    strokes.forEach((rec) => {
      const pts = rec && rec.pts;
      if (!pts || !pts.length) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      if (pts.length < 3) {
        pts[1] ? ctx.lineTo(pts[1][0], pts[1][1]) : ctx.lineTo(pts[0][0] + 0.01, pts[0][1]);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0], last[1]);
      }
      ctx.shadowColor = "#ff6ec7"; ctx.shadowBlur = 8; ctx.stroke();  // pink halo
      ctx.shadowColor = "#5b8cff"; ctx.shadowBlur = 14; ctx.stroke(); // blue halo
      ctx.shadowBlur = 0; ctx.stroke();                                // crisp white core
    });
    ctx.restore();
  }

  async function shareBoard() {
    await document.fonts.ready; // canvas text uses the page fonts
    const W = window.innerWidth, H = window.innerHeight;
    const canvas = document.createElement("canvas");
    canvas.width = W * SCALE; canvas.height = H * SCALE;
    const ctx = canvas.getContext("2d");
    ctx.scale(SCALE, SCALE);

    paintBackground(ctx, W, H);
    /* board children (logo + items) respect their z shuffle; pills sit on top like on screen */
    [...board.querySelectorAll(".board-item, .board__logo")]
      .map((el, i) => ({ el, z: zOf(el), i }))
      .sort((a, b) => a.z - b.z || a.i - b.i)
      .forEach(({ el }) => dispatch(ctx, el));
    paintInk(ctx); // pen strokes float above the tiles, matching the on-screen z:60
    document.querySelectorAll(".searchbar").forEach((el) => dispatch(ctx, el));
    paintWatermark(ctx, W, H);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("toBlob failed"));
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "my-poppyjam-board.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        resolve();
      }, "image/png");
    });
  }

  const label = btn.textContent;
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      await shareBoard();
      btn.textContent = "✦ saved!";
    } catch (err) {
      console.warn("[share]", err);
      btn.textContent = "✦ hmm, retry?";
    }
    setTimeout(() => { btn.textContent = label; btn.disabled = false; }, 1600);
  });
})();
