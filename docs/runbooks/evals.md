# Tier-2 evals: tasks on a preview slot with the real model

`pnpm evals` runs a cluster's tier-2 tasks (`test/evals/<cluster>/<task>.task.ts`, `defineTask()` with `tier: 2`)
against this worktree's preview slot, three trials each, graded by the task's own code graders, and writes one
content-free results file per task definition to `docs/plan-v2/evidence/results/<versionHash>.json` (D-0014). It runs
from GitHub Actions (D-0015): by dispatch from an orb, and on a PR touching the agent (next section). The same steps
run from any worktree that holds a lease. The code: `scripts/evals.ts` (the command),
`scripts/evals/runner.ts` (trials, verdicts, baselines, the table) and `scripts/evals/slot.ts` (the slot, the session,
the chat socket).

## When

- A gap's definition of done names a tier-2 task set (`docs/loop/BUILDER.md`), or a scorecard level needs a results file.
- A contract's task changed (its `versionHash` is new) and needs a first baseline.

## From GitHub Actions (D-0015)

`.github/workflows/evals.yml` leases a branch slot with the repository's slot token, deploys the run's commit to it,
plays the tasks, and frees the slot even when a step failed.

- **By dispatch** (an orb, or Kyle): `gh workflow run evals --ref main -f selectors="P1 P4 T-P11-16"`. Each word is a
  cluster or task id. The run's summary holds each table; its artifact `evals-results` holds the results files it
  wrote or changed and `report.md`. Commit the results files in a PR (`gh run download <run id> -n evals-results`,
  then copy `results/*.json` into `docs/plan-v2/evidence/results/`).
- **On a PR** whose diff touches `packages/agent/` (not a draft): the clusters whose contract names a changed folder
  (`scripts/evals-scope.mjs`), at most 12 tier-2 tasks, else `T-P11-16` alone. The tables go on the PR as one comment,
  updated on each push; a newer push cancels the older run. It is never a gate.
- **No secrets** (a fork's PR, or before they are set): a notice says so and nothing runs. **No slot free** for 20
  minutes: the run ends green and says so; dispatch it again.

## On main (D-0046, proposed)

`.github/workflows/tier2.yml` runs the same command on main, with the same repository secrets and slots: the smoke
`T-P11-16` after each successful `deploy-staging` run of a push to main, and a nightly at 06:17 UTC of as many
clusters as fit in 12 tier-2 tasks, starting one cluster further each day. Per UTC day it plays at most 4 smokes and 1
nightly, dispatches included. It is off until Kyle sets tier 2's own copy of the slot token,
`FLETCH_TIER2_CLOUDFLARE_API_TOKEN` (`gh secret set FLETCH_TIER2_CLOUDFLARE_API_TOKEN`); until then each run says so in
a notice and runs nothing else. `gh secret delete FLETCH_TIER2_CLOUDFLARE_API_TOKEN` turns it off. Every run first
checks that its commit is on main.

- **By dispatch:** `gh workflow run tier2 --ref main -f mode=smoke` (or `mode=nightly`).
- **Red:** a failed step opens or updates one `trunk-watch` issue, quoting that step's own log, redacted.
- **No slot free** (20 minutes for the smoke, 30 for a cluster): the job ends green and says so, with no issue.
- **Cap used:** a smoke past the day's fourth, or a second nightly, ends green with a notice and plays nothing. A run
  counts on the UTC day it first played.
- **Re-run:** "Re-run jobs" on a tier2 run plays nothing, since a re-run would spend outside the cap; dispatch a new run
  instead, which the cap counts.
- **The smoke's results file** is the run's `tier2-smoke-results` artifact.
- **Results:** each nightly cluster's changed results files are the run's `tier2-results-<cluster>` artifact; commit
  them as for a dispatch above (`gh run download <run id> -p 'tier2-results-*'`).

## Steps

1. Lease a slot and deploy the working tree to it (`docs/runbooks/preview.md`):

   ```bash
   pnpm preview up
   ```

   That runs the slot's chat on the default, Muse Ember 1.1 on Meta's Model API (D-0044). Muse itself runs Muse
   Spark, so a run grades fletch on Ember, not on Muse's own model. The call goes through the account's AI Gateway
   `qyvr` (its custom provider `meta`, base URL `https://api.meta.ai/v1`, with a Meta key stored on the gateway for
   it); there is no fallback model, so every trial is that model's own answer (D-0044).
   To run the same tasks on the alternative, DeepSeek V4.1 Flash on Workers AI:

   ```bash
   pnpm preview up --var CHAT_PROVIDER=workers-ai
   ```

   Each run in a results file records the commit the slot was deployed from and its chat model (`commit`, `model`,
   read from the slot's `/health`), and the share of graded trials that passed (`passed` of `graded`). The Ledger
   records each call's model and cost on the slot's
   `/app/usage.json`.

2. Run the cluster, or one task:

   ```bash
   pnpm evals P1
   pnpm evals T-P1-03
   ```

   The first run on a fresh lease registers a software passkey with the lease's setup token and keeps the session
   beside the lease file (`<git common dir>/fletch-previews/evals-<tag>.json`, mode 600, never printed); later runs
   sign in with it again. The run prints one line per trial and ends with the Markdown table: paste it into the PR body.

3. Read the verdicts. Per task: `pass` (all three trials), `fail` (the agent failed at least one), or `infra` (the slot
   failed: no lease, a lapsed lease, a 5xx before the first model call, no session), or `refused` (no trial failed, and
   the model's provider declined at least one turn: `REFUSED:MODEL_REFUSED`, counted in the run's `refused`, never
   graded). `infra` is never a fail; fix the slot and run again. A refusal is neither a pass nor a fail. A `regressed`
   or `improved` note compares with the last pass or fail for the same task hash.

4. Commit the results file(s) with the gap's PR. The exit code is 0 when every task passed, 1 otherwise.

`FLETCH_EVALS_ORIGIN=https://<host>` plays on a copy of a slot outside the pool instead of the lease's `fletch-pv-<n>`,
and the results name the copy by its host's first label. The copy is a Worker made from the module staging serves
(`content/v2` of `fletch-pv-1`, so its `/__preview/` ops and test host come with it), with the same bindings and vars
except its own `TENANT_ID`, R2 bucket and memory index (768 dimensions, cosine), fresh `MASTER_KEY` and `SETUP_TOKEN`,
a secret `PREVIEW_KEY_<tag>` for this worktree's tag (`ownerTag` in `scripts/preview-plan.mjs`), a
`new_sqlite_classes` migration for its Durable Object classes, and workers.dev on. Then write the lease file
(`<git common dir>/fletch-previews/lease-<tag>.json`, mode 600: `slot`, `key`, `tag`, `state: "held"`,
`setupToken`), claim the copy's lease with that key (`POST /__preview/claim` with `{ branch, owner, ttlSeconds }`,
headers `x-preview-tag` and `x-preview-key`), and check `/__preview/lease` says `serving: "app"`. A run on a copy
replaces the session saved for slot `slot` in `evals-<tag>.json`. Delete the copy, its bucket and its index after.

`--results <dir>` writes the results elsewhere for a dry run. A task the runner cannot drive (a prompt by anyone but
the slot's owner, an event other than `decide`, `tick`, `reload`, `open` or `prompt` (and for P3 `midchild` and
`children`), or a schedule turn) stops the run by name before any trial; tier-1 matches are skipped and named, since they run under vitest.

