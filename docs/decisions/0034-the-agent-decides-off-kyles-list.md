---
id: D-0034
title: Decision records stay, but the agent accepts any record not on Kyle's list, one-way doors included; the kyle field marks his
status: accepted
door: two-way
decided: 2026-12-09
decider: agent
confirmation: scripts/check-decisions.test.mjs
review-by: 2027-03-09
revisit-when: fletch has a user other than Kyle, or an agent-accepted record costs money, leaks data or breaks a published contract
supersedes: D-0007
---
Ruling: a decision others must obey is still one record checked in `pnpm check`, but an agent accepts any record whose
`kyle:` field is empty, one-way doors included, and only a record marked `money`, `credential`, `contract`,
`outside`, `private` or `gate` waits on Kyle (`docs/loop/KYLE.md`); a passed review date warns and never fails, the
log has no size cap, and an inherited one-way door needs no review date — because with no users and no risk yet
"one-way" covered storage schemas and product shapes that are cheap to change today, and waiting on Kyle for those
stalled the loop (D-0033) — if wrong, an agent-accepted record does harm a `kyle:` kind would have caught, and that
kind is added to the list.

## Context

D-0007 (Kyle, 2026-10-22) made an agent only propose a one-way door and failed `pnpm check` on a passed review date.
On 2026-12-09 main went red on dates alone (PR #187), and most open one-way doors were product choices with no owner
data behind them. Kyle asked the same day to drop what slows the loop and keep what guards money, credentials,
published contracts, outsiders and private data.

## Options

- **Chosen:** keep the records and the check; move the line from one-way to Kyle's list.
- Rejected: drop the records (they are how a later session learns why; the check keeps them honest).
- Rejected: keep D-0007 as it is (every storage or product shape would wait on Kyle).

## Consequences

`scripts/check-decisions.mjs` fails an agent-accepted record with a `kyle:` field (`decision-ratify`), on either door.
The DCO sign-off left CI in the same change (D-0033): a commit's thread trailer is the audit trail now.
