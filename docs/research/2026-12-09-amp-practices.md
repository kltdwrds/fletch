# How Amp builds software with agents (public sources, as of 2026-12-09)

Scope: public web only. Everything below was read from the cited page unless marked (inferred). Several features named in older Amp material (modes smart/rush/deep, handoff, `.agents/checks`, `amp review`) have since been removed; this is flagged where it matters.

## 1. Sources (with dates)

| # | Source | Date |
|---|---|---|
| S1 | Quinn Slack, "How 21 People Built a $100M+ Agent Company", AI Engineer CODE Summit 2026 talk page: https://ai.engineer/talks/Xyb1Bn_L2U4-21-people-built-100m-agent-company (YouTube Xyb1Bn_L2U4, 18:01) | delivered 2026-11-12, video published 2026-11-25 |
| S2 | Same talk, conference page + full transcript: https://ai.engineer/code/2026/talks/quinn-slack ; transcript: https://ai.engineer/api/code/reading-download/transcripts/quinn-slack.md (livestream https://www.youtube.com/watch?v=y9JtCCZP2MQ, 7:55:24–8:14:10) | 2026-11-12 |
| S3 | Chapter list for S1: https://podcastintel.ai/e/1300819/how-21-people-built-a-100m-agent-company-quinn-slack-amp | 2026-11-25 |
| S4 | Raising an Agent S2E6 "The Company of the Future" (Quinn + Thorsten Ball): https://ampcode.com/podcast/season-02/episode-06 | 2026-10-20 |
| S5 | Raising an Agent S2E7 "Culture Stops Slop": https://ampcode.com/podcast/season-02/episode-07 | 2026-10-30 |
| S6 | Raising an Agent S2E8 "Features Are Meaningless Now": https://ampcode.com/podcast/season-02/episode-08 | 2026-11-18 |
| S7 | "How Amp Builds Amp", Quinn Slack at Paradigm Frontiers 2026 (summary/quotes): https://ceointerviews.ai/interview/3073607/ ; video https://www.youtube.com/watch?v=kQguG4YS0d0 | 2026-10-15 |
| S8 | Changelog Interviews #691 "Orbin' with Amp" (Quinn): https://share.snipd.com/episode/20597147-6e03-41df-92bb-a9e6a5f01780 | 2026-11-18 |
| S9 | Amp manual/docs: https://ampcode.com/manual and pages under https://ampcode.com/docs/… (orbs, sizes-and-costs, self-hosted, profiles, customizing, optimizing, shipping, agent-to-agent, automations, projects, threads, puck, models-and-subagents, prompting, customize/agents-md, customize/skills, sdk, pricing, boxes, spaces, cli/runners, integrations/github, review, orbs/handling-secrets) | read 2026-12-08/09 |
| S10 | Amp External API v2: https://ampcode.com/api/external | read 2026-12-09 |
| S11 | News: "Threads HTTP API" https://ampcode.com/news/thread-creation-api | 2026-12-02 |
| S12 | News: "Hot-Swappable Orbs" https://ampcode.com/news/orb-cleanup | 2026-12-03 |
| S13 | News: "Bye Bye, Dial" https://ampcode.com/news/bye-bye-dial | 2026-11-12 |
| S14 | News: "Event Driven Orbs" https://ampcode.com/news/event-driven-orbs | 2026-07-23 |
| S15 | News: "Amp, Rebuilt" (Neo CLI; handoff removed) https://ampcode.com/news/neo | 2026-05-06 |
| S16 | News: "Assign It To Amp" (Linear) https://ampcode.com/news/assign-it-to-amp | 2026-10-19 |
| S17 | Note: "Pave the Road" (Alex Kemper) https://ampcode.com/notes/pave-the-road | 2026-08-10 |
| S18 | Note: "Putting an Agent in an Orb" (Thorsten Ball) https://ampcode.com/notes/putting-an-agent-in-an-orb | 2026-07-02 |
| S19 | Note: "Feedback Loopable" (Lewis Metcalf) https://ampcode.com/notes/feedback-loopable | 2026-02-05 |
| S20 | Note: "How to Pair With an Agent" (Harry Charlesworth) https://ampcode.com/notes/how-to-pair-with-an-agent | 2026-01-14 |
| S21 | Note: "Orbs, Explained" (Thorsten Ball) https://ampcode.com/notes/orbs-explained | 2026-08-25 |
| S22 | Chronicle index: https://ampcode.com/chronicle | read 2026-12-09 |
| S23 | Older background: Latent Space "Amp – The Emperor Has No Clothes" https://latent.space/reading/amp-emperor-podcast/ (Sep 2025); Contrary interview https://research.contrary.com/report/quinn-slack-everything-downstream-of-the-coding-agent (2025-06-06); "Handoff" https://ampcode.com/news/handoff (2025-10-23); "Liberating Code Review" https://ampcode.com/news/liberating-code-review (2026-02-04) | 2025 – early 2026 |

