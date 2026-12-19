# The loop: how fletch gets built

fletch is built to parity with Muse by agents, in the cloud, with no human gate on ordinary work. This folder is the
whole method. It replaced the plan-v2 ledgers and prompts on 2026-12-09, after a study of how Amp builds Amp
(`docs/research/2026-12-09-amp-practices.md`; the record is D-0033). Git keeps what was removed: the last commit holding the old files is
`ab47f01`.

## The shape

1. **Intent.** Muse is the spec. A gap is a Muse behaviour fletch lacks: a cluster's task in `test/evals/` that
   fails or does not exist yet, or a cluster with no tasks at all. Kyle steers by writing one message, any time.
   Nothing waits for him.
2. **One thread, one orb, one gap.** The orchestrator (`ORCHESTRATOR.md`) gives each gap its own agent thread in its
   own sandbox: interrogate a cluster, build a gap, or prove a cluster. Threads run in parallel within the spend cap.
   A thread that fails is re-rolled with a sharper prompt, not steered; three tries, then the gap is parked.
3. **Done means proven.** The builder prompt (`BUILDER.md`) names the tasks to make pass, the commands, and the proof
   to attach.
4. **Proof rides with the PR.** CI green, the tier-2 results file, and fletch captures at 1280 and 390 px. The Muse
   side of a comparison stays in the private evidence store (`kltdwrds/fletch-evidence`, D-0035) and is linked, never
   pasted, because the repo is public (D-0014).
5. **No human review of ordinary PRs.** A reviewer agent comments (`REVIEWER.md`). Only deterministic checks block:
   CI and `scripts/gate-guard.mjs`, which holds any PR that touches a gate, a grader, a workflow or the scans, or
   lowers the test count, until a thread that did not write it checks it, passes it and labels it `gate-change`
   (D-0045, `REVIEWER.md`); Kyle is told afterwards what to look at.
6. **Ship on green.** A PR auto-merges when its required checks pass. Staging redeploys on every merge
   (`.github/workflows/deploy-staging.yml`). The thread that shipped the change owns it there: it reads the watcher's
   verdict once staging serves its merge, and a break it caused is its to fix first (`AGENTS.md`, In an orb).
7. **Learn.** A trap goes into `FOOTGUNS.md`. A trap seen twice becomes a check, added by the agent in a PR.
   Every unit ends with a retro comment on its PR: what shipped, its proof on staging or plainly none, what cost
   time, and the loop change (`RETRO.md`).
8. **Record.** The PR is the record: Before and After, the proof, Choices made, and a `Thread:` trailer linking the
   agent thread. Nothing is hand-written into a ledger.

## Levels

| Level | Name | Test |
|---|---|---|
| 0 | Absent | No equivalent; refusal, fallback or silence. |
| 1 | Partial | Something exists; the observable contract differs in a way a user can hit. |
| 2 | Equivalent | The cluster's must-have tasks pass on a preview slot with the real model, every trial of three. |
| 3 | Locked | Equivalent, the tasks run in CI, the planted-violation tests are in, and a UAT packet (Muse and fletch side by side, clause by clause) is attached. No human tick. It lapses to 2 when the cluster has no real-model run, naming its model, on a commit in main's history in the last 7 days (`node scripts/scorecard-fresh.mjs` names the rows). |

What is not parity, and the clusters, are in `docs/plan-v2/2026-10-29-parity-framework-design.md`. The clusters'
clauses are in `docs/plan-v2/contracts/`; where a contract's prose and its task files disagree, the task files and
shipped tests win and the prose is corrected.

## Who does what

- **Agents** decide and do everything else: product choices to match Muse, two-way and one-way engineering choices,
  gate fixes (through `gate-guard`), merges.
- **Kyle** holds the short list in `KYLE.md`, reads a weekly digest, and redirects whenever he likes.

## Files

| File | What |
|---|---|
| `ORCHESTRATOR.md` | The orchestrator's goal and cycle |
| `BUILDER.md` | The prompt every builder thread gets |
| `REVIEWER.md` | The comment-only review prompt |
| `FOOTGUNS.md` | Traps and their fixes |
| `KYLE.md` | What only Kyle does, and what is waiting on him now |
| `RETRO.md` | How a unit's retro is written, and the retros so far |
| `docs/plan-v2/INTERROGATE.md` | How a cluster's Muse behaviour is captured |
| `docs/runbooks/amp-cloud-loop.md` | Running the loop on Amp orbs |
