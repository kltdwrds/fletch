---
id: D-0037
title: An app's store is one JSON document of named tables per app in its owner's Person SQLite, changed only by the actions its version declares, run on the Worker Loader
status: accepted
door: one-way
decided: 2026-12-09
decider: agent
confirmation: test/workers/p4-apps.test.ts
review-by: 2027-03-09
revisit-when: an app needs a query over its store larger than one JSON document holds, or a store over 48 KB
---
Accepted 2026-12-09 by the agent under D-0034 (no `kyle:` field), in the PR that adds the migrations
`person.artifact-apps` and `person.artifact-version-app` (`packages/agent/src/migrations/catalog.ts`): two new tables and
one nullable column, with no owner's app in them yet.

Ruling: D-0036's "SQLite store of its own" for a `web_fullstack` app is one `artifact_stores` row per app in the owner's
Person SQLite holding a JSON object of named tables (at most 48 KB, so an action's store and result fit Code Mode's
64 KB result), and one `artifact_calls` row per action call
(action, actor, time and outcome, no arguments); an app version's declared actions and their code sit on its
`artifact_versions` row; an action runs as a Code Mode Dynamic Worker on the Worker Loader (`code/run.ts`), handed the
action's arguments and a copy of the store, and the store it hands back is kept only for an action declared as
writing; a deploy without `LOADER` builds no app and runs no action (`HOST_CODE_UNAVAILABLE`, D-0001, D-0021) —
because the app's code then holds no SQL handle and reaches nothing of the person's but its own document, which is
what D-0036 rejected the person's own tables for, and a Durable Object per app or a SQLite database per app would add a
binding and a namespace for stores that hold a few rows — if wrong, the two tables and the column are dropped before
any owner's app is written, and D-0036's store is built as its own object.

## Context

P4's contract (`docs/plan-v2/contracts/P4-artifacts-library.md`, delta 9, B-P4-12) asks that an app's saved state
change only through the actions it declares, each call recorded, the store kept across a restore (B-P4-09) and moved to
the trash with the app (delta 8). Muse keeps an app's data in the app's own `app.db` with a table per kind of row
(S-P4-01, `answers/step-9.md`).

## Options

- **Chosen:** a JSON document of named tables per app, in the Person object, run through Code Mode.
- Rejected: a SQLite database per app in its own Durable Object (a new namespace and migration for a few rows; the
  trash and purge would cross objects).
- Rejected: SQL handed to the app's code over the person's object (the code could reach tables it did not declare).
- Rejected: actions run in the Person object itself (model-written code in the object that holds the person's data).

## Consequences

The store moves with the record: a restore leaves it as it is, a later version keeps it (its first declared store is
used only once), offboarding's purge removes both tables, and the trash (P4 work item 7) moves it with its app.
