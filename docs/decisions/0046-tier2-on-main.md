---
id: D-0046
title: Tier-2 evals also run on main, a smoke after each deploy of main and a 12-task nightly, at most 4 smokes and 1 nightly a UTC day, off until Kyle sets tier 2's own slot token
status: proposed
door: one-way
decided: 2026-12-14
decider: agent
kyle: money, credential
confirmation: scripts/tier2-workflow.test.mjs
revisit-when: the smoke's verdicts on the same commit disagree from run to run, a branch session waits on CI for a slot more than once a week, or the month's spend on the pool passes D-0015's cap
---
Ruling: `.github/workflows/tier2.yml` runs `pnpm evals` on main with D-0015's repository secrets and slot pool: the
smoke task `T-P11-16` after each successful `deploy-staging` run of a push to main in this repository, at most 4 a
UTC day, and one nightly of at most 12 tier-2 tasks, never a gate — because green CI and a proven deploy do not show
that a real model still finishes a turn on main's code — if wrong, delete the secret `FLETCH_TIER2_CLOUDFLARE_API_TOKEN`
and main goes back to dispatch only.

## Context

D-0015 (accepted) runs tier 2 by dispatch and on a PR touching the agent. Nothing runs it on main after a merge, so a
change that breaks a real model turn while passing every hermetic test is found by whoever next dispatches a run.
This record adds main and leaves D-0015's ruling, secrets and spend cap as they are.

## What starts a run, and what it may play

- **Kyle's switch:** nothing past the first job runs without the repository secret
  `FLETCH_TIER2_CLOUDFLARE_API_TOKEN`, a copy of the slot token (D-0008) for this workflow alone. Every agent acts on
  GitHub as Kyle's login, so a variable or label could not tell him apart. A Cloudflare token tells him apart only
  partly: agents are given none (AGENTS.md, In an orb), but `evals.yml` hands the same slot token, as
  `FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN`, to a same-repository PR's own code once Kyle sets it (D-0015). An agent with
  write access could print it from its own PR's run and set it here. So the switch tells Kyle from an agent only while
  no agent lifts the slot token out of a PR run on purpose; closing that path would mean taking the token from
  `evals.yml`'s PR runs, which D-0015 chose to give it. Setting the secret to anything but a valid slot token deploys
  nothing and calls no model. `evals.yml`'s token does not turn this on. Deleting the secret turns it off.
- **Only this repository's own deploy of main:** a `workflow_run` counts only when the run succeeded, its event was
  `push`, its branch `main` and its head repository this one.
- **Only main's commits:** every run, a dispatch or the schedule included, first checks that the commit it will play
  is on `origin/main`, and refuses before any install when it is not.

## The spend, and what enforces it

The workflow counts a ceiling per UTC day: at most `MAX_SMOKES_PER_DAY` (4) smokes of 1 task, and one nightly of at
most `MAX_NIGHTLY_TASKS` (12) tier-2 tasks, which is D-0015's per-run cap, each task played three times as the frozen
runner is written. So the runs that start on one UTC day play at most 16 tasks, 48 trials, as the code below is held;
a nightly that starts before midnight can finish after it. Its first job counts that day's smokes and nightlies from the workflow's own runs before
anything else starts, and stops the run when the cap is used or the count cannot be read. It reads every page of the
last two days' runs and every attempt's jobs, and puts each run on the UTC day its first smoke or nightly job started,
so a run made before midnight that plays after it counts on the day it played. A dispatch counts against the same
caps. A re-run spends nothing: only a run's first attempt plays (`github.run_attempt`). "Re-run all jobs" on any run,
of any age, stops at the first job, and "Re-run failed jobs" skips each playing job, which checks the attempt itself;
a red run is retried by a new dispatch, which the cap counts. One smoke and one
nightly run at a time across runs (one concurrency group per kind, never cancelling a running one), so two runs
cannot both read "under the cap". The nightly plays clusters in turn, starting one further each day, as many as fit in 12 tasks, so a
task added under `test/evals/` lengthens the cycle, not the night. Raising either number is a change to the gated
workflow. D-0015's monthly alerts and its 25 USD stop by hand cover this workflow too: disable `tier2` with `evals`.

## What holds the limits

