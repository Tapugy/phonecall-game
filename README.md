# Fib It!

A bluffing party game for 2–8 people on a phone call. A true fact appears with one word blanked out; everyone writes a convincing **lie**, then votes for the real answer. Score for finding the truth and for fooling your friends.

The phone call is the voice channel. Everyone plays on their own phone.

## Play in 30 seconds
1. Host taps **Create Room** and reads the 4-letter code aloud.
2. Everyone opens the site, enters the code + nickname, taps **Join**.
3. Host taps **Start Game**. Write a lie, vote for the truth, repeat for 3 rounds.
4. **Play Again** for a fresh set of prompts.

Flying solo? **Practice (vs bot)** starts a one-tap round.

## Install (grandma-proof)
Open the site → browser menu → **Add to Home Screen**. No app store, no account, no IP. Works offline after first load.

## Run locally (zero build)
```bash
npx serve .
# or: python3 -m http.server
```

## Enable multiplayer (Supabase Realtime)
1. Create a free project at https://supabase.com and enable **Realtime**.
2. Put the URL + anon key in `config.js`.
3. Deploy the folder to any static host (Netlify / Vercel / Cloudflare Pages / GitHub Pages).

With `config.js` blank, the game runs locally (Practice vs bot, or same-code on one device).

## Docs & workflow
- `ROADMAP.md` — milestones + tickets
- `docs/PRD.md`, `docs/GDD.md` — original co-op design (kept for history)
- `CONTRIBUTING.md`, `.github/` — bug reports, CI, deploy

## Development
```bash
npm test      # regression / smoke tests
npm run check # syntax-check every module
npm run serve # local static server
```

## Layout
```
index.html, styles.css, manifest.webmanifest, sw.js, config.js, icon.svg, package.json
src/  main.js  net.js  rng.js  audio.js  ui.js  prompts.js
tests/ smoke.mjs
```
Legacy co-op prototype modules (`dungeon.js`, `game.js`, `render.js`, `input.js`, `tutorial.js`, `sprites.js`) remain in `src/` but are unused by the party game.