No separate AI Engineer podcast/fireside with Quinn or Beyang in late 2026 was found; the CODE Summit talk (S1/S2) is the most recent AI Engineer appearance. The chronicle lists an older AI Engineer talk by Beyang Liu, "Amp Code: Next Generation AI Coding" (2025-12-22) (S22).

## 2. Talk summary — Quinn Slack, AI Engineer CODE 2026

Link: https://ai.engineer/talks/Xyb1Bn_L2U4-21-people-built-100m-agent-company — delivered 2026-11-12 (Day 2 main stage), YouTube cut published 2026-11-25. Timestamps below are livestream clock (S2); edited-video chapters in brackets (S3).

- **Origin (7:56:38) [0:00].** January 2025, a toy agent asked to change its background colour "ran commands it looked at itself. It gave itself some feedback loops that blew my mind." Self-verification is the founding idea.
- **Enterprise-ready is dead (7:59:00) [2:27].** Doing "the enterprise checklist" for the median buyer means "your product was going to go obsolete in like three months." Features (orbs, multiplayer) are not durable differentiation because competitors can copy anything proven.
- **21 people, no hiring for a year (8:01:07) [4:46].** Spin-out from Sourcegraph froze hiring and option grants "until last Friday". Forced them to drop mandatory PRs, meetings, slow enterprise deals; everyone has a large stake.
- **Everything happens in the agent (8:03:25) [7:01].** "Obviously not JIRA. No task tracking. We don't have a support system. Everything we do in the agent. In AMP, they're called threads. We even communicate in the agent." Shared threads let a teammate join when you're "in over your head".
- **Tiny monitored pushes (8:03:54) [7:50].** "Let me add the logging to make sure that my understanding, the agent's understanding of the system is correct. Let me push a little change… and then the agent can monitor it for an hour, then push the next change. You can run a whole shadow system side by side with the old system to see, does it compute the exact same results in every single case?" The conference write-up cites ~130 deploys/day and ~10 min push-to-prod from the slides (S2, "At 08:04:05").
- **Agents that prove their work (8:05:04) [8:35].** "Making it so the agent is able to irrefutably prove what the thing that's building is correct." Example: remove UI jitter by having the agent "take every single frame and compare them visually." Ask for many variants at once (nine styles of the dictation waveform) instead of one-at-a-time tweaks: "Go have it make a ton of things at once."
- **Bug-report loop (8:06:04) [9:20].** Fix with the agent, email the reporter with thanks + free credits, then search logs for everyone else who hit the same error ("find the 17 other people") and proactively tell them it's fixed ("Here's $10"). "AMP is basically 100% built with AI and people say it's very high quality."
- **Dictation (8:07:41) [10:50].** "The fastest way to get bits of information from your brain to the agent."
- **Build your own tools (8:08:22) [12:24].** Agent uses tools directly, so they built a CRM: the 2% of Salesforce they use plus 2% custom integrations.
- **Org (8:11:04) [14:39].** No PMs; everyone talks to customers; one meeting a week; otherwise "follow your energy".
- **Numbers (8:12:51) [16:13].** Profitable, ">100 million ARR", "40 to 50 times more efficient" dollar-in/dollar-out (methodology not given). Close: "get out of the cage… get to a company that's willing to be shaped by the agents."

