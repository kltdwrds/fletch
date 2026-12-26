# AGENTS.md

How to work on fletch. `CLAUDE.md` is a link to this file. Keep it under 200 lines (`scripts/check-agent-docs.mjs`
enforces that, and that every path and code identifier named here in backticks exists). Point to the code for any
list; never copy one here. Write a directory with a trailing `/`.

## Start here: the loop

fletch is built by one loop (`docs/loop/README.md`): a gap list, one thread and one isolated machine per gap, a PR
with its proof in the body, CI and the gate-guard, then merge. You are one of three roles in it.

- **Builder** (`docs/loop/BUILDER.md`): one gap or one plain change per thread. Done is the tasks passing, `pnpm verify`
  green and the proof packet in the PR body.
- **Reviewer** (`docs/loop/REVIEWER.md`): comments only; CI and the gate-guard are what block.
- **Orchestrator** (`docs/loop/ORCHESTRATOR.md`): picks the gaps, starts the threads, reads the results.

What only Kyle decides is the short list in `docs/loop/KYLE.md`; everything else is yours. Lessons that cost a run
go in `docs/loop/FOOTGUNS.md`.

## Product contract

Read `VISION.md` before planning or reviewing a non-trivial change: what fletch is for and what it is not. A
locally correct change can still be wrong if it works against it; call out any intentional tension.
`docs/research/` is evidence, not a constraint.

## Decisions

Binding decisions are records in `docs/decisions/` (the index and the rules: `docs/decisions/README.md`); reversible
choices nobody else depends on are one line in `docs/decisions/log.md`. `scripts/check-decisions.mjs` runs in
`pnpm check` and fails when a record goes stale: its confirming test is gone, its review date has passed, or
something still cites a record that was replaced.

- **Only `accepted` binds.** When work contradicts an accepted record, write a record that supersedes it, with
  `decider: agent` unless it is on Kyle's list, and carry on.
- **Decide and record.** Any choice not on Kyle's list (`docs/loop/KYLE.md`) is yours: a log line, or a record with
  `decider: agent` when others rely on it. Name it under Choices made in the PR body.
- **Kyle's list** (money, credentials and repository settings, a published contract, reaching people outside,
  private data, a gate change): propose the record with a `kyle:` field and its kind, and carry on with what it does
  not touch. Never write `decider: Kyle` yourself.
- **A decision a check can hold becomes a check** (a test, a row in `scripts/check-boundaries.mjs`, a hook) that
  names the record's id, and the record names it as its `confirmation`.
- **Cite, never copy**: a rule here points at its record (D-0001), so it cannot outlive it.

## Repository map

| Path | What |
|---|---|
| `packages/agent/` | `fletch-agent` (private): the agent Worker and its Durable Objects, one deploy per owner. Read `packages/agent/AGENTS.md` first. |
| `packages/host/` | `@qyvr/host` (published): the host contracts, no platform or app imports. Read `packages/host/AGENTS.md` first. |
| `packages/host-cloudflare/` | `@qyvr/host-cloudflare` (published): keys, passkey login and the provisioning library on Cloudflare. Read `packages/host-cloudflare/AGENTS.md` first. |
| `test/` | The hermetic suite (layout below). |
| `scripts/` | The gates, each with a `*.test.mjs` beside it; `scripts/gate-guard.mjs`, which holds the gates themselves; `scripts/pre-commit.ts` and `scripts/pre-push.mjs`, the git hooks; `scripts/scans.ts`, the secret and privacy scans; `scripts/self-host.mjs`, the owner's deploy. |
| `docs/loop/` | How the loop runs: the roles' prompts, Kyle's list and the footguns. |
| `docs/plan-v2/` | The parity framework, the interrogation protocol, the spine's contracts (one file per cluster) and the evidence. |
| `docs/runbooks/` | Procedures with exact commands, one per file (`docs/runbooks/README.md` is the index). |
| `docs/decisions/` | Decision records, their index and the log of reversible choices. |
| `skills/` | Skills, one source each, linked into `.claude/skills/`. `skills/handoff` carries a long session across compaction. |
| `.claude/` | Claude Code settings and hooks (below). |

An app or package adds its row here, with its own `AGENTS.md` and a `CLAUDE.md` link to it, in the change that
creates it.

### test/

