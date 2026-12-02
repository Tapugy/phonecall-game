# Roadmap — Fib It!

> **Pivot:** the co-op "Monster Hunt" prototype (Milestones A–G) was set aside as not fun/party enough. The game is now **Fib It!**, a Fibbage-style bluffing party game for 2–8. Legacy modules remain in `src/` but are unused.

Tickets are `BC-<n>`. Status: `todo` · `doing` · `done` · `cancelled`. Priority: `P0` (now) · `P1` (next) · `P2` (later).
Full issue bodies for the current sprint live in `docs/issues/`.

## North star
A stranger and a grandma can be playing and laughing within **30 seconds** of opening a link, with **zero explanation** — and want "one more run."

## Milestone A — "Pick up and play" (P0, current sprint)
The game must be self-explanatory. No one should have to read docs to start.

| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-1 | First-run interactive tutorial (coach marks over a real mini-dungeon) | P0 | done |
| BC-2 | Self-explanatory HUD: "what do I do now" objective banner | P0 | done |
| BC-3 | Instant solo "Practice" path from the home screen (no code needed) | P0 | done |
| BC-4 | Lobby clarity: big code, copy button, "waiting for host" states | P0 | done |
| BC-5 | Read-aloud + audio cues for key events (relic, trap, exit open) | P1 | done |

## Milestone B — "It actually works with real people" (P0/P1)
| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-6 | Two-client E2E sync test (Supabase) in CI/manual checklist | P0 | doing |
| BC-7 | Reconnect + host-migration hardening (drop call, background app) | P1 | done |
| BC-8 | Late-joiner flow: spawn, reveal patch, "catch up" hint | P1 | done |
| BC-9 | Anti-desync: server-authoritative seed + state resync | P1 | done |

## Milestone F — Monster Hunt pivot (P0, done)
Pivot from "map + avoid" to "hunt a beast together". Traps removed (unfun).

| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-22 | Beast hunt core: HP, roaming AI, attack, win/lose | P0 | done |
| BC-23 | Hunter classes (Blade/Bow/Hammer) + per-hunter HP + co-op revive | P0 | done |
| BC-24 | Flare reveal (co-op: reveal beast to team) replacing traps | P0 | done |
| BC-25 | Pixel-art sprites for hunters, beast, and tiles | P0 | done |

## Milestone H — Party pivot: Fib It! (P0, done)
| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-29 | Fibbage-style bluffing loop (write lie → vote → reveal → score) | P0 | done |
| BC-30 | Host-authoritative rounds, timers, 3-round match, summary | P0 | done |
| BC-31 | Practice vs bot + how-to-play + bestiary-style rules modal | P0 | done |

## Milestone G — Depth pass (P0, done)
| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-26 | Break-a-part topple finisher (2 hunters, solo-relaxed) | P0 | done |
| BC-27 | Beast weakness (armor/fear/sound) + enrage + bestiary card | P0 | done |
| BC-28 | Class identity + Tracker overview role + shared revive tokens | P0 | done |

## Milestone C — "One more run" (P1/P2)
| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-10 | Procedural variety: dungeon themes (cave/temple/ice) | P2 | todo |
| BC-11 | ~~More trap types~~ (traps removed in Monster Hunt pivot) | P2 | cancelled |
| BC-12 | Daily seed + run summary share card | P2 | done |

## Milestone E — Co-op core & feel (P0, done)
The game needed a real reason to need each other, plus feel.

| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-18 | The Stalker: invisible to its victim, visible to teammates (forces comms) | P0 | done |
| BC-19 | Sealed relics: require 2 players nearby (forces grouping) | P0 | done |
| BC-20 | Procedural ambient music + intensity, particles, lighting, screen shake | P0 | done |
| BC-21 | Comprehensive tutorial: move, reveal, traps, relics, sealed, Stalker, exit | P0 | done |

## Milestone D — "Grandma-proof & robust" (P1/P2)
| ID | Title | Priority | Status |
|----|-------|----------|--------|
| BC-13 | Accessibility pass: colorblind-safe palette, large-text mode | P1 | todo |
| BC-14 | PWA offline polish + install prompt + update toast | P2 | done |
| BC-15 | Performance pass on low-end Android | P2 | todo |
| BC-16 | Keyboard controls (WASD/arrows) + clearer control hints | P0 | done |
| BC-17 | Fix stale-asset cache: network-first service worker | P0 | done |

## Definition of done (per ticket)
- Acceptance criteria met and checked off in the issue.
- `npm test` green; no new console errors.
- If it touches multiplayer: verified with two devices/browsers.
- Docs/roadmap updated if behavior changed.