---
id: D-0036
title: A built artifact is a record and its versions in the owner's Person object, its files in R2, an app's data in a store of its own, and a generated audio piece the same record through P13's row
status: accepted
door: one-way
decided: 2026-12-09
decider: agent
confirmation: test/workers/p4-artifact-record.test.ts
review-by: 2027-03-09
revisit-when: an artifact needs a field the record cannot hold without a second migration
---
Accepted 2026-12-09 by the agent under D-0034 (no `kyle:` field), in the PR that adds the migration `person.artifacts`
(`packages/agent/src/artifacts/store.ts`): two new tables and an R2 prefix with no owner's artifact in them yet.

Ruling: a web artifact is one `artifacts` row (id, owner, slug, name, kind `web_static` or `web_fullstack`, pinned,
live version, created_at, updated_at, removed_at) and one `artifact_versions` row per version (artifact, n, request,
build, verified_at, bytes key) in the owner's Person Durable Object, under one named migration; a version's files sit
in R2 under the person's key; a `web_fullstack` app's data is a SQLite store of its own, reached only through the
actions it declares, with one call record per action call in that store; a deleted artifact moves to D-0028's trash
with its versions, store and call records, for the same 30 days; and a generated audio piece is an artifact through
P13's `audio_items` row, of kind `audio` or `episode`, read by the same listing and removed by P13's own removal until a
PR moves it under D-0028's trash (D-0026) — because P4's contract
(`docs/plan-v2/contracts/P4-artifacts-library.md`, delta 1, 8 and 12) needs versions the person and the agent can
read, which Muse keeps only inside its runtime, and a table, an R2 prefix and a per-artifact store are a storage
schema that is costly to change once owners have artifacts in it — if wrong, the tables, the prefix and the store are
deleted as one unit before any owner's artifact is written, and the contract's deltas are rewritten against the new
record.

## Context

S-P4-01 (2026-12-09, evidence in `fletch-evidence:p4-artifacts-library/`) found that Muse keeps an artifact's
versions only in what `artifact.status` returns, with no versions table and no audit table in its database, an owner
field that is empty, and an app's data in the app's own `app.db`. fletch today has no artifact record: a page is an
`.html` file with D-0028's file versions and trash. This record is proposed by the Translate stage, as the contract
template asks of a one-way door; under D-0034 the agent may accept it, since it is on no `kyle:` list, and the PR that
adds the migration does so.

## Options

- **Chosen:** record and version rows in the Person object, files in R2, a store per app.
- Rejected: a page as a file in the person's home with D-0028's versions (no kind, no build, no unit for an app's
  data).
- Rejected: versions held only by the builder's runtime, as Muse's (no row the person or the agent reads).
- Rejected: an app's data in the person's own tables (an app could reach what it did not declare).
- Rejected: copying `audio_items` rows into `artifacts` (two writers for one piece).

## Consequences

The ruling lands in parts, each with the P4 work item that first needs it (the contract's Scorecard section):

- **Now, with the acceptance (work item 1):** the migration `person.artifacts` (`artifacts` and `artifact_versions`),
  the R2 prefix `artifacts/` under each home key, and offboarding's purge of both.
- **With apps (work item 5):** the per-app SQLite store and its call records, reached only through declared actions,
  in the shape D-0037 gives them.
- **With delete (work item 7):** an artifact, its versions, its store, its call records and its refresh schedules
  move to D-0028's trash together: the record's `removed_at` marks it, and the rest stays keyed to it, untouched, for
  `TRASH_DAYS`. Emptying the trash, or its 30 days ending, purges the versions' bytes and every row keyed to the
  artifact and removes its refresh jobs; the `artifacts` row stays as a tombstone with no name or content (migration
  `person.artifact-purged`), so its address says it was deleted.
- **With P13's removal moved under D-0028:** an audio piece's removal follows the same trash. Until then it is P13's
  own (no expiry).

A later part that cannot follow this ruling as written supersedes this record rather than diverging from it.
