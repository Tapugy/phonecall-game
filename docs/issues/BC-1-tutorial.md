# BC-1 — First-run interactive tutorial

**Priority:** P0 · **Milestone:** A · **Status:** todo

## Problem
A brand-new player opens the game and does not understand the core twist: *you can only see the tiles around you, so you must talk to map the dungeon.* There is no onboarding, so the game does not read as a game.

## Proposal
A 20–30 second interactive tutorial that plays over a tiny fixed dungeon:
1. "This is you." (highlight avatar)
2. "You can only see a few tiles. The rest is dark." (animate fog)
3. "Tap a tile / use arrows to move." (guided move)
4. "See something? Say it out loud to your team." (show a relic + minimap filling)
5. "Grab all relics, then reach the green exit." (highlight exit)
6. "You're ready." → drop into Practice or Lobby.

## Acceptance criteria
- [ ] Tutorial auto-shows on first launch only (flag in localStorage).
- [ ] Skippable; "Show tutorial" available in menu.
- [ ] Completes in <30s; no reading walls of text.
- [ ] Works in solo mode with no room code.
- [ ] `npm test` green.