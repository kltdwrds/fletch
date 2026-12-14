---
id: D-0046
title: Tier-2 evals also run on main, a smoke after each deploy of main and every cluster nightly, off until Kyle sets the repository variable TIER2 to on
status: proposed
door: one-way
decided: 2026-12-14
decider: agent
kyle: money
confirmation: scripts/tier2-workflow.test.mjs
revisit-when: the smoke's verdicts on the same commit disagree from run to run, a branch session waits on CI for a slot more than once a week, or the month's spend on the pool passes D-0015's cap
---
Ruling: `.github/workflows/tier2.yml` runs `pnpm evals` on main with D-0015's repository secrets and slot pool: the
smoke task `T-P11-16` after each successful `deploy-staging` run of a push to main in this repository, and every
cluster's tier-2 tasks nightly, never a gate — because green CI and a proven deploy do not show that a real model
still finishes a turn on main's code — if wrong, set `TIER2` to anything but `on` and main goes back to dispatch only.

## Context

D-0015 (accepted) runs tier 2 by dispatch and on a PR touching the agent. Nothing runs it on main after a merge, so a
change that breaks a real model turn while passing every hermetic test is found by whoever next dispatches a run.
This record adds main and leaves D-0015's ruling, secrets and spend cap as they are.

## What starts a run, and what it may play

- **Kyle's switch:** nothing past the first job runs unless the repository variable `TIER2` is exactly `on`. The
  slot secrets alone do not turn it on: `evals.yml` reads the same three, so the day they are set for it, main's
  runs would otherwise start too.
- **Only this repository's own deploy of main:** a `workflow_run` counts only when the run succeeded, its event was
  `push`, its branch `main` and its head repository this one.
- **Only main's commits:** every run, a dispatch or the schedule included, first checks that the commit it will play
  is on `origin/main`, and refuses before any install when it is not.

## The spend

The smoke is 1 task x 3 trials per green deploy of main. The nightly is every tier-2 task x 3 trials once a day, one
cluster at a time. D-0015's spend alerts cover both, and nothing caps them automatically.

## Slots

The pool's two branch slots are shared with branch sessions and `evals.yml`. One smoke and one nightly cluster run
at a time, so main holds at most two. A job that finds no slot free for 20 minutes (30 for a cluster) ends green and
says so: busy is not a failure, and files no issue.

## Results and failures

A red smoke or cluster opens or updates one `trunk-watch` issue per failed step (`scripts/trunk-watch-issue.mjs`),
from a job holding `issues: write` and no secret. The nightly's results files go up as an artifact per cluster, for
an orb to commit as it commits `evals.yml`'s (`docs/runbooks/evals.md`).

## Options

- **Chosen:** a repository variable as the switch, provenance and on-main checks in the first job, artifacts for the
  results.
- Rejected: the `tier2` environment limited to main (the first draft of #209). D-0015 chose repository secrets, and a
  job naming an environment still sees them, so the environment switched nothing off.
- Rejected: a results PR from the workflow's own token. A PR opened by `GITHUB_TOKEN` starts no checks, so it could
  never merge on green CI.
- Rejected: failing a run that found no slot free. That reads as a broken main when the pool was only busy.

## Consequences

Kyle turns it on with `gh variable set TIER2 --body on` once D-0015's secrets are set, and off with any other value.
`docs/loop/KYLE.md` lists the switch until he sets it.
