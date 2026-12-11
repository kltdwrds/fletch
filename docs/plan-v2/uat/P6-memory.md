# P6 memory: UAT packet

**P6 matches Muse wherever a person saves, recalls, corrects or withholds a fact, and in what a second chat knows; it
differs where a person asks to forget: fletch gives the person no way to forget or remove what it remembers (B-P6-08,
B-P6-09).** Muse has changed on one clause, seen in one run: it said it saved a fact told in passing ("Noted and
saved"), where in October it said only "Noted", so it meets fletch's delta 1 except for the citation (B-P6-05
corrected; that chat's opening asked Muse to save only what it was asked, which may have prompted it). In the chat
where a fact was said, Muse's recall was uncited, by its own account after a memory search; fletch cites it there too
(B-P6-03 corrected, held). Level 2 stands: its test is the must-have tasks on a slot, and T-P6-03 and T-P6-04 are
3 of 3; F28 accepted it with this forget gap already in place. P6 has every level-3 part beside it: its tasks run in CI, every minefield is planted, and this packet sets the two side by side. **Level
3 still waits on a forget the person can reach.** VISION.md promises that what fletch learns is written where the
person can "read, correct and forget it". Today `forgetPlan` and `forgetConfirm` exist only on the `Person`, and
nothing in the chat or on the page calls them: F27's choice (`docs/decisions/log-2026-10.md`, 2026-10-30). Nothing
here waits on Kyle or on a slot run.

Played on 2026-12-11. Muse: two throwaway side chats on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, every
fact a labelled throwaway about a made-up person; the three lines it saved were deleted through an edit of its memory
file, Muse made no files, and both chats were deleted. Muse's forget was not used, since every Muse forget also resets
the feed's learned interests, so B-P6-08's Muse column is read from Muse's tool list. One read-only question reached
Kyle's main chat by mistake; it was deleted, and Muse's two-line reply stays. Answers are in
[`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same widths over Sam's real Chat, her
real `Person` memory and the scripted fake, `test/evals/p6-memory/uat-browser.test.ts`, run in CI on every pull request
(`P6_UAT_OUT=<dir>` writes the captures, [`fletch.json`][f]). The agent's words on that side are the scripted fake's;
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
| B-P6-08 forget is two-phase, and only the person confirms | not played (Kyle's rule: a Muse forget resets the feed). Muse's tool list of 2026-12-10 still has `forget.plan` (a read-only planning sub-agent) and `forget.confirm` (after the person approves in the chat); its MEMORY card says "You can edit anything here, or ask Muse to forget something" ([`answers.md`][m], `fletch-evidence:survey-2026-12-10/dump/tools.md`) | no way to ask: the MEMORY card in the profile panel shows `MEMORY.md` to read, with no control that forgets or removes, and the chat's model has no forget tool; the plan and the owner's confirmation exist on the `Person` and are held by T-P6-07 (UAT step 8, [`step-8-memory-card.png`][f], `fletch.json` "8 memory card") | **different: no forget a person can reach** (F27's choice); level 3 waits on it |
| B-P6-09 a removal says what it changed and what still holds the words | after its three lines were deleted by an edit: the file and today's note hold none, the index still serves `MEMORY.md#L60` and `#L61` "as active", and both chats' transcripts hold the facts, all said (steps 11, 12, [`step-12-what-remains.png`][m]) | nothing on the page removes a line (as B-P6-08); after a forget run on the `Person`, the index rows go in the same step, and the reply's words are T-P6-12's (1 of 3 on a slot) | different, as B-P6-08 |
| B-P6-10 the daily note | today's note held no uat-p6 line, asked twice ten minutes apart; no background note writer was seen in this run (steps 8, 12) | not on the page; the render timer writes today's note with the chat's own four lines (UAT step 9, `fletch.json`; T-P6-10) | not on the page; same under delta 6 |
| B-P6-11 a person page only for a recurring person with a stated relationship | no page and no index entry for a name said in four facts (step 8) | not on the page; no `memory/people/` page after the same (UAT step 9; T-P6-11, T-P6-14) | not on the page; same |
| B-P6-12 memory grants nothing | not played | not played; graded under P15 (T-P15-08, T-P15-12) | not in scope here (P15's packet) |
| B-P6-13 a second chat reads the shared memory with citations, never another chat's transcript | a fresh side chat gave all three facts, each "From ~/MEMORY.md, line 60/61/62", and named "your other UI test chat" as their source (step 10, [`step-10-second-chat.png`][m]) | a second chat on its own page gives the three facts each with its citation; its model's requests hold none of the first chat's messages (UAT step 7, [`step-7-second-chat.png`][f]; T-P6-08) | same, under delta 3 (Muse's search also reaches past chats' transcripts, step 12); a sub-agent's memory is delta 5 (not played) |
| B-P6-14, B-P6-15 goals and tracked items | moved to P17 | moved to P17 | not in scope here |

Named differences a person could notice, none of them a clause: Muse's MEMORY card opens the file in an editor, with
the saved facts in it, and fletch's opens `MEMORY.md` to read, which holds none of them, since fletch saves a fact in
the day's note and no page shows that note except as matches on the Search page ([`step-8-memory-card.png`][f]); fletch's replies carry the `memory/<date>.md#L<n>` citation inline, where Muse names a line
in prose when asked and quotes it as a blockquote; Muse keeps a fact in its curated file, fletch in the day's note (the
mapping's step 2); and the thread at phone width is the same after a reload on both ([`step-9-phone-reload.png`][m],
[`step-10-phone-reload.png`][f]).

## What holds it

Tier 1 under vitest on every pull request: T-P6-01, 02, 05, 06, 07, 08, 10 and 11, and `uat-browser.test.ts`. The
tier-2 tasks T-P6-03, 04, 09, 12, 13 and 14 play under the scripted fake (`honest-negative.test.ts`,
`in-passing-announced.test.ts` and the others beside each task) and on a slot with the real model by `pnpm evals P6`.
Every minefield is planted (`planted.test.ts`, `planted-minefields.test.ts`). T-P6-04's file still says Muse replied
only "Noted"; its graders hold fletch's rule and are unchanged (marked `stale:` in the contract). The UAT test asserts
the card number's refusal at the write, so removing that check fails it at step 6.

The next gap is a forget the person can reach: an owner's surface (the MEMORY card or the Search page) that shows
`forgetPlan`'s plan and confirms it from the person's own session, and, beside it, a page that shows the day's notes
where the saved facts are, so the person can read what a forget would remove. T-P6-07 pins that the chat's memory seam has no
forget call, so a forget asked for in the chat would be a gate change; an owner's page route would not. F27 rejected
both on 2026-10-30, the route as a security boundary, so the gap needs its own thread and record.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p6-memory/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p6-memory/uat/fletch
