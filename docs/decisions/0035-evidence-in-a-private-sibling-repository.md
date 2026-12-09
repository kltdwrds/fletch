---
id: D-0035
title: Muse captures are stored in the private repository kltdwrds/fletch-evidence, laid out like docs/plan-v2/evidence/; this repository stays public and keeps the folder git-ignored
status: accepted
door: two-way
decided: 2026-12-09
decider: agent
confirmation: review
review-by: 2027-03-09
revisit-when: the evidence repository needs CI or Actions minutes, an orb cannot clone it, or a capture must be read by someone without access to Kyle's GitHub account
---
Ruling: every capture, dump slice and Muse answer that D-0014 kept on Kyle's Mac is stored in the private repository
`kltdwrds/fletch-evidence`, one folder per cluster with the same names as `docs/plan-v2/evidence/`, after it passes
`pnpm redact`; this repository stays public, the folder here stays git-ignored except its README and `results/`, and a
contract or PR cites a file as `fletch-evidence:p<n>-<slug>/<file>` — because the loop now runs in cloud sessions and
Amp orbs (D-0032) that cannot reach the Mac, and a private repository is the one store that every Claude session (by
attaching it) and every orb (through Amp's GitHub app) can already read and write with no new credential — if wrong,
a capture that slips the redaction gate sits in a private repository rather than a public one, and the store moves
again (a bucket) with its history.

## Context

D-0013 made this repository private and stopped CI on billing within the hour; D-0014 made it public again with the
evidence on Kyle's Mac and named its own trigger: "the evidence must reach a machine other than Kyle's". D-0032 moved
the orchestrator and the builders to the cloud. Kyle asked on 2026-12-09 for whatever store is easiest to configure
across all sessions, and ruled the same day that interrogation uses his own Muse account with one throwaway thread
per interview.

The evidence repository has no workflows, so it spends no Actions minutes, which is what broke D-0013. Its README
holds the layout and the rules.

## Options

- **Chosen:** a private sibling repository on Kyle's account.
- Rejected: an R2 bucket (needs a token in every session and orb; no history or diff).
- Rejected: a private Artifact store (sessions reach it, orbs do not).
- Rejected: keep the Mac (the loop has no step there any more).

## Consequences

D-0014 still holds what it says about this repository (public, the folder git-ignored, `results/` tracked); its "on
Kyle's Mac alone" is replaced here. It is not marked superseded yet because the frozen tier-2 runner
(`scripts/evals/runner.ts`) cites it, and changing that file needs the `gate-change` label; the next PR that touches
the runner supersedes D-0014 with this record and moves the citations. Existing captures on the Mac are copied in by
Kyle or left where they are; nothing cites them by Mac path.
