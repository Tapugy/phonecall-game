# Technical Build Plan — Blind Cartographers

## 1. Stack (locked)
- **Zero-build PWA:** vanilla ES modules, no bundler required. Deploy = upload static files.
- **Realtime:** Supabase Realtime (Postgres-backed presence + broadcast channels). Free tier, no accounts.
- **Rendering:** HTML5 Canvas 2D, tile-based, pixel art drawn procedurally (no asset pipeline).
- **Hosting:** any static host (Netlify/Vercel/GitHub Pages/Cloudflare Pages).
- **Config:** a single `config.js` holding the Supabase URL + anon key (public, safe).

## 2. Repo Layout
```
/ (static root — deploy this folder)
  index.html
  manifest.webmanifest
  sw.js                     # service worker (offline shell)
  config.js                 # SUPABASE_URL, SUPABASE_ANON_KEY
  styles.css
  src/
    main.js                 # bootstrap, screen router
    net.js                  # Supabase client, room create/join, presence, broadcast
    rng.js                  # deterministic PRNG (mulberry32) + seed hashing
    dungeon.js              # seeded generation: rooms, corridors, relics, exit, traps
    render.js               # canvas draw: fog-of-war, tiles, minimap, avatars
    input.js                # tap-to-move, d-pad, ping
    game.js                 # run state machine, win/lose, reveal union
    ui.js                   # DOM screens: home, lobby, hud, summary
docs/                       # PRD, GDD, this plan
```

## 3. Networking Model (Supabase Realtime)
- **Channel per room:** `room:{CODE}`.
- **Presence** tracks roster: `{ id, nickname, isHost, avatar, parked }`.
- **Broadcast events:**
  - `pos` — throttled (~10 Hz) avatar position + facing.
  - `reveal` — newly revealed tile indices (delta) → union into shared map.
  - `relic` — relic collected (id) → shared counter.
  - `trap` — trap triggered (index) → reveal + collapse tick.
  - `ping` — a player pinged a tile.
  - `start` / `newdungeon` — host-only; sets `seed` + `runIndex`.
- **Host authority:** host flag in presence; host-only events validated client-side and by room state. Host reclaim = rejoin with code, presence re-asserts `isHost` if no other host present.
- **Reconnect:** channel re-subscribe on `visibilitychange`/online; presence restores avatar; host reclaims role.
- **No IP handling anywhere.** The code is the only address.

## 4. Determinism & State Sync
- Map = `generateDungeon(seed)`; all clients compute identically from `seed`.
- Synced free state = player positions, revealed-union, relic/trap flags, run timer.
- Reveal deltas keep bandwidth tiny; late joiners request a `sync` (full revealed set) from host.

## 5. Data Structures
```js
RoomState = {
  code, seed, runIndex, status: 'lobby'|'running'|'ended',
  players: { [id]: {nickname, isHost, pos, parked} },
  revealed: Set<tileIndex>,        // union
  relics: Set<relicId>, relicTotal,
  traps: Set<tileIndex>, collapse: 0..MAX,
  startedAt, endsAt
}
```

## 6. Build Milestones
- **M0 Scaffold:** static PWA shell, manifest, sw, screens stub. *Verify: installs, offline loads.*
- **M1 Generation:** `rng.js` + `dungeon.js` render a full map (debug: no fog). *Verify: same seed → same map.*
- **M2 Local play + fog:** avatar moves, fog-of-war, minimap. *Verify: single-player practice works.*
- **M3 Networking:** create/join by code, presence roster, pos + reveal broadcast. *Verify: 2 browsers see each other.*
- **M4 Co-op loop:** relics, exit, traps, collapse, win/lose, summary. *Verify: full run completes.*
- **M5 Reconnect + host reclaim + drop-in/out.** *Verify: kill/rejoin preserves state.*
- **M6 Polish + PWA offline + deploy.** *Verify: install on phone, play a run.*

## 7. Config & Secrets
- `config.js` holds **public** Supabase anon key (safe by design; protected by Row Level Security).
- Minimal SQL: enable Realtime; RLS policies allow anon read/write to `rooms` by code. No user auth.
- Room rows auto-expire (cleanup job or `expires_at` check).

## 8. Verification Strategy
- Deterministic gen: unit-check `generateDungeon(seed)` twice → deep-equal.
- Two-client sync: open two tabs, join same code, assert shared reveal union grows.
- Reconnect: disconnect one tab, rejoin, assert avatar + host role restored.
- No-build run: `npx serve .` (or any static server) → open in browser.

## 9. Deploy
- Push to Git → import into Netlify/Vercel/Cloudflare Pages (static, no build command).
- Set `config.js` values. Share the site URL. Grandma taps link → Add to Home Screen.

## 10. Future
- Daily seed, themes, more traps, optional in-app ping sounds, accessibility pass (colorblind-safe palette, screen-reader labels).