---
id: D-0032
title: The parity loop runs in the cloud, one Amp orb per job, with the orchestrator a cloud Fable session
status: proposed
door: one-way
decided: 2026-12-09
decider: agent
kyle: money, credential
confirmation: review
review-by: 2027-01-09
revisit-when: Amp's thread API or orb pricing changes, a self-hosted orb provider on Cloudflare is cheaper, or a month of runs shows orbs failing setup more than once a week
---
Ruling: the loop (`docs/loop/README.md`, D-0033) runs with no step on Kyle's Mac: its orchestrator is one cloud
Claude session, and every interrogation and build runs as its own Amp thread in its own orb
(`docs/runbooks/amp-cloud-loop.md`) — because separate machines end the load timeouts of parallel suites, the thread
is a record anyone can read, and an orb's Chrome profile can hold the throwaway Muse sign-in — if wrong, the same loop
runs in Claude cloud sessions alone, slower and without a browser profile.

## Context

Kyle asked on 2026-12-09 to get fletch to comprehensive parity with Muse using only cloud sessions, a Fable
orchestrator and Amp's cloud runners, and to refresh the method to match how Amp builds (the research:
`docs/research/2026-12-09-amp-practices.md`). Every cluster but P8 is at level 2 and none is Locked; P4 was never
interrogated. It is one-way because each orb and each model call spends money on Kyle's Amp account.

## Options

- **Chosen:** a Claude orchestrator, Amp orbs for the threads.
- Rejected for now: an Amp Space as the orchestrator (revisit once one can read the gap list as its goal).
- Rejected: Claude cloud sessions only (no browser profile that holds a Muse sign-in).

## Consequences

Kyle's once-only steps are in the runbook and `docs/loop/KYLE.md`: Amp's GitHub connection, the project, the spend
limit, the Muse sign-in in an orb's Chrome profile. It stays proposed until he gives them, because each orb spends
money on his account.
