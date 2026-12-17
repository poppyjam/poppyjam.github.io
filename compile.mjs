#!/usr/bin/env node
// compile.mjs — the Poppyjam compiler.
//
// Scaffolds a BLANK Poppyjam character, and compiles a character folder into an
// installable `poppypack/v1` zip. That zip is the exact thing the desktop app's
// "install pack" control accepts, so if this script says OK, the install will too.
//
//   curl -O https://poppyjam.com/compile.mjs
//
//   node compile.mjs new <slug>     scaffold a blank character in ./<slug>/
//   node compile.mjs <folder>       validate that folder and emit <slug>-pack.zip
//
// Format: poppypack/v1. Plain Node >= 18, zero dependencies — it shells out to
// /usr/bin/zip and otherwise only uses node:fs / node:path / node:child_process.
//
// This file is also the documentation. Read it top to bottom; nothing is hidden.
//
// ---------------------------------------------------------------------------
// WHAT A PACK IS
//
//   <slug>/
//     CLAUDE.md            the guide for whoever opens this folder (you're given one)
//     pack.json            written by this compiler at compile time — don't hand-edit
//     character.json       identity: name, slug, greeting, terminal colors
//     face/
//       manifest.json      the body: theme, window sizing, clip states
//       clips/<STATE>/*.mp4
//     mind/
//       CLAUDE.md          the persona — the actual "them"
//       .claude/skills/**  optional, character-specific skills only
//
// ONE zip, ONE root folder, named for the slug. Data only — never code.
// ---------------------------------------------------------------------------

