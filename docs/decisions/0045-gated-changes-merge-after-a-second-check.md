---
id: D-0045
title: A gated change merges after a second check by a thread that did not write it; Kyle is told afterwards what to look at
status: accepted
door: two-way
decided: 2026-12-14
decider: orchestrator
confirmation: scripts/gate-check.test.mjs, scripts/gate-check.mjs
revisit-when: a gated change that passed its second check breaks staging or weakens a gate, or the loop gains a second GitHub identity
---
Ruling: a pull request that `scripts/gate-guard.mjs` holds merges once a thread other than the ones that wrote it has
checked its exact head and passed it, and Kyle gets the live link and the steps afterwards, to look at when he likes;
he does not hold the merge — because Kyle asked for the gate to be a second layer of scrutiny that pauses only those
PRs ("Merge after second check", 2026-12-14), and a queue on his label stalled gated fixes for days (#267 waited three
while main's release flaked) — if wrong, a gated change that one thread passed for another breaks a gate, and the
label goes back to Kyle alone.

## Context

Every agent acts on GitHub as the repository's owner, so GitHub's login cannot tell a PR's author from its checker.
The checker is told apart by thread: the commits name their threads on `Thread:` trailers, and the check names its own.

## Options

- **Chosen:** a record on the PR, checked by gate-guard. The checker posts a `Gate check: pass` comment naming the
  head, its thread and Kyle's link and steps, then applies `gate-change`. gate-guard trusts the label only when the
  owner's newest check of that head passed and its thread wrote none of the commits; a push drops the label and needs
  a new check. After the merge, `.github/workflows/gate-notify.yml` puts the link and steps on one issue for Kyle.
  It catches a self-check or a stale one by mistake; it does not stop a thread that lies about which thread it is.
- Rejected for now: a GitHub App or bot account only checkers use, trusted by login. It is the honest boundary, but it
  needs Kyle's credentials and repository settings; it is on his list (`docs/loop/KYLE.md`).
- Rejected: Kyle's label alone, as before (the queue this ruling removes).

## Consequences

`docs/loop/REVIEWER.md` gives the check's shape. A gated merge with no passing check still reaches Kyle's issue, named
as such. Where a change serves no page (a workflow, a grader, a test config), the link is the run that proves it.
