---
id: D-0041
title: The person's feed brief, units and ideas are rows in the owner's Person object, written by two person loops
status: accepted
door: one-way
decided: 2026-12-11
decider: agent
confirmation: test/workers/p20-feed-store.test.ts
review-by: 2027-03-11
revisit-when: an edition needs live research, images or stats, the Ideas tab needs a learned policy, or a unit or idea needs a field the four tables cannot hold without a second migration
---
Accepted 2026-12-11 by the agent under D-0034 (no `kyle:` field), in the PR that adds the migration `person.feed`
(`packages/agent/src/feed/store.ts`): four new tables with no owner's feed in them yet.

Proposed 2026-12-11 by the Translate stage of P20 (`docs/plan-v2/contracts/P20-feed-ideas.md`, delta 1). The PR that
adds the migration `person.feed` accepts it under D-0034 (no `kyle:` field) and names its confirming test.

Ruling: a person's feed and ideas live in four tables of the owner's Person Durable Object under one named migration
`person.feed`: `feed_state` (one row: the brief, whether it is the default, the build marker), `feed_units` (title,
kicker, category, body, reason, edition day, origin, loved, times), `ideas` (title, summary, how it works,
category, three ratings (the score is computed on read), status `current`, `picked`, `dismissed` or `retired`, refresh and expiry times)
and `idea_events` (a pick or a dismissal, by idea and category); the units are written by the person loop
`feed-editions` and the ideas by the person loop `ideas`, each with its enable flag and token budget; nothing of
either leaves the deploy; offboarding's purge removes them all — because P20's contract needs a brief the person and
the agent rewrite, units the person loves, discusses and deletes, and ideas the person picks or dismisses, Muse keeps
them in 38 tables of its runtime's database, and a table in the owner's store is a storage schema that is costly to
change once owners have rows in it — if wrong, the four tables, the two loops and the namespaces over them are deleted
as one unit before any owner's unit is written, and the contract's deltas are rewritten against the new store.

## Context

S-P20-01 (2026-12-11, evidence in `fletch-evidence:p20-feed-ideas/`) found that Muse keeps its Feed in 16 `feed.*`
tables (prompts, runs and their steps, units, interactions, a preferences projection and five `fleet_*` tables, two of them
outboxes to a shared "fleet-learning" service) and its Ideas in 22 `ideas.*` tables (ideas, items, tags, sources, quality scores,
deduplication, snapshots and a bandit policy). fletch has a Feed tab with no data and no Ideas tab. P7 delta 6 named a
feed store as a one-way door to propose when the cluster was wanted (Q21); the 2026-12-10 survey proposed it as P20.

## Options

- **Chosen:** four tables in the Person object, the tab computed from the ideas' rows, two person loops.
- Rejected: Muse's 38 tables (run steps, search vectors, snapshots per refresh, the fleet outboxes and the bandit hold
  what no P20 clause grades).
- Rejected: units as files in the person's home (a reaction and an order are a record's).
- Rejected: editions as P7 jobs (a job reports to a chat; a feed announces nothing; P7 delta 6).
- Rejected: a stored snapshot per ideas refresh (the tab is the current rows ranked by code, so nothing goes stale
  between refreshes).

## Consequences

The migration, the store, the loops and the purge land with P20's work item 1; the Feed and Ideas pages read the
same rows (work item 2). A later part that adds research, images or a learned ranking adds columns or a table and
supersedes this record rather than diverging from it.
