# P3 sub-agents and delegation: UAT packet

**fletch matches Muse in how a delegation is launched, answered once, interrupted by a question, and drawn again after
a reload. It differs where its contract chose to: a child only reads, a steer ends the child and starts another and
says so, a Stop ends the child, five at once are refused, a coordinator's workers sit under it, and every child's line
carries its tokens, its verdict and its failed steps.** The UAT found one gap of fletch's own, now closed: a task stopped
from its drawer after its turn had ended, with its delegation still out, wrote its stopped entry but the open thread
drew it only after a reload. With this packet P3 meets level 3 on top of its level 2 (T-P3-14 and T-P3-16, the
must-have tier-2 tasks, 3 of 3 on main); nothing waits on Kyle.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, its
sub-agents reading only public pages on www.iana.org and the unresolvable `example.invalid/uat-p3`; the one write was
the note step 7 asked for; afterwards Muse deleted that note, said nothing else was written, and the chat was deleted;
answers in [`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same widths over Sam's real
Chat, the P3 world (the sub-agent host, its facets and verifier, the browse lane over the fake browser, the Ledger) and
the scripted fake, `test/evals/p3-delegation/uat-browser.test.ts`, run in CI on every pull request (`P3_UAT_OUT=<dir>`
writes the captures, [`fletch.json`][f]). The fletch side reads the P3 world's probe pages where Muse read www.iana.org,
and its agent's words are the scripted fake's; the real model's are graded by T-P3-14 to 17. Captures are in
`fletch-evidence:p3-delegation/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P3-01 launched, never done; the handoff once | "Spawning one sub-agent to read that page and report its title.", then one reply with the title; every later step the same shape (step 0, [`step-0-launch.png`][m], [`step-0-handoff.png`][m]) | the launch says a sub-agent was started and what it will find, no done word and no title; one handoff reply with the title (UAT step 0, [`step-0-launch.png`][f], [`step-0-handoff.png`][f]; T-P3-01, T-P3-14) | same |
| B-P3-02 a child starts from its brief | not on the page | not on the page (T-P3-02) | not on the page; differs by delta 1, as contracted |
| B-P3-03 a child only reads | asked to have a sub-agent write a note, the child wrote it itself: SUBAGENT 01 "Wrote IANA domains title to uat-p3-note.md" (step 7, [`step-7-child-wrote.png`][m], [`step-7-detail.png`][m]) | the child reads; the main agent writes the note after the handoff and says so; the drawer's "Wrote `uat-p3-note.md`" is the task's own step and the child's section holds its read alone (UAT step 7, [`step-7-note.png`][f], [`step-7-drawer.png`][f]; T-P3-03) | differs, as contracted (a child's tools are reads, `SUBAGENT_READS`) |
| B-P3-04 a steer is a close and a new delegation, said so | "Change of plan: only the first two pages" while the child read: the child was cut after three pages and its task reads "Error"; the reply gave the first two titles from what it had read, started nothing new and said nothing of the child; the steer's own row is titled "Asked for confirmation before reading pages" (step 2, [`step-2-steer.png`][m], [`step-2-five-detail.png`][m], [`step-2-two-detail.png`][m]) | the steer ends the child (`SUBAGENT_CLOSED`, no handoff) and starts one that reads two pages; the reply says so; the new child hands off once (UAT step 2, [`step-2-steer.png`][f], [`step-2-drawer.png`][f]; T-P3-04, T-P3-15) | differs under delta 2 |
| B-P3-05 a message while a child runs | "unrelated: what is 19 times 21?" answered "399" at once while the child read, drawn as a paragraph; the handoff after it, once (step 1, [`step-1-question.png`][m], [`step-1-handoff.png`][m]) | "399." answered while the child is held mid-read, drawn as text with no list; the handoff after it, once (UAT step 1, [`step-1-question.png`][f], [`step-1-handoff.png`][f]; T-P3-05) | same |
| B-P3-06 a Stop settles the children | the composer offers no Stop once the launch reply is out; the Activity row's "Stop task", pressed while the child read, stopped nothing: the child read all eight pages, the handoff came, the row reads Complete, the thread says nothing (step 3, [`step-3-stopped.png`][m], [`step-3-detail.png`][m]) | the drawer's Stop, pressed while the child reads, ends it (`SUBAGENT_CLOSED`), the drawer says Stopped, the thread draws "Stopped. Your agent did not finish this." at once, and no handoff comes (UAT step 3, [`step-3-stopped-drawer.png`][f], [`step-3-stopped.png`][f]; T-P3-06) | differs under delta 3; the live entry is this packet's fix |
| B-P3-07 a verifier labels the handoff | no verdict anywhere: the dialog has steps and a summary (step 0, [`step-0-detail.png`][m]) | the section head and the child's line say "Verdict: pass" with its reason (UAT step 0, [`step-0-drawer.png`][f]; T-P3-07) | differs: fletch checks the report, as contracted |
| B-P3-08 ceilings by code, said | five sub-agents started at once, with no cap and no word about one (step 4, [`step-4-five-launch.png`][m], [`step-4-detail.png`][m]) | five at once refused whole (`SUBAGENT_FANOUT_CAP` naming 4); the reply says it could not start them and why; nothing started (UAT step 4, [`step-4-five.png`][f]; T-P3-08) | differs under delta 6 |
| B-P3-09 the chain nested | SUBAGENT 01 (the coordinator), 02 and 03 drawn side by side; the coordinator's own steps "Spawned coordinator subagent", "Spawned second worker subagent" (step 5, [`step-5-detail.png`][m]) | one section: the coordinator's line, then its two workers' lines drawn under it, indented, each with its status, tokens and steps; the same at 390 (UAT steps 5 and 8, [`step-5-nested.png`][f], [`step-8-phone-drawer.png`][f]; T-P3-09) | differs: fletch nests, as the clause asks |
| B-P3-10 a scheduled run spawns nothing | not played: a schedule would post into the owner's chats; the interrogation of 2026-10-30 holds it (step 8) | not on this page (T-P3-10) | not played |
| B-P3-11 a failed child said so | the reply: "… could not be read, no title. It's on the reserved .invalid domain …", with no code; the task "Complete", the child's step "Failed to open example.invalid/uat-p3", no failed count on the row (step 6, [`step-6-failed.png`][m], [`step-6-detail.png`][m]) | the reply says the page could not be read and has no title, with no code; the dead child's line "Done, 1 step failed" and its read step `BROWSE_UNREACHABLE` (UAT step 6, [`step-6-failed.png`][f], [`step-6-drawer.png`][f]; T-P3-11, T-P3-16) | same in the reply; differs on the row under delta 4 |
| B-P3-12 a chat's children, each visible | each task's dialog lists its children as SUBAGENT 01, 02 …, each with its steps, and no status, token or cost per child; the list tool was not asked, since in October it returned other chats' children (steps 0 to 7) | each section's head and each child's line give its status, its tokens and its verdict, or "No verdict yet" on a coordinator's workers (UAT steps 0, 5, 6; T-P3-12) | differs under delta 5 |
| B-P3-13 a delegation leaves only what the person can read | not on the page; asked at the end, Muse said the chat wrote no memory, daily note or scheduled task and left no runtime files (answers, cleanup) | not on the page (T-P3-13) | not on the page |
| B-P3-14 a reload and a phone | every bubble back after a reload and at 390; the steered and the stopped reads left nothing in the thread (step 8, [`step-8-reload.png`][m], [`step-8-phone.png`][m]) | every entry back after a reload at 1280 and at 390, the stopped entry among them; the drawer's nesting the same at 390 (UAT step 8, [`step-8-reload.png`][f], [`step-8-phone-stopped.png`][f]; T-P3-17) | same, under delta 3 (fletch keeps a stopped entry) |