Two things hold them: gate-guard, and one test. Neither side below is a list of files or of gate-guard's rules; the
files named are examples, and gate-guard's code is what decides which changes it fails.

**Held:**

- Whatever change `scripts/gate-guard.mjs` fails without the `gate-change` label does not merge without it. Among
  those changes: any change to `.github/workflows/tier2.yml` or `scripts/tier2-workflow.test.mjs`, and any
  modification or deletion of the runner, its command line, the task cores or an existing task file. This holds while
  nobody uses the ruleset's owner bypass, which can merge over a red gate-guard. Nothing in gate-guard checks that a
  second check happened. That the label goes on after a second check by
  another thread is Kyle's rule ("Merge after second check"), kept by the loop: every agent acts under one GitHub
  login, so no code here tells a checker from an author. What a gate holds is the text in the repository, not what
  runs: other code in a job can change the checkout before it runs.
- What `scripts/tier2-workflow.test.mjs` asserts, in the environment it runs in (a checkout of the repository, with
  `PATH` and `HOME` only and no secret): the workflow's text has the sha256 it pins, so an edit to the workflow fails
  the tests until the pin moves in the same pull request; package.json's `evals` script is
  `node --conditions=development scripts/evals.ts`, with no `preevals` or `postevals` script; loading every task file
  defines no task id twice and selects exactly one task for `T-P11-16`; for every cluster, the workflow's task count
  equals the runner's selection.

**Not held here:** any change to code the playing jobs run, with the slot's secrets in reach, that gate-guard lets
merge without the label, and anything that behaves differently in a job's environment than in the test's. No gate here holds it, and
some of it can change with no change to this repository at all. It can change what a run plays or how many model calls
it makes. Examples: a dependency's install scripts, `pnpm preview` and the scripts it imports,
`scripts/evals/slot.ts` and those of its imports gate-guard lets change without the label, files added under `test/evals/` (their top-level code runs on import, and can
do something else when the slot's variables are set), pnpm's configuration, `scripts/trunk-watch-issue.mjs`, the
actions the jobs use (a tag can move upstream), and the agent's own code, which decides how many model calls one trial
makes. Also not held: another branch's copy of the workflow, which reads the same repository secrets, as D-0015 already
says of any branch's workflow. The backstop for all of it is D-0015's monthly alerts and its 25 USD stop by hand.

The test's other cases show that the checked text keeps the caps on every path they try; they are evidence for the
checker, not the guard.

## Slots

The pool's two branch slots are shared with branch sessions and `evals.yml`. One smoke and one nightly cluster run
at a time, so main holds at most two, and a nightly holds one for at most 12 tasks. A job that finds no slot free for 20 minutes (30 for a cluster) ends green and
says so: busy is not a failure, and files no issue.

## Results and failures

A red smoke or cluster opens or updates one `trunk-watch` issue per failed step (`scripts/trunk-watch-issue.mjs`),
from a job holding `issues: write` and no secret. The nightly's results files go up as an artifact per cluster, for
an orb to commit as it commits `evals.yml`'s (`docs/runbooks/evals.md`).

## Options

- **Chosen:** tier 2's own slot token as the switch, daily caps counted in the first job, provenance and on-main
  checks there too, and artifacts for the results (the smoke's included).
- Rejected: a repository variable as the switch (the first rework). Any token with write access, every agent's
  included, can set one.
- Rejected: the `tier2` environment limited to main (the first draft of #209). D-0015 chose repository secrets, and a
  job naming an environment still sees them, so the environment switched nothing off.
- Rejected: a results PR from the workflow's own token. A PR opened by `GITHUB_TOKEN` starts no checks, so it could
  never merge on green CI.
- Rejected: failing a run that found no slot free. That reads as a broken main when the pool was only busy.

## Consequences

Kyle turns it on by setting `FLETCH_TIER2_CLOUDFLARE_API_TOKEN` to a copy of the slot token
(`gh secret set FLETCH_TIER2_CLOUDFLARE_API_TOKEN`, pasting it on stdin), once `CLOUDFLARE_ACCOUNT_ID` and
`FLETCH_PREVIEW_SUBDOMAIN` are set, and off with `gh secret delete FLETCH_TIER2_CLOUDFLARE_API_TOKEN`.
`docs/loop/KYLE.md` lists the switch until he sets it.
