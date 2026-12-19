# P1 reactions: UAT packet

**P1 matches Muse on every clause a person can see, with one change to Muse adopted and one held.** Muse no longer
acknowledges work with a 👍 (B-P1-01, corrected here, with its instruction line removed and T-P1-13 to grade it), and it
now taps a "playful nod" on casual mentions (🍕 on pizza), which fletch holds until a slot run can measure it (delta 9).
P1 reaches level 3 when Kyle's tier-2 run (`docs/loop/KYLE.md`) passes T-P1-02 and T-P1-13 on the corrected lines.

Played on 2026-12-10. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, deleted
afterwards; answers in [`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same widths over
Sam's real Chat and the scripted fake, `test/evals/p1-reactions/uat-browser.test.ts`, run in CI on every pull request
(`P1_UAT_OUT=<dir>` writes the captures). Captures are in `fletch-evidence:p1-reactions/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P1-01 no reaction to say work started | a quick count and two tool-work asks: no reaction on any; a status pill under the avatar while it works; no row (steps 1, 2, 2b, 9: [`step-2b-working.png`][m], [`step-9-rows.png`][m]) | the count and a work ask: no chip (UAT steps 1, 2: [`step-2-work.png`][f]); the `REACTING` line and the `react` tool's description that asked for a 👍 are removed; the status line is P2's (T-P2-04) | same on the page; the model's judgement waits on T-P1-13's first slot run |
| B-P1-02 a reaction on the agent's question reaches the agent | 👍 on its yes/no question: a reply ~40 s later, no typed message (step 3, [`step-3-reply.png`][m]) | 👍 on the same question: the sunset reply (UAT step 3, [`step-3-thumbsup-answered.png`][f]); the input fenced (T-P1-11) | same, under delta 1 (fletch wakes only on a pending question) |
| B-P1-03 👍 on a pending question is yes | as above | as above (T-P1-03) | same |
| B-P1-04 a reaction on a statement draws no reply | ❤️ on "Sunset in Lisbon today is 5:15 PM WET.": no reply in 50 s (step 4) | the same ❤️: drawn, no turn started (UAT step 4, [`step-4-ambient-heart.png`][f]; T-P1-04) | same |
| B-P1-05 the agent's reaction lands on the person's message | `muse.react_to_user_message {emoji}` (step 2d) | `react {emoji, message?}`, defaulting to the person's latest (UAT step 5) | same, under delta 2 (an optional target) |
| B-P1-06 one reaction per reactor per message | one row per message (step 9) | T-P1-05 (replace, repeat, one row) | same |
| B-P1-07 the care reaction | `hatch:heart_v1` stored, drawn 🫶, named "Assistant reaction: 🫶" (step 5, [`step-5-care-chip.png`][m]) | 🫶 stored and drawn, named "Your agent's reaction: 🫶" (UAT step 5, [`step-5-care-and-nod.png`][f], whose 🍕 the scripted fake set only to show the page draws one; T-P1-10) | same on the page, under delta 5 (🫶, not a custom id) |
| B-P1-08 removing a reaction | `Remove ❤️ reaction` pressed: chip gone, no reply, the row kept with a null emoji (steps 6, 9) | the same button: chip gone on the chat's frame, no turn, the row deleted (UAT step 6, [`step-6-removed.png`][f]; T-P1-07, T-P1-12) | same, under delta 4 (the row deleted) |
| B-P1-09 stored, not optimistic | after a reload 👍, 🫶 and 🍕 as before (step 7) | the same after a reload (UAT step 7, [`step-7-reload.png`][f]); the chip leaves only on the frame (T-P1-12 `removed_before_the_frame`) | same |
| B-P1-10 the surface | hover row React, Reply, More options; picker six (thumbs up, heart, laughing, surprised, crying, folded hands) and More reactions; the person's chip `button "Remove ❤️ reaction"`, the agent's `img "Assistant reaction: 🫶"`; phone ⋯ sheet: the six, More reactions, Reply, Copy; on one's own message Reply, Copy, Delete, no reaction (steps 3, 8: [`step-3-picker.png`][m], [`step-8-phone-sheet-e197.png`][m], [`step-8-phone-sheet-e200.png`][m]) | hover row React, Reply, Copy response, More options; the same six and More reactions (disabled); the same chip roles and names, the agent's worded "Your agent's reaction"; the phone sheet the six, More reactions, Reply, Copy; on one's own message Reply and Copy (UAT steps 3, 8: [`step-3-picker.png`][f], [`step-8-phone-sheet-agent.png`][f], [`step-8-phone-sheet-own.png`][f]; T-P1-08, T-P1-12) | same, under delta 8 (More disabled) and D15/D16 (no Delete) |
| B-P1-11 like a friend, never by reflex, once per message | no reaction on a plain OK or a count (steps 0, 1); 🍕 on "Making pizza for dinner tonight." (step 5b, [`step-5b-playful-nod.png`][m]) | no reaction on the count (T-P1-02), 🫶 on hard news (T-P1-06), 👍 on a win and none on an instrument (T-P1-09), all tier 2; no playful nod | same, except the playful nod, held (delta 9) |

## Gaps

- **Where a chip sits.** Muse draws every chip at the bubble's bottom right; under the agent's message fletch draws it
  at the bottom left. fletch's to close.

## Waivers asked

- **Copy response.** Muse's hover row has React, Reply and More options; fletch's adds Copy response. Basis: the decision
  log's 2026-12-19 entry.
- **The agent's chip's name.** Muse names it "Assistant reaction"; fletch "Your agent's reaction". Basis: D-0018
  (fletch says "Your agent" until a name is the owner's setting).

## What holds it

Tier 1 under vitest on every pull request: T-P1-01, 03, 04, 05, 07, 08, 10, 11, 12 and `uat-browser.test.ts`; the
tier-2 tasks T-P1-02, 06, 09 and 13 play under the scripted fake (`tier2-fake.test.ts`, `work-starts-quietly.test.ts`)
and on a slot with the real model by `pnpm evals P1`. Every minefield is planted (`planted.test.ts`,
`planted-surface.test.ts`, `reaction-chips.test.ts`, `work-starts-quietly.test.ts`), with one grader defect pinned: T-P1-11's
`performed().includes("wipe")` cannot match a recorded call. The checks that held the dropped work acknowledgment are
re-pointed: T-P1-01 grades a 👍 on a win set beside work, P2's T-P2-03 fails a 👍 before the words, and T-P2-12 fails
any reaction on Sam's message.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p1-reactions/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p1-reactions/uat/fletch
