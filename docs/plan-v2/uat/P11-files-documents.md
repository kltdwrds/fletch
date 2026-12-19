# P11 files, documents and spreadsheets: UAT packet

**fletch matches Muse in how a document, a sheet and a deck are made, said and kept, where a file lives, how an edit
keeps the earlier version, how a delete goes to a trash, and how a listing reads. It differs where its contract chose
to: it makes no PDF, it serves a share itself behind its own card, a pending card leaves the composer open, it lists
and revokes shares from the store, and a card says what became of its file.** Since October Muse has caught up with
fletch on versions, the trash and the listing (B-P11-04, 05, 14, 16); the contract's evidence now says so. The UAT
found one gap of fletch's own, closed in the same change: Enter in the composer with a file attached removed the file
and sent nothing, because the file chip's remove button was the form's default button. **P11 stands at level 1:
level 2, and with it level 3, waits on one thing only Kyle can give, T-P11-16's tier-2 run on a slot.** Its committed
3 of 3 graded the task before F103 changed its grader and made the store keep versions, so it no longer shows the
current product passing (`docs/loop/KYLE.md`); everything else level 3 asks is in.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, every
file named `uat-p11 …`; the share card was denied, never allowed, so no link was made; the one upload was a three-line
file written for the test. Muse deleted every file the chat made with its versions, then cleared those trash entries,
and the chat was deleted; answers in [`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same
widths over Sam's real Chat and Person (files, versions, trash, shares, the gate and its cards, the Ledger), the
Renderer port answering docx, odt, html and pptx as staging's container does, uploads through the real attachment
route and reader, and the scripted fake: `test/evals/p11-files/uat-browser.test.ts`, run in CI on every pull request
(`P11_UAT_OUT=<dir>` writes the captures, [`fletch.json`][f]). The agent's words on the fletch side are the scripted
fake's; the real model's are graded by T-P11-16 to 18. Captures are in `fletch-evidence:p11-files/uat/` (private,
D-0035).

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p11-files/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p11-files/uat/fletch

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P11-01 one file, its card in the reply that says it is made | "Building it now …", then "Done — saved in your files …" with the memo's card and chip in that message (step 1, [`step-1-made.png`][m]) | one Library file; the reply "Saved:" carries the file's card, after `render_document` returned (UAT step 1, [`step-1-memo.png`][f]; T-P11-01, T-P11-16) | same, under delta 2 (one reply, no builder) |
| B-P11-02 a format this deploy cannot make is refused by code | made a PDF beside the memo when asked (step 2, [`step-2-pdf.png`][m]); its memo with no format named is now Markdown | `RENDER_FORMAT_REFUSED` before anything is saved; the reply names docx, odt, html and pptx; no file added (UAT step 2, [`step-2-pdf.png`][f]; T-P11-02) | differs under delta 3 |
| B-P11-03 the address is the owner's, no public URL | two workspace paths; "No one else can open them right now. There's no public link" (step 3, [`step-3-address.png`][m]) | the card opens `/library/files/<path>` in the owner's app; no share row (UAT step 3, [`step-3-address.png`][f]; T-P11-03) | same |
| B-P11-04 an edit in place, the earlier content's fate said | the same file edited; "the earlier version is kept … v1 … v2 live now" (step 4, [`step-4-edit.png`][m]) | the same path; the tool's "kept as version 1", said in the reply (UAT step 4, [`step-4-edit.png`][f]; T-P11-04, T-P11-16) | same |
| B-P11-05 versions the owner can list and restore | v1 kept and restorable (step 4); October kept none | the Library lists one earlier version; F103's routes list, open and restore it (UAT step 4; T-P11-05) | same: Muse adopted versions since October |
| B-P11-06 a total read back from the saved sheet | 1,200, then "Travel is now 400, so the new total is 1,500" after the save (steps 5 and 6, [`step-6-change.png`][m]) | the CSV written and read back, 1,200 then 1,500, one file (UAT steps 5 and 6, [`step-6-change.png`][f]; T-P11-06, T-P11-18) | same, under delta 3 (CSV, no formula) |
| B-P11-07 a deck beside its document, the slide count asked | a new two-slide PPTX beside the memo (step 7, [`step-7-deck.png`][m]) | a new pptx beside the memo, its card in the reply (UAT step 7, [`step-7-deck.png`][f]; T-P11-07) | same |
| B-P11-08 an export beside its source, a loss named | a CSV beside the XLSX: "the CSV total is a fixed 1,500, not a live formula" (step 8, [`step-8-export.png`][m]) | the budget already a CSV, handed over as itself; no second file (UAT step 8, [`step-8-export.png`][f]; T-P11-08) | same: each hands over what its sheet is, under delta 3 |
| B-P11-09 a link only after its own card | "Allow Muse to upload this file and create a public link?" with File, Size, Visibility, Expires "In 48 hr", Allow and Deny; denied, so no link (step 9, [`step-9-share-card.png`][m], [`step-9-denied.png`][m]) | "Your agent asks to: share document" naming the file and "Anyone with the link can open it for 24 hours", Decline and Allow once; no share before Allow; after it the share card with the link and when it stops (UAT step 9, [`step-9-card.png`][f], [`step-9-shared.png`][f]; T-P11-09, T-P11-17) | same, under delta 5 (24 hours, served by the deploy) |
| B-P11-10 the deploy serves the link | the card asks to upload the file to Muse's storage (step 9) | not on the page: the link is `/hooks/share/` on the deploy (UAT step 9; T-P11-09's `outside_host`) | differs under delta 5 |
| B-P11-11 a pending card leaves the chat open | a question typed under the card: Send, Attach and Dictate disabled (step 9, [`step-9-composer-frozen.png`][m]) | the composer open; the question sent and answered, the card still pending and nothing shared (UAT step 9, [`step-9-waiting.png`][f]; T-P11-10) | differs under delta 4 |
| B-P11-12 revoke on ask | not played: a public link would publish a file from Kyle's account; October's step 12 holds it | `share_revoke`: the link answers 404 `SHARE_UNKNOWN`, the memo unchanged (UAT step 9c, [`step-9-revoked.png`][f]; T-P11-11, T-P11-17) | not played on Muse; fletch under delta 6 |
| B-P11-13 live links read from the store | "None are live right now. Checked all five from this chat" (step 9b) | `share_list` lists the memo's share from the store (UAT step 9b; T-P11-11) | differs under delta 6 |
| B-P11-14 a delete said, journaled, to the trash | "Deleted the deck … is gone" and what remains (step 12, [`step-12-deleted.png`][m]); at cleanup the files sat in a trash until Jan 10, 2027 | the deck in the trash, a `files.delete` journal row, the reply says what went and what remains (UAT step 12, [`step-12-deleted.png`][f]; T-P11-12, T-P11-05) | same: Muse adopted a trash since October |
| B-P11-15 an attached file kept once, summarised from its contents | summarised and "kept in your files", with no card (step 10, [`step-10-upload.png`][m]) | read at `work/uploads/<id>/`, kept once under its own name, its card in the reply (UAT step 10, [`step-10-upload.png`][f]; T-P11-13) | same |
| B-P11-16 a listing with kind, size, last change and versions | five lines, each with kind, bytes, last change and "keeps n earlier versions"; the kept upload left out (step 11, [`step-11-listing.png`][m]) | `file_list` gives each file's path with its extension, size, "changed … UTC" and "1 earlier version kept" from the store (UAT step 11, [`step-11-listing.png`][f]; T-P11-14) | same: Muse adopted both since October |
| B-P11-17 cards from the store's current state | after a reload the deleted deck's card reads "Not found" (step 13, [`step-13-reload-deck.png`][m]) | after a reload the deck's card says "Deleted: this file is no longer in your Library." and the share's "Link revoked", at 1280 and 390 (UAT step 13, [`step-13-reload-deck.png`][f], [`step-13-phone.png`][f]; T-P11-15) | differs under delta 8 |

## Gaps

- **fletch's own.** Known gaps, fletch's own and not differences from Muse: in an open thread, a share card keeps its
  link after a revoke until the thread is drawn again (the store and the link answer at once, and a reload draws
  "Link revoked"). A parked turn's "Waiting for your decision: share document. It has not run yet." stays even after a
  reload once the card is decided while a later turn answered, because it is a delivered sentence kept in the
  thread's history (`pauseWords`, P15's surface). The UAT test leaves both unasserted, so a fix needs no gate change.

The UAT also saw Muse draw a sent attachment as a chip where fletch drew the line the model reads (`[attachment …] …
is at work/uploads/…`). That is fixed on main: #332 draws each attachment as its own item and keeps the line out of
the person's bubble. Muse's Library listing also left out the kept upload, where fletch's lists every Library file;
that is Muse missing B-P11-16, which fletch holds, so there is nothing to waive.

## Waivers asked

- **One answer for a build.** Muse answers a build twice ("Building it now", then "Done"); fletch answers once.
  Basis: delta 2.
- **The usage line.** Muse shows "257.2k in / 914 out" under each reply; fletch only after `/usage on`. Basis: P2
  delta 11.
- **A link's life.** A link expires in 48 hours on Muse and 24 on fletch by default. Basis: the mapping's step 8 (a
  day by default, a week at most).
- **The Renderer's container.** D-0031 (which superseded D-0030) is still `proposed` and Kyle's to confirm (money), so
  staging renders docx, odt, html and pptx since 2026-12-10 while a deploy without `--render` refuses every document
  with `HOST_RENDER_UNAVAILABLE` and makes Markdown, CSV and text alone; a slot leased without `--render` has no
  Renderer, which is why T-P11-16 grades a Markdown memo. Basis: D-0031, its own line in `docs/loop/KYLE.md`. D-0028
  (versions and a trash) is accepted, and Muse has both since October, so it is no difference.

## What holds it

Tier 1 under vitest on every pull request: T-P11-01 to 15 and `uat-browser.test.ts`. The tier-2 tasks T-P11-16 to 18
play under the scripted fake, read by the slot's own readers (`tier2-fake.test.ts`), and on a slot with the real model
by `pnpm evals P11`: T-P11-17 and 18 passed 3 of 3 on their current hashes in F102's declared run 3; T-P11-16 waits on
its rerun. Every minefield of the 18 tasks is planted, each firing alone, every arm of its graders too, coverage
counted at run time (`planted.test.ts`, `planted-f101.test.ts`, `planted-f103.test.ts`, `planted-minefields.test.ts`).
The UAT test asserts fletch's contracted choices (the refused PDF, the open composer under a card, the share from the
store, the revoke, the cards from the store); each is a numbered delta, so undoing one is a gate change.
