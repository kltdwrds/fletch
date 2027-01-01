---
id: D-0052
title: fletch's second check and authors can be Duet threads, not only Amp threads
status: accepted
door: two-way
decided: 2027-01-01
decider: orchestrator
confirmation: scripts/gate-check.test.mjs, scripts/gate-check.mjs
revisit-when: fletch gains a second GitHub identity for its checker, or the loop moves again
---
Ruling: a thread id on a commit's `Thread:` trailer or a check's `Checker:` line may be an Amp thread (`T-` and a
UUID) or a Duet thread, by its root message id (`cmsg_`), each told apart the same way D-0045 tells Amp threads apart
— because fletch's Amp use stopped on 2027-01-01 ("Stop all fletch amp use"; the plan ends on January 9) and Kyle
chose to rebuild fletch's checks in Duet ("Rebuild them here"), while D-0045's check read only Amp ids, so no gated
change could merge — if wrong, the regex goes back to Amp ids and gated changes wait for an Amp checker.

## What changes

- `THREAD` in `scripts/gate-check.mjs` reads a `cmsg_` id of 16 to 64 letters and digits beside an Amp id. The id
  must end at a space, the end of the line or closing punctuation: an id cut short (`cmsg_01YF…`) or broken by a
  stray character is no id, so a check naming one fails and a commit naming one names no thread.
- Claude session ids (`cse_`, `session_`) are not accepted. A Claude thread has both a `cmsg_` id and a session id,
  and nothing here can tie the two together, so accepting both would let one thread sign its own work as another.
- Ids are compared in any letter case, and a checker whose id starts an author's id (or the other way round) counts
  as that author. Each can only turn a pass into a fail.
- Every id on a trailer line counts as an author, not only the first.
- A Duet thread writes its thread's root `cmsg_` id, on its commits and on its check, so the same thread is always
  written the same way.
- Kyle's notice links an Amp checker to its thread as before; a Duet checker has no public page, so the notice names
  its id, as written, in a code span.

## What it holds, and what it does not

The same as D-0045: every agent still posts as the owner's login, so the ids are the threads' own words. It catches a
self-check or a stale one made by mistake; it does not stop a thread that names another thread.

## Bootstrap

This change is itself gated, and main's check reads only Amp ids, so no Duet thread can pass it. It merges once, by
Kyle, under his ruleset bypass, after a second Duet thread has posted its check. Every gated change after it merges
the usual way.
