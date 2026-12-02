# PRD — Blind Cartographers

## 1. Summary
A cooperative video game for 2–8 people who are on a phone call together. Each player runs the game on their own phone and sees **only the small patch of dungeon around their own avatar**. The team must talk to each other ("I see a key two tiles north of the water") to map a procedurally generated dungeon, collect the relics, and reach the exit before the run collapses.

The phone call is the voice channel. The game is the shared screen.

## 2. Problem / Opportunity
Remote friends and family (and strangers) want a fast, low-pressure way to *do something together* while on a call. Existing party games are either too shallow (no video-game feel) or too demanding (long setup, skill gaps, accounts). There is a gap for a **drop-in co-op video game** that turns conversation itself into the core mechanic.

## 3. Goals
- **G1 — Bonding:** Playing with a stranger should produce at least one genuine "we did it together" moment in a 5-minute session.
- **G2 — Brainless to start:** A new player is useful within 20 seconds and needs no tutorial.
- **G3 — Infinitely replayable:** Every run is procedurally generated from a seed; no two runs are identical.
- **G4 — Grandma-proof install:** Install = open one link, "Add to Home Screen." No app store, no account, no IP.
- **G5 — Set up / put down:** Start a run in <30s; leave and rejoin with the same code; a run is 3–8 minutes.

## 4. Non-Goals (v1)
- No accounts, no matchmaking, no leaderboards.
- No voice chat inside the app (the phone call is the voice channel).
- No complex inventory, combat, or skill trees.
- Not a solo game (2 players minimum; 1 player = practice mode only).

## 5. Personas
- **The Host ("Cartographer-in-chief"):** creates the room, reads the code aloud, starts the run. Usually the most technical person present.
- **The Grandma / Low-mobility player:** big buttons, no typing beyond a nickname, optional auto-walk, no time pressure by default.
- **The Stranger:** just met the group; needs to contribute immediately without feeling dumb.

## 6. Core User Flow
1. Host opens PWA → taps **Create Room** → gets a 4-letter code (e.g. `MAP-4F2K`).
2. Host says the code on the call. Everyone opens the PWA → enters code + nickname → **Join**.
3. Lobby shows the roster. Host taps **Start Run**.
4. Each phone shows that player's local fog-of-war view. Players talk and move.
5. Shared minimap fills in as tiles are revealed by *anyone*.
6. Team collects all relics → reaches the exit → **Run Complete** screen with a generated run summary.
7. Host taps **New Dungeon** (new seed) or everyone leaves. Rejoin any time with the same code.

## 7. Functional Requirements
- **FR-1** Host creates room, receives a short human-readable code (no IP shown).
- **FR-2** Players join by code + nickname; no account required.
- **FR-3** Host role is exclusive and reclaimable on reconnect via the same code.
- **FR-4** Any player can reconnect (dropped call, app backgrounded) and resume their avatar.
- **FR-5** Dungeon is generated deterministically from a seed so all clients agree on the map.
- **FR-6** Each client renders only tiles within its avatar's reveal radius (fog-of-war).
- **FR-7** Revealed tiles are shared: any tile seen by any player appears on everyone's minimap.
- **FR-8** Relics and an exit are placed by the generator; collecting all relics unlocks the exit.
- **FR-9** Traps are hidden until triggered, then revealed to all.
- **FR-10** Run ends in Win (exit reached) or Collapse (trap budget / timer exhausted).
- **FR-11** Drop-in/out: a disconnected avatar is parked (not removed) and resumes on rejoin.
- **FR-12** Installable PWA (manifest + service worker), works offline after first load.

## 8. Non-Functional Requirements
- **NFR-1** First load < 3s on 4G; playable on low-end Android.
- **NFR-2** Position sync tolerant of 300ms latency; no per-frame lockstep.
- **NFR-3** No PII collected; nickname only; room state auto-expires.
- **NFR-4** Deterministic generation must be identical across all clients for a given seed.
- **NFR-5** Graceful degradation: if realtime drops, show "reconnecting" and keep local render.

## 9. Success Metrics
- Time-to-first-move < 20s for a new player.
- ≥ 80% of runs reach at least one relic.
- Reconnect success rate > 95%.
- "Would play again" (in-session tap) > 70%.

## 10. Risks & Mitigations
- **R1 Coordination overload for strangers** → 15-second auto "how to play" card + gentle first-run hints.
- **R2 Desync between clients** → deterministic seeded generation + server-authoritative seed; positions are the only free state.
- **R3 Realtime cost/limits** → throttle position updates (~10 Hz), send deltas only.
- **R4 Grandma can't move easily** → tap-to-move + optional auto-walk toward a tapped tile.