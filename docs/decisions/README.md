# Decisions

A decision others must obey is one record here, `NNNN-slug.md`. Reversible choices nobody else depends on are one
line in [log.md](log.md); lines from before November 2026 sit in [log-2026-10.md](log-2026-10.md). `scripts/check-decisions.mjs` runs in `pnpm check` and fails when a record goes stale.
Why it is shaped this way: D-0034 and `docs/research/2026-10-22-decision-records.md`.

## How a decision becomes binding

- **Only `accepted` binds.** `proposed` is context, `superseded`, `rejected` and `deprecated` are history. When work
  contradicts an accepted record, write a record that supersedes it and carry on.
- **The agent decides** every choice not on Kyle's list (`docs/loop/KYLE.md`): a line in the log, or a record with
  `decider: agent` when others will rely on it, one-way doors included. The merge ratifies it.
- **Kyle's list is the `kyle:` field**: `money`, `credential`, `contract` (a published package's contract) or
  `outside` (reaching people outside the deploy). An agent may only propose such a record; the check fails one that an
  agent marked `accepted` on a one-way door. Only Kyle writes `decider: Kyle`. `decider: orchestrator` marks a
  record the orchestrator set on a ruling of Kyle's that let it choose for him; it binds and stays on his list to
  confirm. Records written before this process say `decider: inherited`.
- **A record names what holds it.** `confirmation` is a test, a check or a hook that mentions the record's id, so
  renaming or deleting it fails the check; or `review` with a `review-by` date when nothing executable can.
- **A record says when to look again**: `revisit-when` in words, `review-by` as a date. A passed date is printed
  as a warning by `pnpm check`; it never fails the check, because a calendar date alone must not turn main red.
- **Cite, never copy.** AGENTS.md, a runbook or a code comment points at a record by id (D-0001); the check fails a
  citation of a record that was replaced, naming the replacement.
- **Never edit an accepted record's ruling.** Supersede it: a new record with `supersedes: D-NNNN`, and the old one
  set to `status: superseded` with `superseded-by` (the check holds both ends).
- **Promote a log line** into a record when others start to rely on it.

## A record

```markdown
---
id: D-0008
title: One line a reader can obey
status: proposed            # proposed | accepted | rejected | superseded | deprecated
door: one-way               # one-way | two-way
decided: 2026-10-22
decider: agent              # Kyle | agent | orchestrator | inherited
kyle: money, credential     # optional: what puts it on Kyle's list (money | credential | contract | outside)
confirmation: test/workers/x.test.ts   # files that mention D-0008, comma-separated, or review
review-by: 2027-01-22       # required when confirmation is review
revisit-when: what would make this wrong
supersedes: D-0003          # optional; the old record then names this one in superseded-by
---
Ruling: X — because Y — if wrong, Z.

## Context, ## Options (the rejected ones too), ## Consequences: one page at most.
```

After adding or changing a record, run `node scripts/check-decisions.mjs --write` to refresh the index.

## Index