Related same-quarter material that fills in the mechanics:
- Paradigm Frontiers (S7, 2026-10-15): "You should be giving them really long leashes"; "never iterate with the agent" (ask for a menu of options); "ask for irrefutable proof"; mini-evals ("have the agent run a bunch of tests"); "I am only using the latest models" (cheaper ones fail ~10% silently); agent has "read-only access to a lot of tables in our production database"; "the agent thread actually can replace the PR"; bug reports arrive with a "diagnostics bundle"; ~90 deploys/day, ~7 min to prod.
- S2E6 (S4): weekly Sunday priorities post + one Monday meeting ending in silent written goals; Slack-style channels "work in progress", "shipped", "orb good", "orb bad"; trunk-based, "there is no mandatory pull request, code review by another human"; "if CI is green, we auto deploy"; features behind flags the agent can roll out and audit; Thorsten's review prompt: "Give me irrefutable proof that this works end-to-end"; read code closely only on hot paths; agents get time-limited, task-scoped prod read access, writes need separate approval; bug-fix threads never auto-ship, follow-up emails are human-reviewed (as summarised from the transcript).
- S2E7 (S5): big architectural changes without RFCs; "Thorsten no longer looks at unit tests"; "culture keeps slop off main" (episode description).

## 3. Product mechanics (Dec 2026)

**Threads.** The unit of work: prompts, tool calls, file changes; URL `ampcode.com/threads/T-…`; one thread per task; open from web, CLI, desktop, mobile. Reference another thread by URL or `@T-…` and the agent extracts what matters. Agent commits carry an `Amp-Thread-ID` trailer. Messages sent while the agent works are *steered* into the current turn by default; Ctrl/⌘+Enter queues instead. Thread search supports filters (`label:`, `parent:`, `project:`, `commit:`, `pr:`, `after:`) (S9 threads, prompting).

**Context management / handoff.** Handoff (Oct 2025) was removed in the Neo CLI (2026-05-06); Amp now auto-compacts at 90% of the context window. Use thread references for clean restarts (S15).

**Models / "modes".** smart/rush/deep → the "Dial" (low/medium/high/ultra, Jul 2026) → retired 2026-11-12 for a model selector with per-thread model + effort, switchable mid-thread; default "Staff Pick" = Claude Opus 5.5 today (S13). SDK still accepts `mode: low|medium|high|ultra` or `model` + `effort` (none…max) (S9 sdk).

**Subagents.** *Task* (end-to-end delegated work, own context; also covers search, research, review, planning roles) and *Read Thread*. Oracle, Librarian, Finder are now part of Task, or installable as plugins (`@amp/oracle`, `@amp/librarian`, `@amp/finder`) to pin a different model (S9 models-and-subagents).

**Coordinator = Puck.** Personal assistant that starts agents in projects, steers them, finds/archives threads, fans work out and gathers reports, sends saved prompts (`ship`, `review`, `update-base`, `refactor-commits`, custom). Has no orb (reads skills, cannot run their scripts). Reachable from web, apps, Slack, voice, and **as a remote MCP server at `https://ampcode.com/mcp`** with tools `puck`, `new_puck_conversation`, `orbs` (S9 puck).

**Agent to agent.** Any agent can start another thread (in an orb, another project, or a runner), send instructions and files, and get results back; fan out N threads (e.g. "four low-mode threads… in a1.tiny orbs") (S9 agent-to-agent, sizes-and-costs).

**Spaces.** Team chat with a Goal + Project; Amp starts parallel threads shown as live cards; `amp spaces create`; `spaceID` on `POST /api/v2/threads` (S9 spaces).

