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
The checker is told apart by thread (an Amp thread, or since D-0052 a Duet thread's root `cmsg_` id): the commits name their threads on trailer lines (`Thread:`, `Amp-Thread-ID:` or
`Amp-Thread:`), and the check names its own.

## What it holds, and what it does not

Every agent posts on GitHub as the repository's owner, so nothing here proves who checked. The checker's thread id is
what its own comment says, and the authors' ids are what the commits' trailers say; agents write both. The
record catches a self-check or a check of a stale head made by mistake, and a pull request whose commits name no
thread fails (`GATE_CHECK_AUTHOR_UNKNOWN`), so a missing trailer can never make every checker look independent. It
does not stop a thread that names another thread, or that leaves a false trailer. What Kyle is sent says the same:
the checker is named in the thread's own words. A separate checker login would make it hold; that login is Kyle's to
create.

`scripts/gate-check.mjs` and its test are gates themselves (`PROTECTED.gates`), so a pull request that weakens the
second check is held by it. Kyle's notices go only to an issue the Actions bot opened with the title and marker,
never to a look-alike another login wrote. That holds against other logins only: a workflow on any pushed branch runs
as the same bot, so it could open a look-alike first, comment on or edit the real issue, or remove labels. The notice
quotes the PR's title in a code span and the check's steps in a fence nothing in them can close, so nothing in them
renders, links or mentions anyone. Kyle's link is the one live link from the check: which links count is
`linkOf` in `scripts/gate-check.mjs` (https, a host with nothing written before it, no markup characters, a length
cap), so the host it reads as is the host it opens. The title, link and steps are capped there so every notice
fits in one GitHub comment. The notice says checked only on `secondCheck`'s verdict for the merged head, over the
threads the pull request's own commits name and only the checks posted by the merge, so a later self-check, an
unnamed author or a pass posted after the merge is told to Kyle as not checked (`notify`). The checker line links the
checking thread, so Kyle can open it; a check run outside Amp has no thread to name and cannot be recorded. Two
merges at once may each open Kyle's issue; later notices go to the older one. Only a merge into main sends one, from main's own script,
and gate-guard runs only on a pull request into main. The check reads the commits from the event's base to the head,
and a base that lags the pull request's fork point brings main's own commits in: it fails closed, as
`GATE_CHECK_AUTHOR_UNKNOWN` or `GATE_CHECK_SELF`, and a rebase clears it.

A gated PR that was labelled and green before this record's guard landed keeps that green until something reruns
gate-guard, since a rerun reuses the old event. None was open when it landed, and a label put on since 2026-12-14
followed a second check in practice; to hold one to this record, remove the label and add it again.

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
