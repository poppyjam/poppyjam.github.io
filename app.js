/* ============================================================
   POPPYJAM ✦ app.js
   ─────────────────────────────────────────────────────────
   👉 TO ADD A NEW THING: copy a block in the PROJECTS array
      below and fill it in. That's the whole job.
   ============================================================ */

const PROJECTS = [
  {
    name: "Super Clippy",
    emoji: "📎",
    desc: "A clipboard manager for Mac that actually slaps. Themes, history, the works.",
    tags: ["mac app", "electron", "shipped"],
    art: "linear-gradient(135deg,#5b8cff,#b794f6)",
    link: "https://getsuperclippy.com",
    status: "live",
  },
  {
    name: "abunchof.tools",
    emoji: "🧰",
    desc: "23 tiny web tools that all run in your browser. No login, no nonsense.",
    tags: ["web tools", "23 of them", "free"],
    art: "linear-gradient(135deg,#ff6ec7,#ff7a8a)",
    link: "https://abunchof.tools",
    status: "live",
  },
];

/* ---- render project cards ---- */
const grid = document.getElementById("grid");
if (grid) grid.innerHTML = PROJECTS.map((p, i) => {
  const isUrl = p.art.startsWith("url");
  const artStyle = isUrl ? `background-image:${p.art}` : `background:${p.art}`;
  const statusTxt = p.status === "live" ? "● LIVE" : "⚗ IN THE LAB";
  const statusCls = p.status === "live" ? "status-live" : "status-lab";
  const go = p.link === "#" ? "coming soon →" : "open it →";
  const tagEl = (p.tags || []).map((t) => `<span class="tag">${t}</span>`).join("");
  return `
    <a class="card" href="${p.link}" ${p.link !== "#" ? 'target="_blank" rel="noopener"' : ""}>
      <div class="card__art" style="${artStyle}">
        <span class="card__emoji">${p.emoji}</span>
        <span class="card__status ${statusCls}">${statusTxt}</span>
      </div>
      <div class="card__body">
        <div class="card__name">${p.name}</div>
        <div class="card__desc">${p.desc}</div>
        <div class="card__tags">${tagEl}</div>
        <div class="card__go">${go}</div>
      </div>
    </a>`;
}).join("");

/* ---- ticker content ---- */
const tickerBits = [
  "<b>✦ WELCOME TO POPPYJAM ✦</b>",
  "a corner of the internet that's all mine",
  "this whole page is a board — <b>drag anything</b>, it sticks",
  "<b>R</b> stamps a vaporwave rectangle",
  "<b>A</b> draws an agent in · <b>S</b> adds a search pill",
  "<b>N</b> notes · <b>L</b> links · <b>P</b> holo pen",
  "<b>★</b> made by hand (with AI)",
  "new stuff drops whenever i make it",
  "<b>🛰</b> the agents are on shift",
  "thanks for stopping by",
];
const line = tickerBits.join(" &nbsp;✦&nbsp; ");
const tickerEl = document.getElementById("ticker");
if (tickerEl) tickerEl.innerHTML = line + " &nbsp;✦&nbsp; " + line;

/* ---- fun fake visitor counter (persists locally) ---- */
const KEY = "pj_visits";
let n = 1;
try { // storage-blocked browsers (Safari "block all cookies") must NOT throw here — the starfield + agents strip below need this file to run to the end
  n = parseInt(localStorage.getItem(KEY) || "0", 10) + 1;
  localStorage.setItem(KEY, n);
} catch (_) {}
const base = 1336; // because of course
const countEl = document.getElementById("count");
if (countEl) countEl.textContent = String(base + n).padStart(6, "0");

/* ---- current year ---- */
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ---- animated starfield (shared module; sets window.__cosmos for the drawer) ---- */
if (window.initStarfield) window.initStarfield("stars");

/* ---- home agent strip: featured faces from the shared roster (agents-data.js) ---- */
const agentsGrid = document.getElementById("agents-grid");
if (agentsGrid && window.AGENTS) {
  const featured = window.AGENTS.filter((a) => a.featured);
  const show = featured.length ? featured : window.AGENTS;
  agentsGrid.innerHTML = show.map(window.agentTileHTML).join("");
  window.playAgentsOnVisible(agentsGrid);
}
