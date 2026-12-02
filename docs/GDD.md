# GDD — Blind Cartographers

## 1. High Concept
A top-down co-op dungeon crawler where **information is the resource**. You cannot see the dungeon — only the few tiles around you. The team reconstructs the map by talking. Procedurally generated every run. 2–8 players, each on their own phone, coordinated by voice.

## 2. Pillars
1. **Talk to see.** Progress comes from describing what you see, not from reflexes.
2. **No one is useless.** Every avatar reveals unique information; a first-timer matters instantly.
3. **One more run.** Seeds make each dungeon new; runs are short and self-contained.

## 3. Camera & Visibility (the core twist)
- Each phone renders a **fog-of-war** view centered on the local avatar.
- Reveal radius: small (e.g. 2–3 tiles) with soft edges. Line-of-sight blocked by walls.
- **Shared knowledge layer:** every tile *anyone* has seen is drawn (dimmed) on the local view and fully lit on the **shared minimap**. The minimap is the team's collective memory and the visual proof of cooperation.
- You never see another player's screen; you infer their surroundings from their words.

## 4. Map & Generation
- Grid-based dungeon, e.g. 48×48 tiles, generated from a **seed** (string).
- Generator: rooms + corridors (BSP or random-walk), then sprinkle:
  - **Relics** (N = 3 + playerCount, capped) in dead-ends / far rooms.
  - **Exit** in the room farthest from spawn.
  - **Traps** hidden on some floor tiles (revealed on trigger).
  - **Water/pits** as impassable or slow terrain for description flavor.
- Determinism: `seed + runIndex` → identical map on all clients. Only positions/reveals are synced.
- **Seeding:** host's room code + run counter becomes the seed. "New Dungeon" increments the counter.

## 5. Entities
- **Avatar:** position, reveal radius, alive/parked. One per player.
- **Relic:** collectible; increments team counter; plays a shared chime + flash.
- **Exit:** locked until all relics collected; entering wins.
- **Trap:** hidden; on trigger, revealed to all, increments collapse meter.
- **Minimap:** derived from union of all players' revealed sets.

## 6. Loop (per run, 3–8 min)
1. **Spawn** (all players placed in/near start room).
2. **Explore & describe** — players move, reveal, talk.
3. **Find relics** — split up or regroup; call out locations.
4. **Unlock exit** — all relics → exit opens (announced to all).
5. **Escape** — converge on exit; win. Or collapse meter fills → run ends.
6. **Summary** — tiles mapped %, relics, time; "New Dungeon" or "Leave".

## 7. Controls (grandma-friendly)
- **Tap a tile** to path-step toward it (auto-walk optional).
- **On-screen D-pad** as alternative (large hit targets).
- **Ping button:** drops a visible ping on your minimap for others ("look here").
- No text typing during play; no inventory management.

## 8. Feedback & Juice
- Reveal animation (tile fades in), soft footstep blips.
- Relic: bright flash + rising chime heard as "we got one."
- Trap: red vignette + low thud; collapse meter ticks up.
- Exit unlock: temple-glow pulse across the minimap.
- Run complete: confetti-of-tiles + stats card.

## 9. Win/Lose
- **Win:** all relics + any avatar reaches exit.
- **Lose (Collapse):** trap budget exhausted OR run timer (e.g. 8 min) hits 0.
- No individual death; the *team* state is what matters (keeps it blame-free for strangers).

## 10. Drop-in / Drop-out
- Disconnect → avatar **parked** (dimmed, still reveals nothing new).
- Rejoin with same code → avatar resumes at last position.
- New player mid-run → spawns at start room, gets a fresh reveal patch.
- Host leaves → room persists; host role reclaimable by rejoining with code.

## 11. Session Shape
- Lobby (roster, code) → Run (3–8 min) → Summary → repeat.
- Designed to be picked up and dropped: no meta-progression, no commitment.

## 12. Content Plan (v1)
- 1 dungeon theme (pixel stone), 1 trap type, 1 relic type, 1 exit.
- Future: themes (cave/temple/ice), more trap types, daily seed.