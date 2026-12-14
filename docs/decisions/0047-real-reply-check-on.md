---
id: D-0047
title: The watcher's real reply check is on, at 3 paid turns a commit and 6 a UTC day, set in the watcher's repository config
status: accepted
door: two-way
decided: 2026-12-14
decider: orchestrator
kyle: money
confirmation: scripts/ops-watcher.test.mjs
revisit-when: the check fails on staging's commit for a reason the twin cannot explain, Meta's price for Muse Ember changes, or someone wants more than one paid turn per deploy
---
Ruling: the ops watcher may send one real chat turn on the twin per commit it serves while `UAT_MODEL_TURN` is `on` in
`scripts/ops-watcher/wrangler.jsonc`, at most 3 tries a commit and 6 tries a UTC day (`MAX_ATTEMPTS`, `MAX_PER_DAY` in
`scripts/ops-watcher/reply.mjs`); setting it to `off` stops it and needs no new record — because it is the only check
that proves a real model answers on staging's code — if wrong, set the var to `off` and deploy the watcher.

## Acceptance

Kyle said yes to turning the check on, on 2026-12-14, within the caps the code held then and nothing wider. The
orchestrator set the var on the live watcher and saw the first turn pass at 18:41Z (muse-ember-1.1 via meta, one
attempt). This record carries that yes into the repository, so a deploy of the watcher from its config keeps it.

## What it spends

The caps count turns, not model calls. Each try is one chat turn of `REPLY_TEXT` on the twin, whose chat route is
Muse Ember 1.1 through Meta (D-0044); the other routes (sub-agents, the verifier) run on Workers AI. A one-word reply
is usually one call, but nothing here bounds the calls inside a turn beyond the agent's own limits: up to 8 steps
(`MAX_STEPS_PER_TURN`), a retry on some failed calls (`packages/agent/src/model/adapter.ts`), and whatever the turn
starts. A passing commit is never tried again, and the twin moves only when it is refreshed, so the usual cost is one
turn per refresh.

## What holds it

`scripts/ops-watcher.test.mjs` fails when the config's var is anything but `on` or `off` (so a deploy never drops it
by accident), and when either cap in `reply.mjs` differs from 3 and 6 or from this ruling. Raising a cap therefore
needs a record that supersedes this one, since an accepted ruling is never edited. What holds that is review, not a
check: `scripts/check-decisions.mjs` refuses an accepted money record only when it says `decider: agent`, and none of
the files involved is held by gate-guard. The orchestrator merges, so a raised cap reaches main only through a PR it
reads.

## Turning it off

One line: set `"UAT_MODEL_TURN": "off"` in `scripts/ops-watcher/wrangler.jsonc` and deploy the watcher
(`docs/runbooks/ops-watcher.md`, steps 5 and 9). Nothing else changes, and the tests pass. To stop it at once, also set
the var to `off` on the deployed Worker in the dashboard; that lasts until the next deploy, which then reads the
config.
