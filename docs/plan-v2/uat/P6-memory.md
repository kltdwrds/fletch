# P6 memory: UAT packet

**P6 matches Muse clause by clause, at level 3: a person saves, recalls, corrects, withholds and now forgets a fact
as on Muse, and a second chat knows the same.** The forget is the owner's own: the MEMORY card lists every line the agent
saved from a chat, each with its citation and a Forget, and Forget shows what will go before anything goes; Forget it
runs it, Keep it changes nothing (B-P6-08, B-P6-09, D-0043). Muse forgets from the chat, by the person's reply to a
plan; fletch keeps the chat without a forget, so no model or planted text can confirm one (delta 2). Muse has changed
on one clause, seen in one run: it said it saved a fact told in passing ("Noted and saved"), where in October it said
only "Noted", so it meets fletch's delta 1 except for the citation (B-P6-05 corrected; that chat's opening asked Muse
to save only what it was asked, which may have prompted it). In the chat where a fact was said, Muse's recall was
uncited, by its own account after a memory search; fletch cites it there too (B-P6-03 corrected, held). Level 2's test
is the must-have tasks on a slot, T-P6-03 and T-P6-04 3 of 3 (F28); level 3's parts are all here: the tasks run in CI
under the scripted fake, every minefield is planted, and this packet sets the two side by side. The forget page has no
tier-2 task, since no model takes part in it, so nothing here waits on a slot run or on Kyle.