**Orbs (cloud agents).** Fresh isolated cloud machine per thread with code, tools, plugins; sleeps when idle (pause = agent idle 5 min AND no user interaction 20 min), costs nothing paused; terminal (shared tmux), Files, Desktop/Chrome, Portals (HTTP previews, shareable, annotatable) (S9 orbs). Spawn pacing: burst of 20, then one per 5 min (S9 orbs). Since 2026-12-03 orbs are temporary (filesystem deleted after 7 idle days; Git changes and `.amp/in/orb-backup/` restored) and hot-swappable between sizes/providers mid-thread (S12).
- Sizes (60 GB disk): a1.tiny 1 CPU/2 GB $0.08/h; a1.small 2/4 GB $0.17; a1.medium 4/8 GB $0.33 (project default); a1.large 8/16 GB $0.66; a1.xxlarge 16/32 GB $1.32; a1.3xlarge 16/44 GB $2.13 (Gigawatt/Enterprise only). Billed per minute (S9 sizes-and-costs).
- Lifecycle: `.agents/setup` (idempotent, <~2 min, stopped at 20 min; result snapshotted per size and refreshed on base-branch commits), `.agents/resume` (runs every wake, ≤10 s), pre-clone/pre-setup scripts in settings, dev servers in `.amp/services.yaml` with health paths (S9 customizing, optimizing).
- "Profiles" are **Chrome sign-in profiles** for orb desktops, not network sandbox profiles; I found no "isolated/internet" sandbox-profile setting. Orbs have internet; for blocked sites, "Orb Network Routing" via your runner; Tailscale for private services (S9 profiles, runners, optimizing).
- Self-hosted: `amp orb provider ./dispatch.sh` handles spawn/pause/delete jobs; examples for Docker, Apple containers, Kubernetes Helm, Namespace, E2B, Modal, Vercel, Daytona, exe.dev, Boat; outbound HTTPS only; free on Hobby/Individual/Teams (S9 self-hosted).
- Secrets: workspace/project/personal env vars and secrets, written to `~/.env` (0600), masked in output; prefer OIDC (`amp orb id-token`) (S9 handling-secrets).

**Runners / Boxes.** `amp --no-tui --runner-id X` turns any machine into an executor (portals, desktop, terminal optional) (S9 runners). Boxes (Nov 2026) are always-on Ubuntu machines from ~$18/30 days; `amp boxes deploy` with `.amp/box.yaml`; each runs a runner for threads against the live app (S9 boxes).

**Projects / repo sources.** GitHub (App connection), GitLab (connection, incl. self-managed), Bitbucket/other HTTPS Git hosts (credentials as secrets), or Amp-hosted (`amp projects create --amp-hosted` / `--push`, `amp clone`). Up to 20 additional repos cloned under `../repos/`; base branch; commit identity (S9 projects).

**Shipping.** Default Ship = trunk-based: commit, rebase on base, run full tests, push to base, retry on race. Alternatives: Push to Branch (PR URL reported) or Custom Ship prompt (≤10k chars, `amp projects update --ship-behavior custom --custom-ship-prompt-file`). Restack reorganises commits before shipping (S9 shipping).

**AGENTS.md.** Loaded from cwd, parents, subtrees on read, `~/.config/amp/AGENTS.md`, system paths, workspace "Global AGENTS.md"; falls back to `AGENT.md`/`CLAUDE.md`; `@file` mentions with `globs:` front matter for scoped rules; `.claude/rules/` honoured (S9 agents-md).

**Skills / plugins / MCP.** Skills = dirs with `SKILL.md` (`.agents/skills/` in repo, personal and workspace skill repos); skills can bundle MCP servers (`mcp.json`, tools hidden until loaded). Plugin API (TypeScript): events, tools, commands, UI, webhooks, custom agents; permissions now live in plugins and tools run without prompts by default (S9 skills; S15).

**Checks / review / toolboxes.** `amp review` is removed and `.agents/checks/` is deprecated ("In our evals, checks often made reviews worse"); replacement is an `amp -x` review prompt plus a repo "footgun list" (S9 review). Toolboxes (`AMP_TOOLBOX`, 2025) were not found in current docs (inferred: superseded by plugins/skills).

