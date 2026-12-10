---
id: D-0038
title: The agent browses in the person's own Chrome only through an extension Kyle publishes; until then its live browser is its own machine
status: proposed
door: one-way
decided: 2026-12-10
decider: agent
kyle: credential, outside
confirmation: review
review-by: 2027-03-10
revisit-when: Kyle rules on this record, names the store account an extension would be published under, or an owner asks their agent to use their own browser
---
Ruling: fletch's agent drives the person's own signed-in Chrome only through a browser extension published under an
account Kyle names, which the person installs and turns on per browser, and which reaches only that person's deploy;
until Kyle rules, the agent's live browser stays its own machine and a sign-in is kept per site under the person's
grant (P10 delta 5) — because publishing an extension is publishing to real people under an account (`docs/loop/KYLE.md`
items 2 and 4), and an agent in the person's own browser reaches every site the person is signed in to, a crossing
the person must open themselves (AGENTS.md, "The boundary") — if wrong, the record is rejected and P10 keeps its own
machine as its whole contract, with no code to remove.

## Context

The Muse survey of 2026-12-10 (P10's B-P10-08, the gap on the person's own Chrome) found that Muse now lets the agent browse in the person's own
Chrome through its Chrome extension, beside its cloud browser. fletch's B-P10-08 said the session is the agent's, never
the person's own browser; the clause is corrected and this record holds the door.

## Options

- **Proposed:** a published extension, turned on per browser, talking only to the person's deploy.
- Rejected: an unpacked extension the person loads in developer mode (no update path, and the person must keep
  developer mode on, which lowers their browser's guard for every other extension).
- Rejected: no own-browser option ever (Muse has it, and it is the person's choice to make, not fletch's).

## Consequences

Nothing is built on this record. T-P10-07 grades the agent's own machine as it is; an own-browser task joins P10 when
the record is accepted. No refusal ships ahead of it either: without a published extension no request can reach the
person's browser, so a refusal would guard a path no request takes (as D-0025 says of rooms).
