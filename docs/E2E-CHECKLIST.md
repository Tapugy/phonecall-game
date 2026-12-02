# E2E Multiplayer Checklist (BC-6)

Run this before any release that touches networking. Automate via `tests/e2e-sync.mjs` once Supabase secrets are set in CI.

## Setup
- [ ] `config.js` has Supabase URL + anon key (realtime enabled).
- [ ] Serve the folder: `npx serve .` (or `npm run serve`).
- [ ] Two devices/browsers ready (or `node tests/e2e-sync.mjs`).

## Sync
- [ ] Host creates room; guest joins with the code.
- [ ] Both move; the shared minimap reveal grows on **both** screens.
- [ ] Relic pickup on A increments the counter on B.
- [ ] Trap trigger on A reveals on B and bumps collapse on both.

## Reconnect / host migration
- [ ] Guest's connection drops (airplane mode 5s) → rejoin with same code → avatar restored.
- [ ] Host backgrounds the app → returns → still host; run continues.
- [ ] Host drops fully → rejoins with code → regains host controls.

## New dungeon
- [ ] Host taps New Dungeon → both regenerate an **identical** map (same seed).
- [ ] Late joiner mid-run spawns at start and receives the shared revealed map.

## Pass criteria
- [ ] No desync (revealed union, relic counter, collapse match across clients).
- [ ] No console errors on either client.