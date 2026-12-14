---
id: D-0015
title: Tier-2 evals run from GitHub Actions on a leased slot, by dispatch and on a PR touching the agent, with the slot token as repository secrets and a Meta spend cap
status: accepted
door: one-way
decided: 2026-12-14
decider: orchestrator
kyle: money, credential
confirmation: scripts/evals-scope.test.mjs, test/m0/f19-evals.test.ts
revisit-when: verdicts on the same commit and model disagree from run to run, previews move to an account of their own (Q3), a slot's chat model needs a key the gateway cannot hold, or the month's Meta spend on the pool passes the cap below
---
Ruling: the workflow `.github/workflows/evals.yml` runs `pnpm evals` on a preview slot it leases with the pool's
token: on `workflow_dispatch` for any cluster or task ids, and on a PR whose diff touches `packages/agent/` for the
clusters whose contract names a changed folder (at most 12 tier-2 tasks, else the smoke task `T-P11-16`). It posts
the table as one PR comment and its results files as an artifact, never a gate (O2) — because tier 2 needs the real
model and a real slot, which only a key in CI can give unattended — if wrong, the runner still runs from a worktree's
own lease (`docs/runbooks/evals.md`).

## Acceptance

Kyle, 2026-12-14, asked how real-model checks run now and from here on: "Always orbs". The orchestrator records that
as his acceptance of this direction (tier 2 runs unattended from GitHub Actions, started by an orb, not from his Mac)
and set the record accepted on it; it stays on his list to confirm (`docs/decisions/README.md`).

## The key's scope

- **The slot token**, `fletch-preview-slots` (D-0008): Individual Workers Editor on exactly the pool's Workers,
  nothing else. CI holds a copy made for it as the repository secret `FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN`, with the
  pool's account and subdomain as `CLOUDFLARE_ACCOUNT_ID` and `FLETCH_PREVIEW_SUBDOMAIN`. It can deploy a slot and
  read a slot's lease; it cannot touch production's Workers, buckets, indexes or the account's billing (D-0008's
  measured gap stands: a Worker it deploys may bind another resource, so the workflow deploys only through
  `pnpm preview up`, which binds the slot's own). The token is Editor on slot 1 (staging) too; `pnpm preview up`
  refuses slot 1 by code.
- **Repository secrets, not an environment:** a PR's run needs them, and an environment limited to main does not serve
  a PR's ref. A fork's PR never sees repository secrets, so its run says so in a notice and plays nothing. Any workflow
  on a branch of this repository can read them; only people with write access push branches here.
- **No model key.** A slot's chat is Muse Ember 1.1 on Meta's Model API through the account's AI Gateway `qyvr`
  (D-0044), whose Meta key lives on the gateway, not in the agent or in CI; with `CHAT_PROVIDER=workers-ai` it is
  DeepSeek V4.1 Flash over the slot's `AI` binding (D-0048). Either way there is no provider key for CI to hold.
- **Permissions:** the jobs holding the secrets have `contents: read` alone; the one job that writes (the PR comment,
  `pull-requests: write`) holds no secret.

## The spend cap

- **Per run:** a PR plays at most 12 tier-2 tasks, 3 trials each, 4 minutes per turn (`TURN_TIMEOUT_MS`); a dispatch
  plays what it names, one job of at most 320 minutes. The runner stops a task at its first infra trial.
- **The model:** chat on Ember costs $0.07 a million input tokens, $0.002 cached input and $0.35 output (D-0044),
  billed by Meta to the key on the gateway; every other route (job, sub-agent, verifier, caption) stays on Workers AI,
  billed to the pool's account. Each call's cost is a Ledger row on the slot (`/app/usage.json`).
- **Per month:** a Meta billing alert on the gateway's key at 10 USD and a Workers AI usage notification on the pool's
  account at 10 USD; above 25 USD on either, the workflow is disabled by hand (`gh workflow disable evals`). Neither
  alert is set by this record: setting them is Kyle's (money, credential).
- **Concurrency:** one run per PR, the newest push cancelling the older (its slot freed by its own last step); the
  pool's two branch slots bound how many runs play at once, shared with `tier2.yml` and branch sessions. A run that
  finds no slot free for 20 minutes ends green, saying so, never failing.

## Results tie to code

Each run in a results file (D-0014) records the commit the slot was deployed from and the chat model it called, as
the slot's `/health` names them (`deploy`, `chat`), and how many graded trials passed of how many (`passed`,
`graded`); the table shows that share beside the verdict. A run before 2026-12-14 records neither.

## Options

- **Chosen:** dispatch and PR runs, comment and artifact only, repository secrets, no model key.
- Rejected: a required check (O2 says comments until runs show stable verdicts).
- Rejected: the `tier2` environment limited to main (#209) for these runs: a PR's ref cannot use it.
- Rejected: every cluster on every agent PR: a change to `chat/` or `http/` names nearly every cluster, of 76 tier-2 tasks today;
  the smoke task stands in for it under the 12-task cap.

## Consequences

Tier-2 runs start from an orb (`gh workflow run evals -f selectors="P1 P4"`), and the orb commits the run's results
files from the artifact. Kyle sets the three repository secrets and the two spend alerts; `docs/loop/KYLE.md` lists
both until they are set.
