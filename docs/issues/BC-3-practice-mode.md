# BC-3 — Instant solo "Practice" from home screen

**Priority:** P0 · **Milestone:** A · **Status:** todo

## Problem
The home screen only offers Create/Join with a code. A single curious player (or grandma testing alone) has no one-click way to just *see the game*. This is the biggest "pick it up" barrier.

## Proposal
Add a primary **Practice** button on the home screen that starts a solo run immediately with a random seed and a single-player-friendly relic count. No code, no lobby.

## Acceptance criteria
- [ ] "Practice" starts a run in one tap, no nickname required (defaults to "You").
- [ ] Practice uses solo fallback (works with blank `config.js`).
- [ ] Clear "Back" / "Exit" from practice.
- [ ] Home screen hierarchy: Practice (primary) · Create · Join.
- [ ] `npm test` green.