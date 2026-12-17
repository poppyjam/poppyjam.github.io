/* ============================================================
   POPPYJAM ✦ agent detail drawer
   click any agent tile → a side drawer slides in with:
     · the agent's window playing its WORKING animation
     · name + role
     · a peek at its default terminal colors
     · how many animations it has (+ its moods)
     · a short blurb and its default skills
   shared by index.html and agents.html (loaded after agents-data.js).
   ============================================================ */
(function () {
  if (!window.AGENTS) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the agents' public repo. null = "coming soon"; paste the URL here when it exists.
  const AGENTS_REPO = null;

  /* ---- inject the shell once ---- */
  const backdrop = document.createElement("div");
  backdrop.className = "drawer-backdrop";

  const aside = document.createElement("aside");
  aside.className = "drawer";
  aside.setAttribute("role", "dialog");
  aside.setAttribute("aria-modal", "true");
  aside.setAttribute("aria-label", "agent details");
  aside.setAttribute("aria-hidden", "true");
  aside.innerHTML =
    '<button class="drawer__close" aria-label="close details">✕</button>' +
    '<div class="drawer__scroll"></div>';

  document.body.appendChild(backdrop);
  document.body.appendChild(aside);
  const body = aside.querySelector(".drawer__scroll");
  const closeBtn = aside.querySelector(".drawer__close");
  aside.inert = true; // while closed, keep its ✕/links out of the tab order + off screen readers

  // focus trap: when open, keep Tab (and Shift+Tab) cycling inside the dialog instead of
  // walking out into the scrimmed page behind it
  aside.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || !aside.classList.contains("show")) return;
    const f = aside.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---- fill the drawer for one agent ---- */
  function render(a) {
    const t = a.terminal || {};
    const swatches = (t.swatches || [])
      .map((c) => `<span style="background:${c}" title="${c}"></span>`)
      .join("");
    const moods = (a.moods || [])
      .map((m) => `<span class="mood">${m}</span>`)
      .join("");
    const skills = (a.skills || [])
      .map((s) => `<span class="tag">${s}</span>`)
      .join("");
    const animCount = a.anims || (a.moods ? a.moods.length : 0);

    const flag = '<span class="drawer__flag">free</span>';
    const mainCta = AGENTS_REPO
      ? `<a class="drawer__get-main drawer__get-main--free" href="${AGENTS_REPO}" target="_blank" rel="noopener">get ${a.name} on github →</a>`
      : `<span class="drawer__get-main drawer__get-main--locked">free on github, soon ✦</span>`;

    body.innerHTML = `
      <div class="drawer__window">
        <video class="drawer__vid" src="${a.working || a.clip}" poster="${a.workingPoster || a.poster}"
               loop muted playsinline></video>
      </div>
      <h2 class="drawer__name">${a.name}</h2>
      <p class="drawer__role">${a.role || ""}${flag}</p>

      <div class="term" style="--t-bg:${t.bg || "#10121a"};--t-fg:${t.fg || "#e8e8f5"};--t-acc:${t.accent || a.accent}">
        <div class="term__bar"><i></i><i></i><i></i></div>
        <div class="term__body">
          <div class="term__line"><span class="term__prompt">${t.prompt || a.name.toLowerCase() + " ~ %"}</span> <span class="term__cmd">${t.cmd || ""}</span><span class="term__cursor">▋</span></div>
          <div class="term__swatches">${swatches}</div>
        </div>
      </div>

      <div class="drawer__stat"><span class="drawer__statnum">${animCount}</span> animations</div>
      <div class="drawer__moods">${moods}</div>

      <p class="drawer__blurb">${a.blurb || ""}</p>

      ${skills ? `<div class="drawer__skills-label">default skills</div><div class="drawer__skills">${skills}</div>` : ""}

      <div class="drawer__skills-label">what's included</div>
      <ul class="drawer__incl">
        <li><b>the animated pet</b> — ${animCount} animations · ${(a.moods || []).length} moods, living in its own tiny window</li>
        <li><b>its own Claude agent</b> — persona + the default skills above, ready to hook in</li>
        <li><b>the terminal theme</b> — the exact colors from the peek up there</li>
        <li><b>the pack zip</b> — the whole thing: persona, clips, manifest. yours to remix ✦</li>
      </ul>

      <div class="drawer__get">
        ${mainCta}
      </div>
    `;
    aside.style.setProperty("--accent", a.accent || "#8b8fef");
  }

  /* ---- open / close ---- */
  let lastFocus = null;
  let scrollY = 0;
  function open(a) {
    const already = aside.classList.contains("show");
    render(a);
    if (!already) lastFocus = document.activeElement; // re-opening for another agent: keep the original
    aside.inert = false;
    backdrop.classList.add("show");
    aside.classList.add("show");
    aside.setAttribute("aria-hidden", "false");
    if (!already) {
      // iOS Safari ignores body{overflow:hidden}; pin the body at its current scroll instead
      scrollY = window.scrollY;
      document.body.style.top = `-${scrollY}px`;
      document.body.classList.add("drawer-open");
    }
    if (window.setFacesDrawerOpen) window.setFacesDrawerOpen(true); // pause the grid faces
    if (window.__cosmos) window.__cosmos.pause(); // freeze the starfield behind the scrim
    if (window.pauseDemo) window.pauseDemo(); // freeze the top-of-page demo too
    const v = body.querySelector(".drawer__vid");
    if (v && !reduce) v.play().catch(() => {});
    closeBtn.focus();
  }
  function close() {
    backdrop.classList.remove("show");
    aside.classList.remove("show");
    aside.setAttribute("aria-hidden", "true");
    aside.inert = true;
    document.body.classList.remove("drawer-open");
    document.body.style.top = "";
    window.scrollTo(0, scrollY); // restore the pinned scroll position
    const v = body.querySelector(".drawer__vid");
    if (v) v.pause();
    if (window.setFacesDrawerOpen) window.setFacesDrawerOpen(false); // resume visible faces
    if (window.__cosmos) window.__cosmos.resume();
    if (window.resumeDemo) window.resumeDemo();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  const byName = (n) => window.AGENTS.find((a) => a.name === n);

  /* ---- wire it up (event delegation, so it works for tiles rendered later) ---- */
  document.addEventListener("click", (e) => {
    const tile = e.target.closest && e.target.closest("[data-agent]");
    if (tile) {
      const a = byName(tile.getAttribute("data-agent"));
      if (a) open(a);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && aside.classList.contains("show")) return close();
    const tile = e.target.closest && e.target.closest("[data-agent]");
    if (tile && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      const a = byName(tile.getAttribute("data-agent"));
      if (a) open(a);
    }
  });
  backdrop.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
})();
