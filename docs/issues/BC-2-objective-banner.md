# BC-2 — Self-explanatory HUD / objective banner

**Priority:** P0 · **Milestone:** A · **Status:** todo

## Problem
During a run the HUD shows relics/collapse/timer but never tells the player *what to do right now*. New players (and grandma) do not know the goal or the next step.

## Proposal
A one-line objective banner that updates with state:
- Start: "Find the relics. You can only see nearby tiles — describe them!"
- First relic: "Nice! 1 down. Where are the others?"
- All relics: "Exit is open! Find the green tile and step on it."
- Low collapse: "Careful — traps are piling up!"

## Acceptance criteria
- [ ] Banner text derived from game state, updates live.
- [ ] Large, high-contrast, non-blocking (top of screen).
- [ ] No banner in the first 2s of the tutorial (tutorial owns the screen).
- [ ] `npm test` green.