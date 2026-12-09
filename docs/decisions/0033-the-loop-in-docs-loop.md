---
id: D-0033
title: Work runs as one loop in docs/loop/, one thread per gap, merged on green CI with the proof in the PR; only Kyle's list waits on him
status: accepted
door: two-way
decided: 2026-12-09
decider: agent
confirmation: scripts/gate-guard.mjs, docs/loop/README.md
revisit-when: fletch has a user other than Kyle, a merged change breaks staging twice in a week, or a re-rolled thread keeps failing the same gap
supersedes: D-0012
---
Ruling: a change is one thread's PR with its proof in the body, merged when CI and the gate-guard pass; there are no
parts, ledgers, `pnpm accept`, verifier line or human tick, and every choice not on `docs/loop/KYLE.md` is the agent's,
recorded under Choices made — because fletch has no users and no risk yet, and the old gates spent more runs on
ceremony than on parity (the plan: Kyle asked on 2026-12-09 to drop what slows the loop and adopt how Amp builds,
`docs/research/2026-12-09-amp-practices.md`) — if wrong, staging breaks or parity regresses, and the gate that would
have caught it goes back in as a check, not a step.

## Context

D-0012 put planned work in `F<n>` parts under `docs/plan-v2/`, done at `ACCEPT F<n>: PASS` and a clean verifier, with
four hand-kept ledgers and Kyle's tick for Locked. Amp ships with one thread per task, proof in the PR, push on green
CI, and structural guardrails (protected main, CI that blocks, a commit-to-thread trail) instead of review queues.

## Options

- **Chosen:** the Amp shape with fletch's gates kept as CI, the gates themselves held by `scripts/gate-guard.mjs`.
- Rejected: keep parts and ledgers beside the loop (two processes; the ledgers drifted from the code).
- Rejected: drop the decision records too (they hold the one-way doors Kyle cares about; only their gating went).

## Consequences

The ledgers, prompts, `pnpm accept` and the DCO sign-off step in CI are deleted; the last commit with them is `ab47f01`. A repository ruleset and
auto-merge on main are Kyle's to turn on (`docs/loop/KYLE.md`); until then a PR waits for a merge click.
