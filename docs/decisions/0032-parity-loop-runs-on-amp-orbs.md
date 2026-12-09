---
id: D-0032
title: The parity loop runs in the cloud, one Amp orb per job, with the orchestrator a cloud Fable session
status: proposed
door: one-way
decided: 2026-12-09
decider: agent
confirmation: review
review-by: 2027-01-09
revisit-when: Amp's thread API or orb pricing changes, a self-hosted orb provider on Cloudflare is cheaper, or a month of runs shows orbs failing setup more than once a week
---
Ruling: the loop in `docs/plan-v2/ORCHESTRATOR.md` stops needing Kyle's Mac; its orchestrator is one cloud Claude
session on Fable that keeps the ledgers, and every interrogation, part build, verifier and UAT packet runs as its own
Amp thread in its own orb (`docs/runbooks/amp-cloud-loop.md`) — because separate machines end the load timeouts of
parallel suites, the thread is a record the orchestrator can read, and Amp's practice of irrefutable proof (frame
captures, side-by-side comparison) is what Locked's UAT needs — if wrong, the loop goes back to the Mac wrapper in
`ORCHESTRATOR.md`, which this record leaves in place.

## Context

Kyle asked on 2026-12-09 to get fletch to comprehensive parity with Muse using only cloud sessions, a Fable
orchestrator and Amp's cloud runners, and to refresh the method to match how Amp builds (the research:
`docs/research/2026-12-09-amp-practices.md`). Every cluster but P8 is at level 2 and none is Locked; P4 was never
interrogated. It is one-way because each orb and each model call spends money on Kyle's Amp account.

## Options

- **Chosen:** Claude orchestrator on Fable, Amp orbs for the turns. The ledgers, gates and `/goal` lines stay as they
  are; only where the turns run changes.
- Rejected for now: Puck or an Amp Space as the orchestrator (it would hold judgement the ledgers do not see; revisit
  once a Space can be pointed at the ledgers as its goal).
- Rejected: Claude cloud sessions only, no Amp (no browser profile that holds a Muse sign-in, and one session's
  machine still runs every suite).

## Consequences

Kyle's once-only steps are in the runbook (Amp's GitHub connection, the project, the Muse sign-in in an orb's Chrome
profile, a daily spend cap). Open for Kyle: whether `docs/plan-v2/VERIFIER-PROMPT.md` should also read
`docs/plan-v2/FOOTGUNS.md` (it is a guard-rail file, so this record does not change it).
