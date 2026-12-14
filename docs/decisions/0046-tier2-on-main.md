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

The workflow enforces a ceiling per UTC day: at most `MAX_SMOKES_PER_DAY` (4) smokes of 1 task x 3 trials, and one
nightly of at most `MAX_NIGHTLY_TASKS` (12) tier-2 tasks x 3 trials, which is D-0015's per-run cap. So a day spends at
most 16 tasks, 48 trials. Its first job counts that day's smokes and nightlies from the workflow's own runs before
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

The workflow's text exactly as it was checked, not tests of chosen lines. Three rounds of review each found a new
one-line edit (a job `name:`, a matrix on the smoke, a literal cluster list, a dropped `pipefail`) that raised spend
with every behaviour test green, so no set of those tests is claimed to catch every edit. What holds:

- `.github/workflows/tier2.yml` is a gate (`scripts/gate-guard.mjs`), so no edit to it merges without the
  `gate-change` label. gate-guard checks only that the label is there. That the label goes on only after another
  thread has checked that exact change is Kyle's rule ("Merge after second check"), kept by the loop: every agent acts
  under one GitHub login, so no code here tells a checker from an author.
- `scripts/tier2-workflow.test.mjs` pins the workflow's sha256 and is itself a gate, so an edit to the workflow also
  fails the tests until the pin moves in the same pull request, and the pin cannot be dropped without the label.
- `pnpm evals` is pinned there to `scripts/evals.ts`, and package.json may hold no `preevals` or `postevals` script,
  which pnpm would run with it. `scripts/evals.ts` is frozen with the runner (`scripts/evals/runner.ts`: three trials a
  task, the tier-2 tasks of the named cluster or id only), so neither changes without the label.
- Existing tasks under `test/evals/` are frozen. An added task file is allowed without the label, and the test holds
  what it can add to a run: no task id may be defined twice, so the smoke selects exactly one task, and the workflow's
  count of each cluster must equal the runner's selection, so the nightly's 12 count it.

Not held here, each a change that merges without the label and that only review stands in front of; D-0015's monthly
alerts and its 25 USD stop by hand are the backstop for all of them:

- How many model calls one trial makes: the agent's code and the task's graders and steps.
- Code that runs in every `pnpm evals` call outside the frozen files: `scripts/evals/slot.ts` and what it imports
  (the preview plan and pool scripts, the software passkey), and any added file under `test/evals/`, which the runner
  imports, so its top-level code runs even when it defines no task.
- pnpm's own configuration (`pnpm-workspace.yaml`, an `.npmrc`), which can change how `pnpm evals` runs.
- Another branch's copy of the workflow. "Only this repository's own push to main" and the caps hold for main's copy;
  a dispatch of an edited copy on another branch reads the same repository secrets, as D-0015 already says of any
  branch's workflow.

The other tests in that file show that the checked text keeps the caps on every path they try; they are evidence for
the checker, not the guard.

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