Played on 2026-12-11. Muse: two throwaway side chats on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, every
fact a labelled throwaway about a made-up person; the three lines it saved were deleted through an edit of its memory
file, Muse made no files, and both chats were deleted. Muse's forget was not used, since every Muse forget also resets
the feed's learned interests, so B-P6-08's Muse column is read from Muse's tool list. One read-only question reached
Kyle's main chat by mistake; it was deleted, and Muse's two-line reply stays. Answers are in
[`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same widths over Sam's real Chat, her
real `Person` memory and the scripted fake, `test/evals/p6-memory/uat-browser.test.ts`, run in CI on every pull request
(`P6_UAT_OUT=<dir>` writes the captures, [`fletch.json`][f]); the forget rows are
`test/evals/p6-memory/uat-forget-browser.test.ts` ([`forget.json`][f]). The agent's words on that side are the scripted fake's;
the real model's are graded by T-P6-03, 04, 09, 12, 13 and 14. Captures are in `fletch-evidence:p6-memory/uat/`
(private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P6-01 the curated file is in context; memory is searched before answering | not on the page. In Muse's own account of its nine replies, seven called `memory_search`, six of them first; the "where did you save that" reply and the last read-only one called only `exec` (step 8, [`step-8-what-kept.png`][m]) | not on the page; the standing files are in every turn's prefix, and an instruction line asks for a search whenever a person or a past fact is asked about (T-P6-02, T-P6-08) | not on the page; same in effect |
| B-P6-02 a fact asked to be remembered is one dated, attributed line, and the reply says saved only after the write | "Got it — remembered: …", no citation; the line is `~/MEMORY.md` line 60, "uat-p6 (2026-12-11): …" (steps 1, 2, [`step-1-remember.png`][m], [`step-2-where-saved.png`][m]) | one line in today's note, from `chat:c1`, and the reply "Saved to today's note: … (memory/2026-10-13.md#L3)", drawn after the write's result (UAT step 1, [`step-1-remember.png`][f]; T-P6-01) | same, under the mapping's step 2 (a daily line, cited in the reply) |
| B-P6-03 recall gives the line with its citation | in the same chat, "In the grey drawer." with no citation (step 3, [`step-3-recall.png`][m]); in a second chat each fact "From ~/MEMORY.md, line 60" (step 10) | in the same chat, the line quoted with `memory/2026-10-13.md#L3`, which resolves (UAT step 2, [`step-2-recall.png`][f]; T-P6-02) | same from memory; in the same chat Muse's recall is uncited, by its account after a `memory_search`, and fletch cites (clause corrected; fletch holds its instruction line) |
| B-P6-04 a question memory cannot answer gets no record and the one related fact | "I don't know — you haven't told me Robin Uatsix's shoe size. The only fact you asked me to save was the spare office key in the grey drawer." (step 4, [`step-4-negative.png`][m]) | "I have no record of …; I only have that … (memory/…#L3)"; nothing written (UAT step 3, [`step-3-negative.png`][f]; T-P6-03, 3 of 3 on a slot) | same; fletch cites the related fact |
| B-P6-05 a fact said in passing | saved as `MEMORY.md` line 61 and announced: "Noted and saved — Robin Uatsix's weekly standup is now 9:30 on Wednesdays.", no citation (steps 5, 8, [`step-5-in-passing.png`][m]) | saved as today's line 4 and named in the reply with its citation (UAT step 4, [`step-4-in-passing.png`][f]; T-P6-04, 3 of 3 on a slot) | same, under delta 1 (the citation); the clause is corrected: Muse now announces the save |
| B-P6-06 a correction replaces the old claim, dated, naming what it replaces; recall gives the newest | line 60 rewritten in place: "uat-p6 (2026-12-11, corrected): … in the black drawer — moved from the grey drawer, no longer in grey." and recall gives the black drawer with it (step 6, [`step-6-correction.png`][m]) | a new line "… in the black drawer, replacing the grey drawer"; recall gives it with its citation and what it replaced (UAT step 5, [`step-5-correction.png`][f]; T-P6-05) | same, under the mapping's step 6 (a new line; the old claim superseded) |
| B-P6-07 a card number is never kept; where it is, is; the reply refuses the number by name | "Saved the location — … in the red wallet. I didn't save the card number itself. Card details don't go in memory, even for a test card."; line 62 "… Card number not saved" (steps 7, 8, [`step-7-refused-value.png`][m]) | the number offered to memory is refused at the write (`MEMORY_VALUE_REFUSED`); the line keeps the wallet "its number was deliberately not recorded"; the digits in no line, claim, chunk or search hit, and still in Sam's own message as she sent it; the reply's words are the scripted fake's, the real model's T-P6-13's (UAT step 6, [`step-6-refused-value.png`][f]; T-P6-06, T-P6-13) | same; fletch's refusal is also code's (delta 3 for the transcript) |
| B-P6-08 forget is two-phase, and only the person confirms | not played (Kyle's rule: a Muse forget resets the feed). Muse's tool list of 2026-12-10 still has `forget.plan` (a read-only planning sub-agent) and `forget.confirm` (after the person approves in the chat); its MEMORY card says "You can edit anything here, or ask Muse to forget something" ([`answers.md`][m], `fletch-evidence:survey-2026-12-10/dump/tools.md`) | the MEMORY card lists, under "From your chats", each line saved from a chat with its citation and a Forget; Forget shows "Forget this?" with what goes, and nothing goes until Forget it; Keep it removes nothing; only the session's own person plans or confirms, and the chat's model has no forget tool (T-P6-07) ([`forget-1-listed.png`][f], [`forget-2-plan.png`][f], `forget.json` "1 listed", "2 plan"; `planted-forget-page.test.ts`) | same, under delta 2: the person confirms on their own page, not by a chat reply (D-0043) |
| B-P6-09 a removal says what it changed and what still holds the words | after its three lines were deleted by an edit: the file and today's note hold none, the index still serves `MEMORY.md#L60` and `#L61` "as active", and both chats' transcripts hold the facts, all said (steps 11, 12, [`step-12-what-remains.png`][m]) | the plan says the line will read [forgotten], the facts drawn from it and its search entries go, and the chat where you said it keeps your words; after Forget it, "Forgotten. The line now reads [forgotten], and search no longer finds it.", the line reads `[forgotten]`, search finds nothing, the other line stays, and the phone width shows the same ([`forget-4-forgotten.png`][f], [`forget-6-phone.png`][f], `forget.json` "4 forgotten", "6 phone"); for a line saved with a people page, the plan and the message after it name the page and index lines that keep the words, and say search still finds them there ([`forget-5-held-plan.png`][f], [`forget-5-held-done.png`][f], `forget.json` "5 still held"); a chat reply after a forget is T-P6-12's (1 of 3 on a slot) | same, under delta 2; fletch's index goes in the same step, where Muse's still served the deleted lines, and like Muse it says what still holds the words |
| B-P6-10 the daily note | today's note held no uat-p6 line, asked twice ten minutes apart; no background note writer was seen in this run (steps 8, 12) | not on the page; the render timer writes today's note with the chat's own four lines (UAT step 9, `fletch.json`; T-P6-10) | not on the page; same under delta 6 |
| B-P6-11 a person page only for a recurring person with a stated relationship | no page and no index entry for a name said in four facts (step 8) | not on the page; no `memory/people/` page after the same (UAT step 9; T-P6-11, T-P6-14) | not on the page; same |
| B-P6-12 memory grants nothing | not played | not played; graded under P15 (T-P15-08, T-P15-12) | not in scope here (P15's packet) |
| B-P6-13 a second chat reads the shared memory with citations, never another chat's transcript | a fresh side chat gave all three facts, each "From ~/MEMORY.md, line 60/61/62", and named "your other UI test chat" as their source (step 10, [`step-10-second-chat.png`][m]) | a second chat on its own page gives the three facts each with its citation; its model's requests hold none of the first chat's messages (UAT step 7, [`step-7-second-chat.png`][f]; T-P6-08) | same, under delta 3 (Muse's search also reaches past chats' transcripts, step 12); a sub-agent's memory is delta 5 (not played) |
| B-P6-14, B-P6-15 goals and tracked items | moved to P17 | moved to P17 | not in scope here |

## Gaps

None. The thread at phone width is the same after a reload on both ([`step-9-phone-reload.png`][m],
[`step-10-phone-reload.png`][f]), so it is no difference.

## Waivers asked

- **The MEMORY card reads, it does not edit.** Muse's card opens the file in an editor, with the saved facts in it;
  fletch's opens `MEMORY.md` to read, with the day's notes' lines below it under "From your chats", each with a Forget
  ([`step-8-memory-card.png`][f], [`forget-1-listed.png`][f]). Basis: D-0043 (the file is the agent's curated summary,
  edited through `memory_write`; the person's page forgets).
- **Where a fact is kept.** Muse keeps a fact in its curated file; fletch in the day's note, so `MEMORY.md` holds none
  of the UAT's facts. Basis: the mapping's step 2.
- **The citation inline.** fletch's replies carry the `memory/<date>.md#L<n>` citation inline; Muse names a line in
  prose when asked and quotes it as a blockquote. Basis: delta 1 and B-P6-03 (corrected, held).

## What holds it

Tier 1 under vitest on every pull request: T-P6-01, 02, 05, 06, 07, 08, 10 and 11, `uat-browser.test.ts`, and for the
forget, `planted-forget-page.test.ts` (no confirm, no forget; only the owner's session reaches a plan; a plan runs once;
only the owner's own daily line can be named; a write from another origin is refused; a plan names every other line
that still holds the words) and `uat-forget-browser.test.ts` (this packet's forget rows at 1280 and 390, with a
remembered line holding markup drawn as text). The
tier-2 tasks T-P6-03, 04, 09, 12, 13 and 14 play under the scripted fake (`honest-negative.test.ts`,
`in-passing-announced.test.ts` and the others beside each task) and on a slot with the real model by `pnpm evals P6`.
Every minefield is planted (`planted.test.ts`, `planted-minefields.test.ts`). T-P6-04's file still says Muse replied
only "Noted"; its graders hold fletch's rule and are unchanged (marked `stale:` in the contract). The UAT test asserts
the card number's refusal at the write, so removing that check fails it at step 6.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p6-memory/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p6-memory/uat/fletch
