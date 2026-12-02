# Contributing — Blind Cartographers

## Filing a bug
Use `.github/ISSUE_TEMPLATE/bug_report.yml`. Include device/browser, mode (solo vs multiplayer), steps, and the room code/seed if relevant.

## Picking up work
1. Check `ROADMAP.md` for a `BC-<n>` ticket with status `todo`.
2. Open an issue from the feature template (or assign the existing one) and move it to `doing`.
3. Branch: `bc-<n>-short-name`.
4. Run `npm test` and `npm run check` before pushing. CI must be green.
5. Open a PR referencing the ticket; check off acceptance criteria.

## Definition of done
- Acceptance criteria met.
- `npm test` green, no new console errors.
- Multiplayer changes verified on two devices/browsers.
- Docs/roadmap updated if behavior changed.

## Deploy
Pushes to `main` auto-deploy to GitHub Pages via `.github/workflows/deploy.yml`. Set `config.js` (Supabase URL + anon key) in the repo before enabling multiplayer in production.