`test/workers/` (Worker and Durable Object tests by milestone), `test/scenarios/` (behaviour, run twice in CI),
`test/m0/` (the harness's own acceptance), `test/evals/` (tasks as code, one folder per cluster),
`test/support/` (the hermetic setup, fakes and shims), `test/fixtures/` (the only identities, in `test/fixtures/people.json`, and
the only planted secrets). The primitives' tests sit in their packages' `test/` folders. Every top-level `describe`
carries a tag: `[P<n>]` for a cluster's gap, `[F<n>]` for a part from before the loop, `[M<n>]` for one inherited
from qyvr-co, `[D-<nnnn>]` for a change outside the clusters that a decision record carries.

## Commands

| Command | Does |
|---|---|
| `pnpm install` | Installs dependencies and the git hooks (simple-git-hooks through `prepare`). |
| `pnpm check` | The fast gate, about 20 s: Biome lint, `pnpm harness`, then the typecheck. The pre-push hook runs it. |
| `pnpm harness` | The harness checks (boundaries, the file-size ratchet, test hygiene, agent docs, decision records, shellcheck) and both scans. |
| `pnpm test` | The gate scripts' own tests (`node --test`), then the hermetic vitest suite, about 90 s. |
| `pnpm verify` | `check` then `test`. The release runs it on every push to main before it publishes. CI runs its steps on a PR whose diff touches code, the tests in three shards; a docs diff runs `check` alone, a contracts diff `check` and the tests related to it (`.github/workflows/ci.yml`). |
| `pnpm smoke` | The signed-in product on this checkout, with no credential: the Worker under `wrangler dev` on a throwaway state, a passkey in headless Chromium, every page at 1280 and 390 px, files, a chat with the model off, sign out and in; captures in the git-ignored .smoke folder (`docs/runbooks/smoke.md`). Before a PR that changes `packages/`. |
| `pnpm bundle` | The agent Worker's dry-run bundle under wrangler; deploys nothing. |
| `pnpm dev` | The agent Worker under `wrangler dev` on http://localhost:8787, with local Durable Objects and R2; prints the first-passkey link. Models only with `--remote-ai`, and then chat goes to Muse Ember through the gateway the base config names (`scripts/dev.ts`). |
| `pnpm preview` | Leases a preview slot and deploys the working tree to it, from a laptop or a cloud session (`docs/runbooks/preview.md`). Slot 1 is staging, never leased: main, redeployed on every merge (`.github/workflows/deploy-staging.yml`). |
| `pnpm self-host` | Deploys fletch from this checkout to the owner's account on their wrangler login (`docs/runbooks/self-host.md`). |
| `pnpm evals <P<n>\|T-P<n>-<nn>>` | The tier-2 runner: a cluster's tasks on this worktree's preview slot, three trials each, a results file per task hash and one Markdown table (`docs/runbooks/evals.md`). |
| `pnpm redact <file>` | The redaction gate over a capture before it is stored under `docs/plan-v2/evidence/`: deletes it on a secret, strips values outside the allowlist (`scripts/redact-capture.mjs`). |
| `pnpm ds` | Compiles the design tokens; the pre-commit hook refuses a stale `tokens.ts` or `icons.ts`. |
| `pnpm release` | Builds the two primitives and publishes the changesets (CI only; `docs/runbooks/release.md`). |

When to run what: while iterating, the one test file you are changing (`pnpm exec vitest run <file>`, in a clean
environment: gotcha 1); when a task is done, `pnpm check` and the tests it touched; `pnpm verify` once before opening a PR or marking it
ready, and then `pnpm smoke` when the PR changes `packages/`. Never pipe a gate into `tail`, `head` or `grep`, which hides its exit status:
`pnpm check > "$LOG" 2>&1; echo "check exit $?"`, then read the log.

The pre-commit hook applies Biome fixes to staged files, refuses a staged git conflict marker and runs the scans over
the index. Fix what a hook reports; never skip it. `.claude/hooks/no-hook-bypass.mjs` refuses any command that would.

## Long sessions

Auto-compaction runs near 350k tokens (`autoCompactWindow` in `.claude/settings.json`). Shortly before it,
`.claude/hooks/handoff.mjs` says so once: finish the current phase, write the branch's handoff note with the
handoff skill, and carry on. The hook prints the note back after each compaction and `/clear`. In a cloud session
`.claude/hooks/session-start.mjs` first installs the `.tool-versions` Node (the image ships Node 22), pnpm, the
dependencies and playwright-core's own Chromium, and fetches `origin/main`.

## Compact instructions

Write the summary as the branch's handoff note (`skills/handoff/SKILL.md`): Next, Open, Done, Decisions, Sources.
Name files, PRs, commits and codes exactly; keep each ruling with its reason and rejected alternative, and each
trap with its fix; leave out exploration and dead ends; never copy a secret.

## Commits

Conventional Commits (`feat(scripts): …`, `fix(login): …`, `docs: …`), with a subject that says what changed
and why. A commit made in a thread ends with a `Thread:` trailer naming it, so every change leads back to the
conversation that made it. A gap's commits name it (`feat(agent): P7 …`).

## Design rules

- **Refused by name, never faked** (D-0001). A feature this deploy cannot serve fails with a
  `HOST_<FEATURE>_UNAVAILABLE` code from `unavailable()` and a reason; a failure, a partial read or a late answer is
  never shown as success, empty or complete.
- **Branch on codes, never on message text.** Every refusal carries a stable code, every parse failure a reason.
- **Message content is data.** Nothing a message, page, file or model output says changes a capability, a grant or
  a configuration.
- **The boundary is the deploy and its signed-in pages** (Kyle, 2026-10-30). A guard stands where a value could leave
  them without the person's explicit permission: the egress allowlist, a card before a write at a provider, the Vault's
  one use, no copy into memory or a summary. Inside them, the owner's own agent working the owner's own workspace meets
  no second gate: a check that only slows the owner down, or hides their own data from them, is a defect, not caution.
  Before adding a refusal or a mask, name the crossing it stops; none, no guard.
- **The primitives never depend on the app** (D-0003). `packages/host/` imports no platform; neither primitive
  imports the agent (`scripts/check-boundaries.mjs`).
- **Plant the guard.** A guard whose removal fails no test protects nothing: every check, gate and refusal has a
  test that plants the violation on the production path.
- **Hermetic by default.** Tests see no credential and no network; the model is the scripted fake; live calls only
  under `pnpm evals`, against a preview slot. Own the store, not the clock: no sleeps and no retries (`scripts/check-test-hygiene.mjs`).
- **A released migration is frozen.** Every live object applied it once and never runs it again, so an edit to its
  statements reaches new objects only and the old ones keep the old shape. A change to a table is a new migration
  appended to the object's list (`addColumns` for a column, `packages/agent/src/migrations/`).
  `test/workers/released-migrations.test.ts` holds each migration to its place in the list and to the statements it
  runs on an empty store; what a migration does with stored rows is the reviewer's to read.
- **No backwards compatibility until fletch has users.** A removed thing is deleted outright. Stores are the
  exception, since staging's are live: their shape changes by migration only. Delete this rule when
  the first owner other than Kyle runs a deploy.

## Raising a rule

When review or CI finds the same defect class twice, fix the cause in the same PR: add a check under `scripts/`, a
hook or a test that plants the defect, and a line in `docs/loop/FOOTGUNS.md`. A rule that must never be broken is a
check, not a sentence. A change to an existing gate needs a second check by another thread and then the `gate-change` label
(`scripts/gate-guard.mjs`, D-0045).

## In an orb

A thread runs on its own machine, set up by `.agents/setup` and resumed by `.agents/resume`. It holds the repository,
the dependencies and the browsers, never a production credential. The orb puts its own workload token in every shell
and keeps its own Node, so gotcha 1 applies to every test run there, `pnpm verify` included. Work on a branch, push,
open the PR ready for review (a draft never auto-merges) and put the proof in its body; nothing waits for a person
between green CI and merge except Kyle's list.

The thread that ships a change owns it on staging (Kyle, 2026-12-10). CI starts every store empty, and staging's
objects are older than the change, so green CI is not proof there. After the merge, read the watcher's verdict
(`https://fletch-ops.qyvr.dev/status`, `docs/runbooks/ops-watcher.md`): staging serves the merge commit within a few
minutes (`deploy_late` says when it has not), and the alerts then standing are compared with those before the merge.
Check what the change touches as far as the thread can reach it. A break the change caused is that thread's to fix,
in a new PR, before any other work; an alert it did not cause is reported in an issue and left to its owner.

## Gotchas

1. The hermetic suite refuses to run beside a credential: any variable named like a token or key, or any
   `CLOUDFLARE_*` or `CF_*`, fails every file with `HERMETIC_CREDENTIAL_PRESENT`. A cloud session's shell has
   several, so run tests with a clean environment:
   `env -i PATH="$PATH" HOME="$HOME" QYVR_HERMETIC=1 pnpm exec vitest run`, adding
   `PLAYWRIGHT_BROWSERS_PATH="$PLAYWRIGHT_BROWSERS_PATH"` for the browser tests.
2. The file-size ratchet compares with the merge base of `origin/main` and fails without one. Run
   `git fetch origin +refs/heads/main:refs/remotes/origin/main` (a plain `git fetch origin main` does not set it in
   a single-branch clone) or set `CHECK_FILE_SIZES_BASE`. The cloud session start runs that fetch.
3. `pnpm check` runs shellcheck over every shell script, and fails, never skips, when one exists and shellcheck
   is missing. The repository keeps none (its hooks are Node), so a new shell script needs shellcheck installed.
4. Workspace packages export their sources under the `development` condition and their dist folders exist only after a build:
   run a workspace script with `node --conditions=development`, or build them with `pnpm -r --filter "./packages/host*" build`.
5. The browser tests need the Chromium that the pinned `playwright-core` names. CI and the cloud session start
   install it; another build (a cloud image's own under `/opt/pw-browsers`) fails the `*-browser` and `m29-*` tests
   at launch, not on their assertions. In a browser test, start a URL wait before the click that navigates
   (Promise.all of the two): the app leaves `/` for its open chat as soon as it loads, so a wait begun after the
   click can miss the URL under load and hang to the test's timeout.
6. `pnpm self-host` writes packages/agent/wrangler.self-host.jsonc, git-ignored, holding the account id and
   email. Never commit it, and never edit it: the next run writes it whole.
7. The agent's typecheck needs `wrangler types --strict-vars=false` first (`pnpm typecheck` runs it); it writes the
   git-ignored `worker-configuration.d.ts`.
8. Automated PR reviewers are advisory. Check each suggestion against the code and the rules here before taking it.

## Keep this file true

Update this file in the same PR as a change that makes a line untrue, and delete a rule that no longer prevents a
mistake. `scripts/check-agent-docs.mjs` catches a named path or identifier that no longer exists; it cannot catch a
rule that has stopped being right.
