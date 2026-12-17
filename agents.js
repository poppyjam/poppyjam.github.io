/* ============================================================
   POPPYJAM ✦ the agents page
   featured crew big up top, the rest grouped into bays below.
   (cosmic bg + ticker come from app.js, which this loads after)
   ============================================================ */
(function () {
  const roster = window.AGENTS || [];
  const tile = window.agentTileHTML;

  /* ---- featured (big) ---- */
  const feat = document.getElementById("featured-grid");
  if (feat) {
    const featured = roster.filter((a) => a.featured);
    feat.innerHTML = (featured.length ? featured : roster).map(tile).join("");
  }

  /* ---- the rest, grouped by category bay ---- */
  const catWrap = document.getElementById("categories");
  if (catWrap) {
    const rest = roster.filter((a) => !a.featured);
    if (!rest.length) {
      catWrap.innerHTML =
        `<p class="cat-soon">more crew still in the lab ☄<br>` +
        `new agents land here, sorted into bays, as i build them</p>`;
    } else {
      const order = [];
      const byCat = {};
      for (const a of rest) {
        const c = a.category || "more";
        if (!byCat[c]) { byCat[c] = []; order.push(c); }
        byCat[c].push(a);
      }
      catWrap.innerHTML = order
        .map(
          (c) => `
        <div class="cat">
          <h2 class="cat__title">${c}</h2>
          <div class="agents-grid">${byCat[c].map(tile).join("")}</div>
        </div>`
        )
        .join("");
    }
  }

  if (window.playAgentsOnVisible) window.playAgentsOnVisible(document);
})();
