/* ============================================================
   POPPYJAM ✦ shared animated starfield
   ─────────────────────────────────────────────────────────
   One twinkly canvas field: lighter density, ~30fps cap, pauses
   when the tab is hidden or a drawer is open (via window.__cosmos).
   Static field (no loop) under prefers-reduced-motion.
   Used by the home page, the agents page and coming-soon — call
   initStarfield("stars") once the DOM has the <canvas id="stars">.
   ============================================================ */
window.initStarfield = function (canvasId) {
  const canvas = document.getElementById(canvasId || "stars");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let stars = [];
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const count = Math.min(150, Math.floor((canvas.width * canvas.height) / 14000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.3,
      tw: Math.random() * Math.PI * 2,
      sp: Math.random() * 0.02 + 0.005,
      hue: Math.random() > 0.7 ? "255,142,217" : "255,255,255",
    }));
  };
  const paint = (alphaOf) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${s.hue},${alphaOf(s)})`;
      ctx.fill();
    }
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  resize();
  window.addEventListener("resize", resize);

  if (reduce) {
    paint(() => 0.7); // static field, no loop
    return;
  }

  let last = 0, paused = false, hiddenPause = false, drawerPause = false;
  const loop = (now) => {
    if (paused) return;
    requestAnimationFrame(loop);
    if (now - last < 33) return; // ~30fps is plenty for a twinkle
    last = now;
    for (const s of stars) s.tw += s.sp;
    paint((s) => 0.4 + Math.abs(Math.sin(s.tw)) * 0.6);
  };
  const apply = () => {
    const want = hiddenPause || drawerPause;
    if (want) paused = true;
    else if (paused) { paused = false; requestAnimationFrame(loop); }
  };
  requestAnimationFrame(loop);
  document.addEventListener("visibilitychange", () => {
    hiddenPause = document.hidden;
    apply();
  });
  // let a drawer freeze the field while it's open (nothing to see behind the scrim)
  window.__cosmos = {
    pause: () => { drawerPause = true; apply(); },
    resume: () => { drawerPause = false; apply(); },
  };
};
