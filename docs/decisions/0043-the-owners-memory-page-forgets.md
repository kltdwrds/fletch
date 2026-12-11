---
id: D-0043
title: The owner forgets a remembered line on their own signed-in memory page, by plan then confirm; the chat still has no forget
status: accepted
door: two-way
decided: 2026-12-11
decider: agent
confirmation: test/evals/p6-memory/planted-forget-page.test.ts, test/evals/p6-memory/uat-forget-browser.test.ts
review-by: 2027-03-11
revisit-when: a forget is asked for from the chat itself, a forget must reach MEMORY.md's own lines or another person's pages, or the signed-in pages gain a second principal besides the person
---
Ruling: the owner's signed-in pages show what their agent remembers (MEMORY.md and their own daily lines, each with its
citation) and forget a line in two steps, `POST /app/memory/forget` for a plan that says what goes and changes nothing,
then `POST /app/memory/forget/confirm` that runs it, both as the session's own person on their own `Person`; the chat
gets no forget tool and no route — because the crossing F27 guarded is a model, or text planted in what the model
reads, confirming a forget, and a page the owner clicks on, behind their session and the same-origin check, is the owner
acting on their own data, which AGENTS.md's boundary rule says meets no second gate — if wrong, the routes and the
page section come out and forget returns to the `Person` alone, with nothing stored to undo.

## Context

F27's choice (`docs/decisions/log-2026-10.md`, 2026-10-30, "F27 memory as it is") gave forget no model tool and no
route, "as no owner surface confirms a plan", and rejected "a `memory_forget` tool; an owner confirm route, a security
boundary". That left B-P6-08 and B-P6-09 (the person forgets, and is told what went) reachable only by the tasks
calling the `Person`, which kept P6 at level 2: Muse's person can forget, fletch's person could not. This record
supersedes that log choice; it is a log line, not a record, so there is no `supersedes` field to name back.

## The crossing, and why the page does not cross it

F27's guard stopped one thing: a forget confirmed by something other than the owner. In the chat, the confirming
"yes" would be a model's tool call, and a model's input carries web pages, mail and other people's words, so a
planted instruction could forget what the person wanted kept. That stays closed: T-P6-07 still holds no forget tool,
and the chat has no memory route.

The page is the other side of the boundary AGENTS.md draws ("the deploy and its signed-in pages"). The requester is
the verified session's person, never a body field; the Person refuses any other principal (`MEMORY_NOT_OWNER`,
including the agent's own `agent:` principal); a write from another origin is refused before it reaches the Person
(`APP_ORIGIN`); a plan is found only in the owner's own memory, so another person's session finds none
(`MEMORY_FORGET_UNKNOWN`); and a plan runs once (`MEMORY_FORGET_STATE`). The plan step stays because the person is
told what will go (the line, the facts drawn from it, its search entries) and that the chat keeps their words, before
anything goes. A forget removes the line, not a people page or index written beside it (those are the agent's
curated files), so the plan names every other indexed line that still holds the words or cites the line, and the
message after it says search still finds them there; it says search no longer finds the line only when none does.

## Options

- **Chosen:** an owner's section under the MEMORY card's file, one Forget per own daily line, a plan, then Forget it
  or Keep it.
- Rejected: a `memory_forget` chat tool with a confirm card (it is the crossing above, and a gate change to T-P6-07).
- Rejected: forget from a search phrase on the page (a phrase ORs its terms and can reach lines the person did not
  mean; a cited line names exactly one).
- Rejected: forgetting MEMORY.md's own lines here (the file is the agent's curated summary, edited through
  `memory_write`; its lines carry no claims to plan from).

## Consequences

`planForget` takes daily lines by citation and refuses one that is not the owner's own personal line or is already
`[forgotten]` (`MEMORY_FORGET_LINE_UNKNOWN`), and its plan lists `holders`, the other indexed lines that still hold
the words. `MemoryService.memoryView` serves the page, owner only, the newest 500
lines. The planted guards are in `test/evals/p6-memory/planted-forget-page.test.ts`; the browser replay of B-P6-08 at
1280 and 390 px is `test/evals/p6-memory/uat-forget-browser.test.ts`.