**Schedules / events / CI.** Natural-language schedules saved on the thread ("every hour… stop when…"), snooze-until-needed; plugin webhooks via `amp.createWebhook` (at-least-once, 30 s handler) (S9 automations; S14). GitHub App delivers issue/PR/review/CI events into subscribed threads and "orb spawners" start a new orb per issue/PR; the agent can follow CI for its pushes and fix failures (S9 integrations/github, optimizing). Linear: assign an issue to Amp to spawn an orb (S16). `amp threads continue T-… -ox '…'` wakes a thread from CI scripts (S9 threads).

**Public HTTP API (v2, 2026-12-02).** PAT with `amp.api:threads:write`, `threads.meta:read`, `threads.contents:read` (or a workspace service account): `POST /api/v2/threads` {project, title, labels, message, spaceID} creates an orb thread; `POST /api/v2/threads/{id}/messages` follow-up, `"steer": true` injects into the running turn; `GET …/messages`; `GET …/metadata` (`agentState.state` working/idle — poll until idle); `GET …/usage`. M2M apps cannot create threads (S10, S11). SDK `@ampcode/sdk` `execute()` with `executor: 'orb' | 'runner'`, labels, visibility (S9 sdk).

**Pricing.** Hobby free (pay-as-you-go orbs); Individual $20/mo (includes $20 credits + 45,000 orb-min/mo); Teams per member; Enterprise custom. Credits = provider API cost with no markup for non-enterprise; BYO ChatGPT/Claude subscription or keys at no Amp fee; self-hosted orbs free except Enterprise (S9 pricing, sizes-and-costs).

## 4. Practices to adopt (for an autonomous cloud build loop)

1. **Make the repo orb-ready first ("pave the road").** Idempotent `.agents/setup`, short `.agents/resume`, `.amp/services.yaml` with health checks, seeded test users, dev-only sign-in route (`/__dev/log-me-in/<email>`), a `/__dev/preflight` JSON readiness check, one log file that includes browser console output (S18, S9 optimizing). Then **eval agent-friendliness by fanning out fresh orbs with no hints** and seeing how far they get (S9 agent-to-agent). "As long as you're bouncing down those dirt roads, the next model doesn't matter" (S17).
2. **Put exact non-interactive check commands and their durations in AGENTS.md**, plus "In an Orb" notes; scripts can detect `AGENT=amp` / `AMP_ORB=1` (S9 optimizing).
3. **Demand irrefutable proof, review outcomes not code.** Close every task prompt with a definition of done and a feedback loop ("Run the API tests after each step. Don't move on until they pass") (S20); ask "Give me irrefutable proof that this works end-to-end" and accept screenshots/recordings saved to `.amp/in/artifacts/` (S4, S18). "Trust isn't a feeling, it's a passing test suite" (S20).
4. **Make hard-to-observe behaviour feedback-loopable**: build a playground page, URL-parameterised experiments, and a fast headless CLI version of the inner loop (S19). For UI, frame-by-frame capture for jitter (S1).
5. **Ask for a menu, not iterations**: N variants in one request, then pick (S1, S7).
6. **Long leashes + latest frontier model** for autonomous work; cheap models fail silently (S7).
7. **Small monitored increments**: logging-first push to validate understanding → small change → agent watches for an hour → next change; shadow-run old vs new and diff results; multi-phase migrations; everything behind feature flags the agent can roll out (S1, S4).
8. **Trunk-based, auto-deploy on green CI**, agent follows CI for its own pushes and fixes what it broke (S4, S9 shipping/optimizing). (Amp drops mandatory human review; adopt only with strong automated proof — (inferred) caution.)
9. **Thread as the work record**: one thread per task; threads replace tickets and PRs; link thread IDs in commits/PRs; teammates join threads; a coordinator (Puck/Space) fans out and gathers (S1, S7, S9 threads/spaces).
10. **Close the customer loop**: bug report → fix thread → search logs for all affected users → human-reviewed apology/credit email (S1, S4).
11. **Code review via prompt + footgun list** maintained after each incident, not generic "find bugs" (S9 review).
12. **Schedules with explicit stop conditions** ("tell me when it finishes, then stop checking") and quiet snoozed threads that only surface on news (S9 automations).
13. **Weekly rhythm**: one written priorities post + one meeting + written goals; positive/negative feedback channels ("orb good"/"orb bad") (S4).