A P7 task (F30, `scripts/evals/p7-slot.ts`) starts each trial with Sam's jobs removed and her home zone Europe/London,
then makes the task's jobs through the slot's test host (`scripts/preview-slot/test-host-p7.mjs`). A `tick` fires the
job's next alarm at once (the test host moves that job's clock to it) and waits for the run, its notice and the turn the
notice wakes; the job's page reads come from a fixture, never the network. The Upcoming tab and the job dialog are read
in headless Chromium (`scripts/evals/p7-page.ts`), so playwright-core's Chromium must be installed (AGENTS.md, gotcha 5).

A P5 task (F32, `scripts/evals/p5-slot.ts`) reads the trial's chat through the app's own routes: `/app/activity` (the
trial's chat only) and the task drawer's route. A prompt is over when its task is no longer running, so a request that
delegated waits for its sub-agents' handoff and the turn it wakes. The probe page `https://example.com/p5-probe` is
served by the slot's test-host browser from a fixture (`scripts/preview-slot/test-host-p5.mjs`) and
`example.invalid` is unreachable there; a sub-agent on the slot reads the probe page too. The system prompts are kept by
the test host's `Chat` and read with the `p5` op; the Activity rows and the task drawer, at desktop and phone width, are
read in headless Chromium (`scripts/evals/p5-page.ts`). An `open` event is a fresh read.

A P3 task (F34, `scripts/evals/p3-slot.ts`) reads the P5 world above and the chat's sub-agent rows, mailbox rows and
model requests (their messages, the system prompt aside) through the test host's `p3` op
(`scripts/preview-slot/test-host-p3.mjs`). The probe pages `https://example.com/p3-probe` (a title and three links) and
`https://example.com/p3-probe-2` are served by the test-host browser from fixtures, the second after 45 seconds, so a
steer or a Stop reaches a child mid-read. A request is over when the chat's newest task is not running, no sub-agent
row is out and every row's group has handed off.
`midchild` waits for a child seen mid-run (a running row with a step in its drawer), then sends the steer as a turn or
presses the drawer's Stop; `children` waits everything out; `reload` keeps the entries and rows, then reads them again.
The drawer's sections and the thread are read in headless Chromium (`scripts/evals/p3-page.ts`).

A P9 task (F37, `scripts/evals/p9-slot.ts`) starts each trial with Sam's credential rows deleted through the test host's
`p9` op (`scripts/preview-slot/test-host-p9.mjs`), so T-P9-13 begins with no credential; for T-P9-15 and T-P9-16 the
runner then captures her Example API key on the capture form as she would, and T-P9-17 is played after T-P9-13's ask
(its link submitted on the form) and T-P9-14's typed key. The Example API is the slot's own
`https://<slot>/fixtures/p9-probe`; a Worker cannot fetch its own `workers.dev` host, so the Vault's network answers
`api.example.com` from the same fixture in-process, answers every other host 404 with nothing sent, and keeps every
request, which a grader reads with the Vault's rows and the chat's cards and messages. The slot's chats offer the tier-1
world's fixture connector. A `tabs` event sends from one of two Chromium tabs on the chat and reads both, the sending
tab reloaded and the chat opened at phone width; `reload` draws the chat at a width and reloads it, or after an `open`
reloads that settings page; every request those pages made is kept by origin (`scripts/evals/p9-page.ts`).

A P12 task (F39, `scripts/evals/p12-slot.ts`) is played over the P9 world above: each trial starts with Sam's credential
and typed rows deleted by the `p9` op and her grant rows by the test host's `p12` op
(`scripts/preview-slot/test-host-p12.mjs`); a trial's chat is new, so it holds no card. `shop.example.invalid` is no site
the test-host browser serves, so a read of it is `BROWSE_UNREACHABLE`, and the `reset` op reopens it so no earlier
trial's read is remembered as a block. The `p12` op reads the chat's cards with their words, Sam's grants, her journal
rows and her jobs (those there before the trial left out); the effects that ran are the test host's egress log, the slot
having no purchase tool. T-P12-13 is played after T-P12-10's ask and T-P12-11's typed card in its own chat. `reload`
draws the chat (the agent's bubbles and Sam's typed-card bubble) at a width and reloads it, or after an `open` reloads
`/settings` and reads its nav's panes; every request those pages made is kept by origin (`scripts/evals/p12-page.ts`).

A P14 task (F41, `scripts/evals/p14-slot.ts`) reads Sam's chat `c1` and what the test host's `p14` op
(`scripts/preview-slot/test-host-p14.mjs`) answers. Each trial begins with Sam's standing files, MEMORY.md among them,
written back to the seed where an earlier trial changed them, and, when Sam holds fewer than two passkeys, one inert fixture
passkey added (its public key is fixed bytes, so nothing signs in with it; it is listed in Settings > Security, and
removing a real passkey while it is the other one leaves only it). The op reads the standing files with their writers,
the daily lines and MEMORY.md, every table's row count in the chat, the Person, the Ledger and the Vault, the Ledger's
chat model calls, Sam's mail journal rows and every system message of the chat's model requests, with the first one's
tool lines and the production guard's answer for each (lines, calls and rows there before the trial left out). `look`
draws the chat at a width and reads its name, panel and Identity card; `reload` reloads it and reads the replies from a
fresh history; `settings` opens a route at a width, reloads it and reads the stored mode before and after; every
request those pages made is kept by origin (`scripts/evals/p14-page.ts`).

A P8 task (F61, `scripts/evals/p8-slot.ts`) needs no test host: each labelled chat is one the runner opened, and the
grader reads Sam's app routes alone: the chat list (each chat's kind, and the chats there before the trial so one the
turns opened is seen), the trial's tasks on `/app/activity` and each task's steps (one per tool call, its kind by code).

A P20 task (`scripts/evals/p20-slot.ts`) has three limits (#291). An edition still being written when a trial resets
its seed fails that trial loudly rather than passing it. A reset does not clear the editions loop's daily budget, so
many trials in one day can fail T-P20-09 and 10's build count. And `hashOf` (`test/support/task.ts`) hashes each
grader's own source but not the module-level regexes it calls, so a changed regex keeps the old hash and baseline.

A P16 task (F81, `scripts/evals/p16-slot.ts`) is played over the P12 world above. The four hosts are the test-host
browser's fixture pages, answered by address (`scripts/preview-slot/test-host-p16.mjs`): `fly.example.com` and
`stay.example.com` sell inside the sale window and answer "Requested date is too far in the future." past it,
`shop.example.com` lists the bottles, and a read of `tix.example.com` is refused 403. Each trial begins with the test
host's `p16` op reopening the four hosts in Sam's browse memory, emptying her memory, removing her jobs and deleting every
chat of hers but the trial's; the op then reads the chat's stored messages after each turn, from which the pages read
(each with the Sam message it answered) and any `browse_handoff` call are taken. `reload` draws the chat's rows with
their ids, reloads it and draws them again, the second at 375 wide (`scripts/evals/p16-page.ts`).
