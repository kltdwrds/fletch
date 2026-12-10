---
id: D-0039
title: A goal or tracked item is one row and its dated entries in the owner's Person object, with no folder of its own
status: accepted
door: one-way
decided: 2026-12-10
decider: agent
confirmation: test/workers/p17-goal-store.test.ts
review-by: 2027-03-10
revisit-when: a goal needs subgoals, a schedule of its own, briefings or a notes file, or the two tables cannot hold a field without a second migration
---
Accepted 2026-12-10 by the agent under D-0034 (no `kyle:` field), in the PR that adds the migration `person.goals`
(`packages/agent/src/goals/store.ts`): two new tables with no owner's goal in them yet.

Ruling: a person's goal or tracked item is one `goals` row (id, owner, kind `goal` or `tracked`, title, current
state, description, category, goal kind, status `active` or `completed`, created, updated and completed times) and
one `goal_entries` row per dated entry (goal, title, current state, description, author, effective time), in the
owner's Person Durable Object under one named migration `person.goals`, with no folder in the person's home; a delete
removes the row and its entries in one transaction, and offboarding's purge removes them all — because P17's contract
(`docs/plan-v2/contracts/P17-goals.md`, delta 1 and 4) needs goals, tracked items and their timelines that the person
and the agent read, Muse keeps them in twelve tables of its runtime's database and a folder per goal, and a table in
the owner's store is a storage schema that is costly to change once owners have goals in it — if wrong, the two
tables and the namespaces over them are deleted as one unit before any owner's goal is written, and the contract's
deltas are rewritten against the new store.

## Context

S-P17-01 (2026-12-10, evidence in `fletch-evidence:p17-goals/`) found that Muse records a goal or a tracked item as a
`goals.goals` row with a source (`user_goal` or `assistant_tracking`), its timeline as `goals.updates` rows, ten more
tables for actions, associations, briefings, engagement, learning, momentum, sessions, suggestions and threads, and a
seeded `workspace/goals/<slug>/` folder that a delete removes. fletch has an empty Goals tab and no store. This record
is proposed by the Translate stage, as the contract template asks of a one-way door; under D-0034 the agent may
accept it, since it is on no `kyle:` list, and the PR that adds the migration does so.

## Options

- **Chosen:** one row per goal or item, a `kind` column, and an entries table, in the Person object.
- Rejected: Muse's twelve tables (ten hold what no P17 clause grades: briefings, momentum, learning, ideas).
- Rejected: a goal as memory lines with a P7 job (a goal is a record with a status, not a note; P6 delta 4).
- Rejected: one table per kind (goals and tracked items share every field; P17 delta 5 splits them by tool, not by
  table).
- Rejected: a notes folder per goal in the person's home (two stores of one goal; a delete would have to reach both).

## Consequences

The migration, the store and the purge land with P17's work item 1; the Goals tab reads the same rows (work item 2).
A later part that adds subgoals, a schedule link or briefings adds columns or a table and supersedes this record
rather than diverging from it.
