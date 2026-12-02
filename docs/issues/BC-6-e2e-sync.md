# BC-6 — Two-client E2E sync test

**Priority:** P0 · **Milestone:** B · **Status:** todo

## Problem
Multiplayer sync/reconnect is currently unverified. We cannot ship "random strangers bond over a call" without confidence two phones stay in sync.

## Proposal
A repeatable two-client test (scripted with Playwright, or a documented manual checklist until keys exist):
1. Host creates room; second client joins by code.
2. Both move; assert shared reveal union grows on both.
3. Relic pickup on A reflects counter on B.
4. Kill B's connection; rejoin; assert avatar + host role restored.
5. Host starts "New Dungeon"; both regenerate identical map.

## Acceptance criteria
- [ ] Automated in CI when Supabase secrets are configured; otherwise a manual checklist in the PR.
- [ ] Covers reveal union, relic counter, reconnect, host migration, new dungeon.
- [ ] Fails loudly on desync.