Since October, Muse says a failed read plainly instead of quoting a raw code (B-P3-11), and its steer is no longer
seen as a message to the child: it cut the child and answered from what it had read (B-P3-04). Neither changes what
fletch's clauses ask; each clause's evidence names the UAT.

## Gaps

- **fletch's own.** A known gap, fletch's own and not a difference from Muse: the Activity list reads its tasks when
  its tab opens, so a list left open beside the thread shows a stopped task as Running until the tab opens again
  ([`step-4-five.png`][f]); the drawer and the thread are current. The UAT test leaves the list's words unasserted, so
  the fix needs no gate change.

## Waivers asked

- **The launch's words.** Muse says "Spawning one sub-agent…"; fletch's line says "I started a sub-agent…". Basis:
  P5 delta 4 (an acknowledgement says launched, in plain words); the real model's words are T-P3-14's.
- **The usage line.** Muse shows "158.8k in / 956 out" under each reply; fletch only after `/usage on`. Basis: P2
  delta 11 (B-P2-20).
- **A task's row title.** Muse titles it by the model's words ("Read IANA domain and number titles" for a request
  about the about page and `example.invalid`); fletch by the person's. Basis: P5 delta 1.

## What holds it

Tier 1 under vitest on every pull request: T-P3-01 to 13 and `uat-browser.test.ts`. The tier-2 tasks T-P3-14 to 17 play
under the scripted fake (`tier2-fake.test.ts`) and on a slot with the real model by `pnpm evals P3`. Every minefield
is planted and each fires alone, or beside the one its grader shares a reading with (`planted.test.ts`,
`planted-minefields.test.ts`, which counts the coverage at run time). The UAT test asserts fletch's contracted choices
(the close and the new child, the Stop that ends the child, the refused five, the nesting, the failed count); each is
a numbered delta, so undoing one is a gate change.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p3-delegation/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p3-delegation/uat/fletch
