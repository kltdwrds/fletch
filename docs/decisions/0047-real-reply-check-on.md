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
Ruling: the ops watcher sends one real chat turn on the twin per commit it serves, with `UAT_MODEL_TURN` set to `on` in
`scripts/ops-watcher/wrangler.jsonc`, at most 3 tries a commit and 6 tries a UTC day (`MAX_ATTEMPTS`, `MAX_PER_DAY` in
`scripts/ops-watcher/reply.mjs`) — because it is the only check that proves a real model answers on staging's code —
if wrong, set the var to anything but `on` in that config and deploy the watcher.

## Acceptance

Kyle said yes to turning the check on, on 2026-12-14, within the caps the code held then and nothing wider. The
orchestrator set the var on the live watcher and saw the first turn pass at 18:41Z (muse-ember-1.1 via meta, one
attempt). This record carries that yes into the repository, so a deploy of the watcher from its config keeps it.

## What it spends

Each try is one chat turn of `REPLY_TEXT` on Muse Ember 1.1 through Meta (D-0044). A turn is usually one model call,
but the agent's loop allows up to 8 (`MAX_STEPS_PER_TURN`), so the most a day can spend is 6 turns of at most 8 calls.
A passing commit is never tried again, and the twin moves only when it is refreshed, so the usual cost is one turn per
refresh.

## What holds it

`scripts/ops-watcher.test.mjs` fails when the config stops saying `on` and when either cap in `reply.mjs` differs
from the numbers in this ruling. Raising a cap therefore changes this ruling, which an agent cannot accept on its own:
a record touching money is accepted only by Kyle, or by the orchestrator on his word (`scripts/check-decisions.mjs`).

## Turning it off

Set the var to `off` in the config, change this record to say so (or supersede it), and deploy the watcher
(`docs/runbooks/ops-watcher.md`, step 9). To stop it at once, also set the var to `off` on the deployed Worker in the
dashboard; that lasts only until the next deploy from the config.