<!-- index:begin (node scripts/check-decisions.mjs --write) -->
| Id | Decision | Status | Door | Decided | Review by |
|---|---|---|---|---|---|
| [D-0001](0001-refusals-carry-host-codes.md) | A capability this deploy lacks is refused with a `HOST_<FEATURE>_UNAVAILABLE` code, never faked | accepted | one-way | 2026-10-20 |  |
| [D-0002](0002-first-passkey-needs-setup-token.md) | The first passkey on a deploy needs a one-time setup token minted by create-fletch | superseded | one-way | 2026-10-20 | 2026-11-21 |
| [D-0003](0003-primitives-never-depend-on-the-app.md) | The published primitives never import the agent, and @qyvr/host imports no platform | accepted | one-way | 2026-10-19 |  |
| [D-0004](0004-paid-bindings-are-opt-in.md) | Code Mode and Images are not in the base config; create-fletch --paid adds them | superseded | two-way | 2026-10-20 |  |
| [D-0005](0005-create-fletch-deploys-from-a-checkout.md) | create-fletch deploys the agent from a fletch checkout, not from a published package | superseded | two-way | 2026-10-20 | 2027-01-20 |
| [D-0006](0006-one-plan-two-entry-points.md) | One plan with two entry points: roadmap work is an `F<n>` part, everything else a plain PR | superseded | two-way | 2026-10-22 | 2027-01-22 |
| [D-0007](0007-decision-records.md) | Binding decisions are records with a status, a ratifier, a confirmation and a review date, checked in pnpm check | superseded | two-way | 2026-10-22 | 2027-01-22 |
| [D-0008](0008-preview-slots-on-a-per-worker-token.md) | Cloud sessions deploy to a fixed pool of preview slots with a token scoped to the slot Workers alone | accepted | one-way | 2026-10-22 |  |
| [D-0009](0009-page-grammar.md) | Every page is a path in one grammar module both the server and the page script read; anything else is a 404 page | accepted | two-way | 2026-10-23 |  |
| [D-0010](0010-artifact-collection-address.md) | Artifacts live at `/library/artifacts/<slug>`, a collection of the page grammar | accepted | two-way | 2026-10-23 | 2027-03-09 |
| [D-0011](0011-subagent-transcript-read.md) | A sub-agent facet answers its parent's owner-checked read of its transcript, and nothing else reads it | accepted | one-way | 2026-10-26 |  |
| [D-0012](0012-one-plan-on-the-parity-loop.md) | One plan with two entry points, on the parity loop: a part is one builder session under docs/plan-v2/, everything else a plain PR | superseded | two-way | 2026-10-29 | 2027-01-29 |
| [D-0013](0013-private-repository-evidence-in-tree.md) | The repository is private while the spine is built; parity evidence lives in docs/plan-v2/evidence/; the public release is cut later by cherry-pick | superseded | two-way | 2026-10-29 | 2027-01-29 |
| [D-0014](0014-public-repository-evidence-git-ignored.md) | The repository stays public; parity evidence lives git-ignored under docs/plan-v2/evidence/ on Kyle's Mac, with only its README and the content-free tier-2 results tracked | accepted | two-way | 2026-10-29 | 2027-01-29 |
| [D-0015](0015-tier2-evals-in-ci.md) | Tier-2 evals run from GitHub Actions on a leased slot, by dispatch and on a PR touching the agent, with the slot token as repository secrets and a Meta spend cap | accepted | one-way | 2026-12-14 |  |
| [D-0016](0016-oauth-connectors.md) | Connectors that authenticate by OAuth authorization code get a redirect route, a state store and token refresh on the agent | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0017](0017-no-payment-instrument.md) | fletch holds no payment instrument and submits no payment; the person pays in a live page they take over | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0018](0018-agent-name-is-the-owners-setting.md) | The agent's name and avatar are the owner's settings, written only by the owner through the app; until that setting exists the agent has no name and says so | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0019](0019-operating-block-cap-6-kib.md) | The operating block's cap is 6 KiB, held by a test, so P14's identity section fits | accepted | two-way | 2026-10-30 |  |
| [D-0020](0020-chat-model-two-providers-no-hedge.md) | The agent reaches models two ways, Workers AI and Meta through an AI Gateway, with no fallback model; invalid model vars fail every call by name | superseded | two-way | 2026-10-30 |  |
| [D-0021](0021-paid-bindings-opt-in-self-host.md) | Code Mode and Images are not in the base config; pnpm self-host --paid adds them | accepted | two-way | 2026-10-30 |  |
| [D-0022](0022-self-host-deploys-from-a-checkout.md) | pnpm self-host deploys the agent from a fletch checkout on the owner's wrangler login; there is no setup package | accepted | two-way | 2026-10-30 |  |
| [D-0023](0023-setup-token-minted-by-self-host.md) | The first passkey on a deploy needs a one-time setup token minted by pnpm self-host | accepted | one-way | 2026-10-31 | 2026-12-31 |
| [D-0024](0024-muse-spark-prompt-cache.md) | Every Muse Spark request extends the one before it, so Meta's prompt cache keeps the history | superseded | two-way | 2026-11-02 |  |
| [D-0025](0025-rooms-with-outsiders.md) | fletch's agent speaks in a room with outsiders only as the owner's agent, through a transport Kyle names, behind a fence on every outsider's words; until Kyle rules, no room exists | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0026](0026-speech-on-fletch.md) | Speech on fletch, if P13 is picked: Workers AI models for transcription and voice, a refusal by name where a deploy has none, no public feed, no kept voice audio and no live calls until Kyle opens each door | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0027](0027-shopping-is-find-and-hand-over.md) | Shopping and bookings on fletch are find, compare, cite and hand over: the agent purchases or books nothing in any vertical, and no merchant or travel provider API goes on the egress allowlist, until Kyle picks purchase for a vertical | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0028](0028-library-versions-and-trash.md) | A Library file keeps its earlier versions and a deleted file sits in a trash, in the owner's Person object and R2, until the owner empties it or a cap ends it | accepted | one-way | 2026-11-08 | 2026-12-31 |
| [D-0029](0029-search-places-images-are-owner-connected.md) | Web search, places and image generation are capabilities the owner connects, each refused by a HostFeature code until it is; search and places run on Brave Search | accepted | one-way | 2026-12-21 |  |
| [D-0030](0030-paid-deploy-adds-the-renderer-container.md) | A paid deploy (--paid) also binds the document renderer, a pandoc container, beside Code Mode and Images | superseded | one-way | 2026-11-08 | 2026-12-31 |
| [D-0031](0031-renderer-container-on-its-own-flag.md) | The document renderer's container rides on its own flag, --render, which the staging deploy carries; a paid deploy does not add it | proposed | one-way | 2026-11-09 | 2026-12-31 |
| [D-0032](0032-parity-loop-runs-on-amp-orbs.md) | The parity loop runs in the cloud, one Amp orb per job, with the orchestrator a cloud Fable session | proposed | one-way | 2026-12-09 | 2027-01-09 |
| [D-0033](0033-the-loop-in-docs-loop.md) | Work runs as one loop in docs/loop/, one thread per gap, merged on green CI with the proof in the PR; only Kyle's list waits on him | accepted | two-way | 2026-12-09 |  |
| [D-0034](0034-the-agent-decides-off-kyles-list.md) | Decision records stay, but the agent accepts any record not on Kyle's list, one-way doors included; the kyle field marks his | accepted | two-way | 2026-12-09 | 2027-03-09 |
| [D-0035](0035-evidence-in-a-private-sibling-repository.md) | Muse captures are stored in the private repository kltdwrds/fletch-evidence, laid out like docs/plan-v2/evidence/; this repository stays public and keeps the folder git-ignored | accepted | two-way | 2026-12-09 | 2027-03-09 |
| [D-0036](0036-artifact-record-storage.md) | A built artifact is a record and its versions in the owner's Person object, its files in R2, an app's data in a store of its own, and a generated audio piece the same record through P13's row | accepted | one-way | 2026-12-09 | 2027-03-09 |
| [D-0037](0037-app-store-shape.md) | An app's store is one JSON document of named tables per app in its owner's Person SQLite, changed only by the actions its version declares, run on the Worker Loader | accepted | one-way | 2026-12-09 | 2027-03-09 |
| [D-0038](0038-the-persons-own-browser.md) | The agent browses in the person's own Chrome only through an extension Kyle publishes; until then its live browser is its own machine | proposed | one-way | 2026-12-10 | 2027-03-10 |
| [D-0039](0039-goal-record-storage.md) | A goal or tracked item is one row and its dated entries in the owner's Person object, with no folder of its own | accepted | one-way | 2026-12-10 | 2027-03-10 |
| [D-0040](0040-the-persons-own-channels.md) | A messaging app reaches the agent only through a provider Kyle names, as the person's own linked account, and mail from the person's verified address is their request only when the platform authenticates its sender | proposed | one-way | 2026-12-10 | 2027-03-10 |
| [D-0041](0041-feed-and-ideas-storage.md) | The person's feed brief, units and ideas are rows in the owner's Person object, written by two person loops | accepted | one-way | 2026-12-11 | 2027-03-11 |
| [D-0042](0042-contact-with-businesses.md) | The agent talks with a company's own agent and calls a business only through a provider Kyle names; until then every deploy refuses both by name, and the rules are built on fletch's side | proposed | one-way | 2026-12-11 | 2027-03-11 |
| [D-0043](0043-the-owners-memory-page-forgets.md) | The owner forgets a remembered line on their own signed-in memory page, by plan then confirm; the chat still has no forget | accepted | two-way | 2026-12-11 | 2027-03-11 |
| [D-0044](0044-muse-ember-chat.md) | The agent reaches models two ways, Workers AI and Meta through an AI Gateway, with chat on Meta's Muse Ember 1.1 and no fallback model; invalid model vars fail every call by name | accepted | two-way | 2026-12-14 |  |
| [D-0045](0045-gated-changes-merge-after-a-second-check.md) | A gated change merges after a second check by a thread that did not write it; Kyle is told afterwards what to look at | accepted | two-way | 2026-12-14 |  |
| [D-0046](0046-tier2-on-main.md) | Tier-2 evals also run on main, a smoke after each deploy of main and a 12-task nightly, at most 4 smokes and 1 nightly a UTC day, off until Kyle sets tier 2's own slot token | proposed | one-way | 2026-12-14 |  |
| [D-0047](0047-real-reply-check-on.md) | The watcher's real reply check is on, at 3 paid turns a commit and 6 a UTC day, set in the watcher's repository config | accepted | two-way | 2026-12-14 |  |
| [D-0048](0048-workers-ai-routes-after-glm.md) | Every non-chat route runs on a live Workers AI model, DeepSeek V4.1 Flash or Gemma 4, after Cloudflare retired GLM 5.3 Flash; a retired model fails the tests | accepted | two-way | 2026-12-14 |  |
| [D-0049](0049-watcher-refreshes-its-twin.md) | The ops watcher refreshes its signed-in copy itself, on a token of its own that edits the copy and reads staging's Worker, held only as its Worker secret | accepted | two-way | 2026-12-15 |  |
| [D-0050](0050-meta-envelope-as-system.md) | Every Muse request extends the one before it, so Meta's prompt cache keeps the history; the runtime envelope goes to Meta as a system message | accepted | two-way | 2026-12-21 |  |
| [D-0051](0051-qyvr-net-identity.md) | A deploy joins qyvr-net with its own key, held in its Vault, and parks every task it receives for its owner | accepted | two-way | 2026-12-26 |  |
| [D-0052](0052-fletch-checks-off-amp.md) | fletch's second check and authors can be Duet threads or Claude sessions, not only Amp threads | accepted | two-way | 2027-01-01 |  |
<!-- index:end -->
