# P21 chat core: UAT packet

**P21 matches Muse where a person can see it.** A sent file or photo is its own item above the person's words, live and
after a reload, and the model's `[attachment …]` line never shows. A staged photo is a preview tile with Remove, and
nothing uploads until the send. A sent photo carries a spinner until its upload is in, and a second send waits its
turn. The agent's replies are drawn as Markdown. One gap is fletch's to close: a staged non-image file is a pill with
its name, where Muse draws a tile with a file icon. No clause changed. **Level 3's conditions are met.** The four tier-1
browser tasks pass in CI, every minefield is planted, and the tier-2 task T-P21-05 passed 3 of 3 on Muse Ember 1.1 at
`d5d31b0c` (staging's build, on a throwaway copy). **One Muse side is attested, not captured:** B-P21-03's spinner and
the view after a reload rest on Kyle's report of 2026-12-14, and a Muse session with a sign-in can capture them.

The fletch side was played on 2026-12-20. The Muse side reuses captures from earlier UATs that show the same surfaces,
played in Chrome on Kyle's Muse account at 1280 x 800 on 2026-12-11: P11's step 10 (a sent text file) and step 11 (a
bulleted reply), and P13's step 1 (a staged file with its remove control, and a numbered reply with a link). Their
answers are in [`p11-files/uat/muse/answers.md`][m11] and [`p13-voice-audio/uat/muse/answers.md`][m13], and both chats
were deleted then. No new Muse chat was opened, because this orb holds no Muse sign-in. Two things have no Muse
capture: a sent image with its spinner, and the view after a reload. Both rest on Kyle's side-by-side report of
2026-12-14, the contract's attested evidence.

fletch: the shipped page in hermetic Chromium at 1280 x 800 and 390 x 844, over Sam's real Chat and her real
attachments route, with the scripted fake as the model. It is `test/evals/p21-chat-core/uat-browser.test.ts`, run in CI
on every pull request, and every step checks chat core's two rules for the thread (`expectBubbles`).
`P21_UAT_OUT=<dir>` writes the captures and [`fletch.json`][f]. The asks are about a garden bed, kept apart from the
tier-2 prompt (a day hike). The captures are in `fletch-evidence:p21-chat-core/uat/fletch/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P21-01 each attachment its own item above the words, an image as itself, a file as name and kind; never the model's line, live or after a reload | a sent `uat-p11-probe.txt` drawn as its own item, a tile with a code icon, the name and "Text", above the words' bubble; the words alone in the bubble (P11 step 10, [`step-10-upload.png`][m11]); an image as itself and after a reload: Kyle's report | the photo drawn as itself above "p21 uat: here's the garden bed and my seed list."; the bubble holds the words alone; the model was given an `[attachment <id>]` line (UAT step 4, [`step-4-sent.png`][f]); after a reload the same item above the same words (step 7, [`step-7-reloaded.png`][f]); at 390 the same (step 8, [`step-8-phone.png`][f]); a text file as its name and "Text" (T-P21-01) | same |
| B-P21-02 a staged file shows at once from the page's own copy, an image as a preview tile, with a remove control; uploaded on send | a staged `p13-uat-note.mp3` drawn as a tile with a file icon and its name, with × in its corner, above the composer's line (P13 step 1, [`step-1-attached.png`][m13]); upload on send: Kyle's report | the photo a chip with its own preview and Remove, the seed list a chip with its name and Remove; nothing uploaded (UAT step 1, [`step-1-staged.png`][f]); Remove takes the list off, still nothing uploaded (step 2, [`step-2-removed.png`][f]); the send uploads the photo alone, once (step 3; T-P21-02) | same, with a gap below (a file's chip is a pill, not a tile) |
| B-P21-03 a spinner over a sent image until its upload ends; the message goes once every upload has; a failed upload is said in words with its code, and the message is not sent | Kyle's report only; no capture shows a sent image uploading | with the upload held, the message is drawn at once with a spinner named "Uploading" over the faded photo, nothing is sent, and a second line typed meanwhile is drawn below it (UAT step 3, [`step-3-uploading.png`][f]); let in, the first goes with its file, then the second, and the spinner is gone (step 4); an installer the route refuses is said on its chip ("setup.exe is a kind of file your agent cannot read, so it was not attached.", code `ATTACHMENT_TYPE_UNSUPPORTED` kept), the message is not sent and its words stay in the composer (step 6, [`step-6-refused.png`][f]; T-P21-03) | same against Kyle's report (attested; no Muse capture) |
| B-P21-04 the reply drawn as Markdown, never its raw marks; markup in a reply never run | a numbered list of three, with a link (P13 step 1, [`step-1-attached.png`][m13]); paragraphs and a bulleted list of five (P11 step 10, [`step-10-upload.png`][m11]) | a heading, bold, a numbered list of three, a bulleted list of two and a link, no raw marks (UAT step 5, [`step-5-plan.png`][f]); the same after a reload (step 7); emphasis, inline and fenced code, a quote, and a line of HTML left as words that runs nothing (T-P21-04); the real model's numbered list with a bold item, drawn by the shipped renderer, 3 of 3 on Ember (T-P21-05) | same |

Verdicts: same 3, same against an attested report 1.

## Gaps

- **A staged file's chip** (fletch's to close). fletch draws a staged non-image file as a pill with its name and ×,
  where Muse draws a square tile with the file's icon and name, × in its corner. A staged image is a tile on both
  (B-P21-02).
- **No Muse capture of a sent image uploading, or of the view after a reload.** A Muse session in the orb that holds
  its sign-in (`docs/runbooks/amp-cloud-loop.md`) can capture both; until then those halves of B-P21-01 and B-P21-03
  rest on Kyle's report.
- **Words typed with a refused file are lost on a reload** (fletch's own). After a refusal the words stay in the
  composer, as the clause asks, but a reload clears the composer and its chips. Muse's behaviour here is not seen.

## Waivers asked

None.

## What holds it

Tier 1 under vitest on every pull request: T-P21-01 to 04 in Chromium (`browser-tasks.test.ts`), and
`uat-browser.test.ts`. Tier 2: T-P21-05 under the scripted fake (`tier2-fake.test.ts`), and with the real model under
`pnpm evals P21`, which the nightly now covers. Every minefield of every task is planted in
`planted-minefields.test.ts`. The browser tasks' faults go on the production path: the shipped page with one passage
replaced, or the chat's frames rewritten. T-P21-05's go on the engine, once for each alternative its grader fires on.
No task is stale.

[m11]: https://github.com/kltdwrds/fletch-evidence/tree/main/p11-files/uat/muse
[m13]: https://github.com/kltdwrds/fletch-evidence/tree/main/p13-voice-audio/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p21-chat-core/uat/fletch