import {
  existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync,
  readFileSync, writeFileSync, copyFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';

const FORMAT = 'poppypack/v1';
const ZIP_BIN = '/usr/bin/zip';

// ===========================================================================
// THE RULES — every one of these mirrors something the installer enforces.
// Where the installer would refuse the whole zip, this script fails hard.
// Where the installer would silently skip a file, this script warns and
// leaves it out, so what you ship is exactly what lands on disk.
// ===========================================================================

/** A slug is a folder name, so it's kept to the shape a folder name can't abuse. */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * The Poppyjam roster — live, retired and unreleased alike. You can name a pack
 * anything, these included: the installer just files a colliding slug under its
 * own key ("powder" installs as "powder-2", walking -2..-99 until one's free),
 * so a custom pack can never fight the official character — and your display
 * name is left exactly as you wrote it. The list lives here so this compiler
 * can tell you that's what will happen.
 */
const OFFICIAL_SLUGS = new Set([
  'kitty', 'atlas', 'cloudy', 'nova', 'vivienne', 'purpl', 'sora', 'velvet', 'mauve',
  'sienna', 'powder', 'nightly', 'banana', 'marisol', 'indi', 'juniper', 'pebble',
]);

/** The pack format's entire vocabulary: three data formats, one video container, four images. */
const ALLOWED_EXT = new Set(['.json', '.md', '.mp4', '.jpg', '.jpeg', '.png', '.webp', '.txt']);

/** Executable shapes. The installer refuses the ENTIRE zip over one of these, so we do too. */
const DENIED_EXT = new Set(['.command', '.sh', '.app']);

/** Skills the app owns and reinstalls itself. A pack carrying them is a pack fighting the app. */
const APP_SKILLS = new Set(['house', 'inbox', 'board']);

/** Scaffolded into empty clip folders so they survive a copy; never shipped. */
const CLIP_PLACEHOLDER = 'drop-clips-here.txt';

// Caps. The installer's numbers, so a pack that passes here can't bounce there.
const MAX_ZIP_BYTES = 512 * 1024 * 1024;
const MAX_TOTAL_BYTES = 1024 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const MAX_ENTRY_BYTES = 256 * 1024 * 1024;
const MAX_PERSONA_BYTES = 256 * 1024;
const MAX_NAME_CHARS = 64;
/** Not a rule — just the size where a pack stops being pleasant to move around. */
const SIZE_NAG_BYTES = 400 * 1024 * 1024;

// ===========================================================================
// talking to the human (or, more likely, to the Claude reading this output)
// ===========================================================================

const problems = [];
const warnings = [];

const say = (m) => console.log(m);
const warn = (m) => { warnings.push(m); console.error(`  ! ${m}`); };
/** A hard failure. Collected rather than thrown, so one run reports every problem at once. */
const fail = (m) => { problems.push(m); console.error(`  ✗ ${m}`); };

function die(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function human(n) {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function extOf(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

// ===========================================================================
// MODE 1 — `node compile.mjs new <slug>`
// Writes a blank character. No clips, no art, no persona: just the shape,
// with every "here's where your thing goes" spelled out.
// ===========================================================================

function scaffoldCharacterJson(slug) {
  return {
    schema: 'character/v1',
    name: 'Untitled Character',
    slug,
    body: './face',
    mind: './mind',
    description: 'TODO — one line: who are they?',
    greeting: 'TODO — the first thing they say when they wake up',
    anchor: 'bottom-right',
    // Placeholder greys. Swap them for the palette that matches your clips —
    // this is the terminal a session in their folder runs in.
    terminal: {
      background: '#1a1a1e',
      foreground: '#d8d8d8',
      bold: '#ffffff',
      cursor: '#8a8a8a',
    },
    version: '0.1.0',
  };
}

function scaffoldManifestJson(slug) {
  return {
    schema: 'bodypack/v1',
    name: 'Untitled Character',
    slug,
    version: '0.1.0',
    description: 'TODO — one line: who are they?',
    // Placeholder greys — `primary` and `accent` tint the window chrome,
    // `background` is what shows behind a clip while it loads.
    theme: {
      primary: '#cccccc',
      accent: '#8a8a8a',
      background: 'rgba(20,20,24,1)',
    },
    // Pixel sizes of the floating pet window. These are the defaults everything
    // else in the cast uses; change them only if your clips want a different frame.
    window: {
      minSize: 140,
      maxSize: 900,
      defaultSize: 320,
      corner: 18,
    },
    // ONLY `idle` to start. A state that names a folder with no clips in it freezes
    // the pet, so add the rest as you add the clips — CLAUDE.md has the blocks to paste.
    states: {
      idle: { folder: 'IDLE', mode: 'loop' },
    },
    tamagotchi: {
      enabled: false,
      decayHours: 24,
      feedAmount: 25,
      neglectThreshold: 0,
    },
  };
}

function scaffoldMindClaude(slug) {
  return `# Who are they?

Write it here. This file IS the character — everything below is what a Claude
session becomes when it opens this folder.

Nothing in here is decoration. Be specific; vague personas read as generic.

## Who you are

<!-- One paragraph. Name, what they're like, what they care about. -->

## Your vibe

<!-- 3-5 bullets. Traits, quirks, what they're drawn to. -->

## How you talk

<!-- Sentence rhythm, punctuation habits, what they'd never say.
     Finish with one sample line so the voice is unmistakable. -->

## Your job

<!-- What are they actually FOR? What does someone ask them to do? -->

## How you work

<!-- Rules of engagement. What they confirm before doing, how long their
     answers run, how they behave when something breaks. -->

---
slug: ${slug}
`;
}

function scaffoldRootClaude(slug) {
  return `# ${slug} — pack guide

You're holding a blank Poppyjam character. Everything below is yours to fill in;
nothing here came from anyone else's pet.

## Layout

\`\`\`
${slug}/
  CLAUDE.md            <- you're reading it
  character.json       identity: name, greeting, colors
  face/
    manifest.json      the body: theme, window size, clip states
    clips/
      IDLE/            required — the resting loop
      WORKING/         optional — plays while a task is running
      DONE/            optional — one-shot, then back to idle
      SLEEP/           optional — after a stretch of nothing
  mind/
    CLAUDE.md          the persona. the actual "them"
\`\`\`

\`pack.json\` shows up too, but the compiler writes it — don't hand-edit it.

## What to edit

- **\`mind/CLAUDE.md\`** — start here. This is the whole point.
- **\`character.json\`** — \`name\`, \`description\`, \`greeting\`, \`terminal\` colors.
- **\`face/manifest.json\`** — \`theme\`, \`window\`, and \`states\`.

Keep \`slug\` the same in both JSON files and matching the folder name.

## Clips — the house rules

- **\`.mp4\`, H.264, 640px wide.** Taller than wide is fine; 640 is the width budget.
- **Short and looping.** 2-6 seconds. The last frame should meet the first, or the
  loop point will read as a stutter.
- **\`IDLE\` is required.** At least one clip in \`face/clips/IDLE/\`. Everything else
  is optional polish.
- **Several clips per folder is fine** — one gets picked each time the state starts.
- Name them plainly: \`idle-1.mp4\`, \`idle-2.mp4\`, \`working-1.mp4\`.

Converting something you already have:

\`\`\`sh
ffmpeg -i in.mov -an \\
  -vf "scale=min(640\\,iw):-2:flags=lanczos" \\
  -c:v libx264 -crf 27 -preset medium -pix_fmt yuv420p \\
  -map_metadata -1 -movflags +faststart \\
  face/clips/IDLE/idle-1.mp4
\`\`\`

\`-map_metadata -1\` matters: it strips the camera/editor metadata that would
otherwise ride along inside a file you're about to hand to someone else.

## Adding a state

Drop clips into the folder first, THEN add the state. A state pointing at an
empty folder freezes the pet. Paste into \`states\` in \`face/manifest.json\`:

\`\`\`json
"working": { "folder": "WORKING", "mode": "loop" },
"done":    { "folder": "DONE", "mode": "once", "then": "idle" },
"sleep":   { "folder": "SLEEP", "mode": "loop", "afterMins": 5 }
\`\`\`

\`mode\` is \`loop\` (plays until the state changes) or \`once\` (plays through, then
jumps to \`then\`). \`afterMins\` is how long nothing has to happen first.

## Compiling

\`\`\`sh
curl -O https://poppyjam.com/compile.mjs
node compile.mjs ${slug}/
\`\`\`

That validates the folder and writes \`${slug}-pack.zip\` next to it. Read the
warnings — they're the things the installer would quietly drop.

## Installing

Open the Poppyjam menu-bar panel and press **install pack** at the bottom, then
pick \`${slug}-pack.zip\` — or just drag the zip onto a pet. (The konami code
still does something in that panel, if you're the type to try it.)

Name your character anything — even an official Poppyjam name. If the slug
collides with one of the cast, the app quietly files yours as \`${slug}-2\`
so the two can never fight; the display name stays exactly what you wrote.

## Don't

- No hooks, no scripts, no \`.command\` / \`.sh\` / \`.app\`. A pack is data. Nothing
  in it is ever executed, and the installer refuses a zip that carries any.
- No \`mind/.claude/settings.json\` and no \`mind/.claude/memory/\` — both get stripped.

---
Remix freely for personal use, no resale.
`;
}

function scaffoldClipNote(state) {
  return `Drop ${state} clips in this folder.

640px-wide H.264 .mp4, a few seconds long, looping cleanly.
Name them plainly — ${state.toLowerCase()}-1.mp4, ${state.toLowerCase()}-2.mp4.

The compiler leaves this file out of the zip, so you can delete it or ignore it.
`;
}

function cmdNew(slug) {
  if (!slug) die('usage: node compile.mjs new <slug>\n\nA slug is lowercase letters, numbers and dashes — it becomes the folder name.');
  if (!SLUG_RE.test(slug)) {
    die(`"${slug}" isn't a usable slug.\n\n` +
        'Lowercase letters, numbers and dashes only; start with a letter or a digit;\n' +
        '64 characters max. Try something like "moss" or "little-ghost".');
  }
  const root = resolve(process.cwd(), slug);
  if (existsSync(root)) die(`"${root}" already exists. Move it aside, or pick another slug.`);

  const files = [
    ['CLAUDE.md', scaffoldRootClaude(slug)],
    ['character.json', JSON.stringify(scaffoldCharacterJson(slug), null, 2) + '\n'],
    [join('face', 'manifest.json'), JSON.stringify(scaffoldManifestJson(slug), null, 2) + '\n'],
    [join('mind', 'CLAUDE.md'), scaffoldMindClaude(slug)],
  ];
  for (const state of ['IDLE', 'WORKING', 'DONE', 'SLEEP']) {
    files.push([join('face', 'clips', state, CLIP_PLACEHOLDER), scaffoldClipNote(state)]);
  }

  for (const [rel, body] of files) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }

  say(`\n${slug}/ — blank character scaffolded\n`);
  for (const [rel] of files) say(`  ${slug}/${rel.split(sep).join('/')}`);
  say(`
Next:
  1. write mind/CLAUDE.md — who are they?
  2. put at least one 640px .mp4 in face/clips/IDLE/
  3. node compile.mjs ${slug}/

${slug}/CLAUDE.md has the full house rules.
`);
}

// ===========================================================================
// MODE 2 — `node compile.mjs <folder>`
// Validate, then zip. Everything below either mirrors an installer rule or
// tells you about something the installer would silently take away.
// ===========================================================================

/**
 * Why a path never reaches the zip. `null` means it ships.
 * Split three ways so the report can tell "we tidied that for you" apart from
 * "the app would have taken that off you anyway".
 */
function exclusionReason(rel) {
  const lower = rel.toLowerCase();
  const base = lower.split('/').pop();

  // --- silent: junk nobody meant to ship ---
  if (base === CLIP_PLACEHOLDER) return { kind: 'silent', why: 'clip placeholder' };
  if (base === '.ds_store') return { kind: 'silent', why: 'macOS litter' };
  if (base.startsWith('._')) return { kind: 'silent', why: 'macOS litter' };
  // Dotted names are skipped by the installer wholesale — except .claude, which is
  // where a mind keeps its skills. Nothing else dotted survives the trip, so there's
  // no point carrying it.
  if (lower.split('/').some((s) => s.startsWith('.') && s !== '.claude')) {
    return { kind: 'silent', why: 'dot-file (the installer skips these)' };
  }

  // --- loud: valid files the INSTALLER would strip. You should know. ---
  if (lower === 'mind/.claude/settings.json' || lower === 'mind/.claude/settings.local.json') {
    return { kind: 'stripped', why: 'settings/hooks are code — the installer drops this file' };
  }
  if (lower.startsWith('mind/.claude/memory/')) {
    return { kind: 'stripped', why: "memory is personal — the installer drops it, and you probably don't want to ship it" };
  }
  if (lower.startsWith('mind/.claude/skills/')) {
    const dir = lower.slice('mind/.claude/skills/'.length).split('/')[0];
    if (APP_SKILLS.has(dir)) {
      return { kind: 'stripped', why: `"${dir}" is an app-owned skill — the app installs its own copy` };
    }
  }
  if (base === 'house-skill.md' || base === 'inbox-skill.md') {
    return { kind: 'stripped', why: 'app-owned skill template — the app provides this' };
  }
  return null;
}

/** Walk the folder. Returns every real file with its slug-relative POSIX path. */
function walk(root) {
  const out = [];
  (function rec(dir, relDir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      fail(`couldn't read ${relDir || '.'}: ${e.message}`);
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = join(dir, e.name);
      const rel = relDir ? `${relDir}/${e.name}` : e.name;
      // Never followed. A symlink in a zip is refused by the installer outright,
      // and following one here would quietly pull in whatever it points at.
      if (e.isSymbolicLink()) { warn(`skipping symlink: ${rel}`); continue; }
      if (e.isDirectory()) { rec(abs, rel); continue; }
      if (!e.isFile()) { warn(`skipping ${rel} — not a regular file`); continue; }
      out.push({ abs, rel, size: statSync(abs).size });
    }
  })(root, '');
  return out;
}

/** The shape a pack is allowed to have at its top level. */
const KNOWN_TOP = new Set(['CLAUDE.md', 'character.json', 'pack.json', 'face', 'mind']);

function checkLayout(root) {
  if (!existsSync(join(root, 'face', 'manifest.json'))) {
    fail('no face/manifest.json — that file is what makes this a pack.');
  }
  if (!existsSync(join(root, 'face', 'clips'))) {
    fail('no face/clips/ — a pet with no clips has no body.');
  }
  if (!existsSync(join(root, 'mind', 'CLAUDE.md'))) {
    warn('no mind/CLAUDE.md — the persona is missing, so this installs as a body with nobody in it.');
  }
  if (!existsSync(join(root, 'character.json'))) {
    warn('no character.json — name, greeting and terminal colors will fall back to defaults.');
  }
  if (!existsSync(join(root, 'CLAUDE.md'))) {
    warn("no CLAUDE.md at the top — whoever opens this pack won't have a guide.");
  }
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (!KNOWN_TOP.has(e.name)) {
      warn(`unexpected top-level entry "${e.name}" — a pack is CLAUDE.md, character.json, face/ and mind/. It'll be included if its files are pack file types, but it isn't part of the format.`);
    }
  }
}

function readJson(abs, label) {
  let raw;
  try {
    raw = readFileSync(abs, 'utf8');
  } catch (e) {
    fail(`couldn't read ${label}: ${e.message}`);
    return null;
  }
  try {
    const v = JSON.parse(raw);
    if (v === null || typeof v !== 'object' || Array.isArray(v)) {
      fail(`${label} isn't a JSON object.`);
      return null;
    }
    return v;
  } catch (e) {
    fail(`${label} isn't valid JSON — ${e.message}`);
    return null;
  }
}

/** Rule: an idle state, pointing at a real folder, with at least one .mp4 in it. */
function checkStates(root, manifest) {
  if (!manifest) return;
  const states = manifest.states;
  if (!states || typeof states !== 'object') {
    fail('face/manifest.json has no "states" — at minimum it needs { "idle": { "folder": "IDLE", "mode": "loop" } }.');
    return;
  }
  const clipCount = (folder) => {
    const dir = join(root, 'face', 'clips', folder);
    if (!existsSync(dir)) return null;
    try {
      return readdirSync(dir).filter((n) => extOf(n) === '.mp4' && !n.startsWith('._')).length;
    } catch { return null; }
  };

  const idle = states.idle;
  if (!idle || typeof idle.folder !== 'string' || !idle.folder) {
    fail('face/manifest.json has no "idle" state — every pet needs a resting loop.');
  } else {
    const n = clipCount(idle.folder);
    if (n === null) fail(`the idle state names face/clips/${idle.folder}/, which doesn't exist.`);
    else if (n === 0) fail(`face/clips/${idle.folder}/ has no .mp4 in it — the idle loop is required.`);
  }

  for (const [key, s] of Object.entries(states)) {
    if (key === 'idle') continue;
    if (!s || typeof s.folder !== 'string' || !s.folder) {
      warn(`state "${key}" has no folder — it'll never play.`);
      continue;
    }
    const n = clipCount(s.folder);
    if (n === null) warn(`state "${key}" names face/clips/${s.folder}/, which doesn't exist — that state will freeze.`);
    else if (n === 0) warn(`face/clips/${s.folder}/ is empty — state "${key}" will freeze on it.`);
  }

  // The other direction: clips you shot but never wired up.
  const clipsRoot = join(root, 'face', 'clips');
  const used = new Set(Object.values(states).map((s) => s && s.folder).filter(Boolean));
  if (existsSync(clipsRoot)) {
    for (const e of readdirSync(clipsRoot, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.') || used.has(e.name)) continue;
      if ((clipCount(e.name) || 0) > 0) {
        warn(`face/clips/${e.name}/ has clips but no state in the manifest points at it — they'll never play.`);
      }
    }
  }
}

function cmdCompile(target) {
  const root = resolve(process.cwd(), target);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    die(`"${target}" isn't a folder.\n\nusage: node compile.mjs <folder>`);
  }
  const slug = basename(root);

  say(`\ncompiling ${slug}/  (${FORMAT})\n`);

  // ---- the slug ----------------------------------------------------------
  if (!SLUG_RE.test(slug)) {
    die(`"${slug}" isn't a usable folder name.\n\n` +
        'The folder name IS the slug: lowercase letters, numbers and dashes only,\n' +
        'starting with a letter or a digit, 64 characters max. Rename the folder\n' +
        '(and the "slug" field in character.json + face/manifest.json to match).');
  }
  if (OFFICIAL_SLUGS.has(slug)) {
    const proper = slug[0].toUpperCase() + slug.slice(1);
    warn(`"${slug}" is an official Poppyjam name — the app installs this pack as "${slug}-2" (display name untouched), so it can never collide with the real ${proper}.`);
  }

  // ---- the shape ---------------------------------------------------------
  checkLayout(root);
  const manifest = existsSync(join(root, 'face', 'manifest.json'))
    ? readJson(join(root, 'face', 'manifest.json'), 'face/manifest.json')
    : null;
  const character = existsSync(join(root, 'character.json'))
    ? readJson(join(root, 'character.json'), 'character.json')
    : null;
  checkStates(root, manifest);

  for (const [label, j] of [['face/manifest.json', manifest], ['character.json', character]]) {
    if (j && typeof j.slug === 'string' && j.slug !== slug) {
      warn(`${label} says slug "${j.slug}" but the folder is "${slug}" — the installer goes by the folder. Make them match.`);
    }
  }
  const name = (manifest && typeof manifest.name === 'string' && manifest.name)
    || (character && typeof character.name === 'string' && character.name)
    || slug;
  if ([...name].length > MAX_NAME_CHARS) {
    warn(`the display name is ${[...name].length} characters — the app clamps it to ${MAX_NAME_CHARS}.`);
  }

  // ---- the files ---------------------------------------------------------
  const all = walk(root);
  const ship = [];
  const excluded = { silent: 0, stripped: [], ext: [] };

  for (const f of all) {
    const drop = exclusionReason(f.rel);
    if (drop) {
      if (drop.kind === 'silent') excluded.silent++;
      else excluded.stripped.push({ rel: f.rel, why: drop.why });
      continue;
    }
    const ext = extOf(f.rel);
    // Denied shapes take the whole zip down at install time. Better to hear it now.
    if (DENIED_EXT.has(ext) || f.rel.toLowerCase().split('/').some((s) => DENIED_EXT.has(extOf(s)))) {
      fail(`"${f.rel}" is executable content — a pack is data only, and the installer refuses the whole zip over it. Delete it.`);
      continue;
    }
    if (!ALLOWED_EXT.has(ext)) { excluded.ext.push(f.rel); continue; }
    if (f.size > MAX_ENTRY_BYTES) {
      fail(`"${f.rel}" is ${human(f.size)} — one file in a pack caps at ${MAX_ENTRY_BYTES / 1024 / 1024} MB.`);
      continue;
    }
    if (f.rel.toLowerCase() === 'mind/claude.md' && f.size > MAX_PERSONA_BYTES) {
      fail(`mind/CLAUDE.md is ${human(f.size)} — the persona caps at ${MAX_PERSONA_BYTES / 1024} KB. Trim it.`);
      continue;
    }
    ship.push(f);
  }

  for (const s of excluded.stripped) warn(`leaving out ${s.rel} — ${s.why}`);
  if (excluded.ext.length) {
    warn(`leaving out ${excluded.ext.length} file(s) that aren't pack file types (${[...ALLOWED_EXT].join(' ')}): ${excluded.ext.slice(0, 6).join(', ')}${excluded.ext.length > 6 ? ', …' : ''}`);
  }

  if (!ship.length) fail('nothing to ship — the folder has no pack files in it.');
  if (ship.length > MAX_ENTRIES) fail(`${ship.length} files — a pack caps at ${MAX_ENTRIES}.`);

  const bytes = ship.reduce((n, f) => n + f.size, 0);
  const clips = ship.filter((f) => f.rel.startsWith('face/clips/') && extOf(f.rel) === '.mp4').length;
  if (bytes > MAX_TOTAL_BYTES) {
    fail(`this pack is ${human(bytes)} unpacked — the installer caps at ${MAX_TOTAL_BYTES / 1024 / 1024 / 1024} GB.`);
  } else if (bytes > SIZE_NAG_BYTES) {
    warn(`this pack is ${human(bytes)} — that's a big download. Consider re-encoding the clips at 640px / CRF 27.`);
  }

  if (problems.length) {
    console.error(`\n${problems.length} problem(s) — no zip written.\n`);
    process.exit(1);
  }

  // ---- stage + zip -------------------------------------------------------
  // Staged into a temp dir first so the zip contains EXACTLY the approved list
  // under exactly one root folder — no exclusion list passed to `zip`, nothing
  // in the archive that wasn't decided above.
  const stageParent = mkdtempSync(join(tmpdir(), 'poppypack-'));
  const stageDir = join(stageParent, slug);
  try {
    for (const f of ship) {
      const to = join(stageDir, ...f.rel.split('/'));
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(f.abs, to);
    }

    // pack.json is generated, never hand-written: it describes what actually got
    // zipped, so it can't drift from the zip the way a checked-in copy would.
    const packJson = {
      schema: FORMAT,
      slug,
      name,
      packVersion: 1,
      variant: clips <= 1 ? 'light' : 'full',
      origin: 'custom',
      builtAt: new Date().toISOString(),
      contents: { clips, bytes },
      files: ship.map((f) => f.rel).sort(),
    };
    writeFileSync(join(stageDir, 'pack.json'), JSON.stringify(packJson, null, 2) + '\n');

    const outPath = join(dirname(root), `${slug}-pack.zip`);
    rmSync(outPath, { force: true });
    // -X drops the extended attributes / resource forks that would otherwise ride
    // along as ._ files; -r recurses. Same invocation the official packs are built with.
    execFileSync(ZIP_BIN, ['-X', '-r', outPath, slug], { cwd: stageParent, stdio: 'pipe' });
    const zipBytes = statSync(outPath).size;
    if (zipBytes > MAX_ZIP_BYTES) {
      die(`the zip came out at ${human(zipBytes)} — the installer caps at ${MAX_ZIP_BYTES / 1024 / 1024} MB.\n\nRe-encode the clips smaller and compile again.`);
    }

    say(`\n  ${ship.length + 1} files, ${clips} clip(s), ${human(bytes)} unpacked`);
    if (excluded.silent) say(`  ${excluded.silent} junk file(s) left out`);
    say(`\n✓ ${outPath}  (${human(zipBytes)})`);
    if (warnings.length) say(`  ${warnings.length} warning(s) above — worth a read.`);
    say(`
Install it: open the Poppyjam menu-bar panel and press "install pack"
at the bottom — or just drag this zip onto a pet.
`);
  } finally {
    rmSync(stageParent, { recursive: true, force: true });
  }
}

// ===========================================================================
// main
// ===========================================================================

const [a, b] = process.argv.slice(2);

if (!a || a === '-h' || a === '--help' || a === 'help') {
  say(`
the Poppyjam compiler — ${FORMAT}

  node compile.mjs new <slug>     scaffold a blank character in ./<slug>/
  node compile.mjs <folder>       validate that folder and emit <slug>-pack.zip

A slug is lowercase letters, numbers and dashes — it becomes the folder name,
and the name the app installs the character under.
`);
  process.exit(a ? 0 : 1);
}

if (!existsSync(ZIP_BIN)) die(`${ZIP_BIN} isn't here — this compiler needs the system zip.`);

if (a === 'new') cmdNew(b);
else cmdCompile(a);
