# Blind Cartographers

A cooperative video game for 2–8 people on a phone call. Each player runs the game on their own phone and sees **only the few tiles around their avatar**. The team reconstructs a procedurally generated dungeon by **talking**, collects the relics, and escapes before the dungeon collapses.

The phone call is the voice channel. The game is the shared screen.

## Play in 30 seconds
1. Host opens the site, enters a nickname, taps **Create Room**, and reads the 4-letter code aloud (e.g. `MAP-4F2K`).
2. Everyone else opens the site, enters the code + a nickname, taps **Join**.
3. Host taps **Start Run**. Talk, move, find relics, reach the exit.
4. **New Dungeon** generates a fresh seed. Rejoin any time with the same code.

## Install (grandma-proof)
Open the site on a phone → browser menu → **Add to Home Screen**. No app store, no account, no IP. Works offline after the first load.

## Run locally (zero build)
Any static server works:
```bash
npx serve .
# or: python3 -m http.server
```
Then open the printed URL.

## Enable multiplayer (Supabase Realtime)
1. Create a free project at https://supabase.com.
2. Enable **Realtime** and create a `rooms` table with Row Level Security allowing anon access (see `docs/TECH-PLAN.md`).
3. Put the project URL and anon key in `config.js`.
4. Deploy the folder to any static host (Netlify / Vercel / Cloudflare Pages / GitHub Pages).

With `config.js` left blank, the game runs in **solo/practice mode** (one player) — handy for testing generation and rendering.

## Docs
- `docs/PRD.md` — product requirements
- `docs/GDD.md` — game design
- `docs/TECH-PLAN.md` — architecture, networking, milestones

## Project workflow
- `ROADMAP.md` — milestones + `BC-<n>` tickets (start here to pick up work)
- `docs/issues/` — ready-to-file ticket bodies for the current sprint
- `CONTRIBUTING.md` — how to file bugs and ship changes
- `docs/E2E-CHECKLIST.md` — multiplayer release checklist (BC-6)
- `.github/ISSUE_TEMPLATE/` — bug report + feature/ticket forms
- `.github/workflows/ci.yml` — regression gate (`npm run check` + `npm test`)
- `.github/workflows/deploy.yml` — auto-deploy to GitHub Pages on `main`

## Development
```bash
npm test      # regression / smoke tests (determinism, reachability, invariants)
npm run check # syntax-check every module
npm run serve # local static server
```

## Project layout
```
index.html, styles.css, manifest.webmanifest, sw.js, config.js, icon.svg, package.json
src/  main.js  net.js  rng.js  dungeon.js  render.js  input.js  game.js  ui.js
tests/ smoke.mjs
docs/  PRD.md  GDD.md  TECH-PLAN.md  issues/
.github/  ISSUE_TEMPLATE/  workflows/
```