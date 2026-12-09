# The parity loop in the cloud, on Amp orbs

The parity loop (`docs/plan-v2/ORCHESTRATOR.md`) with no step on Kyle's Mac: one orchestrator session in the cloud
keeps the judgement and the ledgers, and every turn-heavy job (an interrogation, a part's build, a verifier, a UAT
packet) runs as its own Amp thread in its own orb. Proposed in D-0032; until Kyle accepts it, a run follows this file
only with his yes for that run. The research behind it is `docs/research/2026-12-09-amp-practices.md`.

## When

- A night or a day of parts, interrogations or UAT packets, and nobody wants a laptop open.
- More than one part at a time: orbs are separate machines, so seven suites no longer share one machine's load
  (the timeouts of the 2026-11-08 run, `docs/plan-v2/FOOTGUNS.md`).
- Not for a one-line fix: that is a plain PR from any session (AGENTS.md, "Start here").

## Who runs where

| Role | Runs in | Starts from | Ends with |
|---|---|---|---|
| Orchestrator | one cloud Claude session on Fable, with the Amp connector | the `/goal` line in `docs/plan-v2/ORCHESTRATOR.md` | a ledger commit, or `ORCHESTRATOR: waiting on Kyle` |
| Interrogator | an Amp orb whose Chrome profile Kyle signed in to Muse | `docs/plan-v2/INTERROGATE.md` and the cluster's scenario file | an evidence branch, every file through `pnpm redact` |
| Builder | an Amp orb, one thread per part | the `/goal` line in `docs/plan-v2/GOAL-PROMPT.md`, prefixed `Target part: F<n>.` | a draft PR and its `ACCEPT F<n>` line |
| Verifier | a fresh Amp orb, never the builder's thread | `docs/plan-v2/VERIFIER-PROMPT.md` and the PR | its `VERIFIER:` line on the PR |
| UAT prover | a fresh Amp orb | the cluster's contract and the UAT packet section below | the packet, for Kyle's tick |

The orchestrator reads files and diffs, never a thread's summary (`docs/plan-v2/ORCHESTRATOR.md`, "Who does what"); the thread
is the work's record, and its id rides on every commit (`Amp-Thread-ID:` trailer) and in the PR body.

## Steps

### Once (Kyle)

1. In Amp, connect GitHub (Settings, Integrations), or give the project an HTTPS clone URL and a write token under
   the project's Secrets. Without it an orb can clone fletch (public) but cannot push.
2. Make the Amp project for this repository with Ship Behavior **Push to Branch**, base branch `main`, default orb
   a1.medium. The orchestrator can ask Puck to do this once Kyle says so.
3. Sign in to Muse once in an orb's Chrome profile and name the profile for interrogations. Nobody else types that
   password; an orb without the profile cannot interrogate.
4. Set the spend cap the loop may use in a day, and say it in `docs/plan-v2/WAITING-ON-KYLE.md` under Steering.

### Orb readiness (once, then whenever setup changes)

1. The orb's setup does what `.claude/hooks/session-start.mjs` does in a Claude cloud session: the `.tool-versions`
   Node, pnpm, `pnpm install --frozen-lockfile`, playwright-core's own Chromium, and a fetch of the main branch for the
   file-size ratchet. It is idempotent: a rerun on a warm orb changes nothing.
2. `pnpm dev` is declared as a service with a readiness check on http://localhost:8787, so a builder or prover gets a
   running Worker without being told how.
3. Prove it: start three fresh orbs with no hints, each asked only to run `pnpm check` and one Worker test file and
   report the exit codes and times. Readiness holds when all three pass without help.

### Each cycle (the orchestrator)

1. Re-read the ledgers in `docs/plan-v2/`: PROGRESS.md, SCORECARD.md, QUESTIONS.md, WAITING-ON-KYLE.md and
   FOOTGUNS.md.
2. Find the gap before the next part: an interrogator orb refreshes Muse's slice and diffs it against the last one
   (`docs/plan-v2/INTERROGATE.md`, "The dump: refresh and diff"); a new or changed tool, prompt line or table becomes a cluster or a
   task. P4 (Artifacts and Library) is its own track in the design and is counted here, so "every cluster Locked"
   means every Muse surface, not only the sixteen we have.
3. Dispatch through the Amp connector: one thread per job, titled with the part or cluster, labels `fletch` and the
   role, the orb size from the table below. Pace the fan-out (Amp spawns a burst, then one orb every few minutes).
4. Poll each thread's state until idle, then read what it pushed: the branch, the PR, the `ACCEPT` and `VERIFIER`
   lines, the evidence files. Record the thread's cost from Amp's usage beside the part's row in `docs/plan-v2/PROGRESS.md`.
5. Merge on the bar (`ACCEPT F<n>: PASS` and `VERIFIER: no blocking findings`), then send the UAT prover.
6. After any incident, add one line to `docs/plan-v2/FOOTGUNS.md`. Every builder's and prover's first message names
   that file; the verifier's prompt is a guard-rail file and is not changed here (D-0032 asks Kyle whether it should
   read it too).

### Small, watched pushes

A part that changes what a deployed slot does ships the Amp way: logging first, to check the builder's picture of
the current behaviour on the slot; then the change, behind its flag where it has one; then the builder watches the
slot's logs before the next push. Muse is the shadow system: the same scenario step runs on Muse (the evidence
already captured) and on the slot, and the packet compares them.

### The UAT packet (irrefutable, not prose)

For each user-visible task of a cluster, the prover puts beside each other, from the same scenario step:

1. Muse's captures from the evidence folder and fletch's from the preview slot, at desktop and phone width, per state.
2. A frame-by-frame capture of the fletch surface loading and changing, so a layout shift or flash is seen, not
   guessed.
3. The DOM note (roles, labels, order) and the request log shape of each side, with a machine diff of the two.
4. The reload check: what survived a reload on each side.
5. Each clause of the contract the task cites, marked met, differs (with the diff) or not shown.

The packet is published for Kyle as one page per cluster; his tick in `docs/plan-v2/WAITING-ON-KYLE.md` is still the Locked gate
(design, level 3). A packet with any clause not shown is not sent: the prover reruns that step.

### Orb sizes

| Job | Size | Why |
|---|---|---|
| Interrogation, UAT packet | a1.medium | a browser and the slot, no suite |
| Builder, verifier | a1.large | `pnpm accept` runs the whole suite and the bundle |
| Readiness probe | a1.small | `pnpm check` and one test file |

### Stop

The orchestrator stops by name (`ORCHESTRATOR: waiting on Kyle`) when only Kyle's items are left, or when the day's
spend cap is reached; an orb left idle sleeps and is deleted after a week of no use.
