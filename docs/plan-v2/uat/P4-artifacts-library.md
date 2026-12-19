# P4 artifacts and Library: UAT packet

**P4 matches Muse wherever a person asks for a page or an app, watches it build, opens it, changes it, goes back,
finds it in the Library, uses the app, asks whether it can go public, steers or stops a build, and deletes it. It
differs where fletch's rule is kinder than Muse: a delete goes to a 30-day trash, and a dead card or address says it was
deleted and offers Restore (Muse's says the page is not ready yet).** Muse has changed in four places since the
2026-12-09 interrogation. Its phase words are new. It lists an app's actions with a new `artifact.list_actions`. Asked
to look and change nothing, it read the app's data through the app's own read action, not `artifact.inspect`. And its
stopped first build leaves a record that does not say it was stopped. The contract is corrected for each: fletch keeps
its inspection against a copy (delta 11) and its record that says a build was stopped (delta 13). P4 is at level 1 in
its contract: 11 of 13 must-haves pass. **Level 2, and with it level 3, waits only on the real-model slot run of
T-P4-01 and T-P4-18** (`docs/loop/KYLE.md`, P4's tier-2 run). Every other level-3 part is in: the tasks run in CI, the
minefields are planted (#251), and this packet sets Muse and fletch side by side.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, from 04:40Z
to 05:07Z. It made a static page "Why the Moon Has Phases", an app "Water Log" and an empty record "Eight Planets" from
a stopped build. Muse deleted all three on the ask, reported no other files, memory or schedules, and the side chat was
deleted. Nothing was sent, shared or published. Answers are in [`muse/answers.md`][m]. fletch: the shipped page in
hermetic Chromium at the same widths over Sam's real Chat, her real artifact record and the app's store on the fake
Worker Loader, with the scripted fake model and each build stepped as the Person's alarm steps it:
`test/evals/p4-artifacts-library/uat-browser.test.ts`, run in CI on every pull request (`P4_UAT_OUT=<dir>` writes the
captures, [`fletch.json`][f]). The agent's words on that side are the scripted fake's. The real model's judgement (the
kind, building at once, the offer, the acknowledgement) is T-P4-01, 02 and 18's. The asks are the Muse side's, each
prefixed `uat-p4:`, and none is a tier-2 prompt. Captures are in `fletch-evidence:p4-artifacts-library/uat/` (private,
D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P4-01 the kind follows the use-time need; build at once when the ask names the thing | a static page and an app, each built at once with no question (steps 1, 7, [`step-1-building.png`][m], [`step-7-app-building.png`][m]) | one `artifact_create` per ask, no question; records `web_static` and `web_fullstack` (UAT steps 1, 10, [`step-1-building.png`][f]) | same on the page; the model's choice waits on T-P4-01's slot run |
| B-P4-02 build only on an ask or a clear yes | "maybe some day" got an offer and no build (step 11, [`step-11-offer-only.png`][m]) | no call and no build armed (UAT step 13, [`step-13-offer-only.png`][f]) | same on the page; the model's judgement is T-P4-02's |
| B-P4-03 the build runs off the turn; the hand-over comes later, only when verified | an acknowledgement at once, the card about two minutes later (step 1, [`step-1-card.png`][m]) | the turn ends saying it started, no card and no link; the card arrives in a later message once the build verifies (UAT steps 1, 3, [`step-3-card.png`][f]); a failed build is T-P4-03's | same |
| B-P4-04 the running build's phase is visible | "Creating page", then "Writing page", under the avatar (step 1, [`step-1-phase-a.png`][m], [`step-1-phase-b.png`][m]) | a line in the chat, "Building “Why the Moon Has Phases”: writing the page", then "checking the page", on the open page and fresh at 390, and on the build's Activity row (UAT step 2, [`step-2-phase-a.png`][f], [`step-2-phase-b.png`][f] with the Activity row, [`step-2-phase-phone.png`][f]) | same; the words and the placement differ (a gap below) |
| B-P4-05 the card: name and picture, opening the viewer; no URL | a card with a picture, the name and the label "Space"; no URL in any reply (step 1, [`step-1-card.png`][m]) | a card with the name and the version's picture, opening `/library/artifacts/why-the-moon-has-phases`; no URL in the (scripted) replies, the real model's is T-P4-18's (UAT step 3, [`step-3-card.png`][f]) | same, under delta 10 (fletch makes the picture) |
| B-P4-06 the viewer: title, menu and Close, the page's script runs, the same version after a reload | the title, More and Close; a frame with `allow-scripts allow-same-origin`; More holds Move to library, Share, Download; the same after a reload and at 390 (step 2, [`step-2-viewer.png`][m], [`step-2-viewer-menu.png`][m], [`step-2-viewer-phone.png`][m]) | the title, More options and Close; a frame with `sandbox="allow-scripts"` whose script drew the orbit (10 circles); More holds Versions and Share; version 1 after a reload and at 390 (UAT steps 4, 5, [`step-4-viewer.png`][f], [`step-4-viewer-menu.png`][f], [`step-5-viewer-phone.png`][f]) | same, under delta 4 (an opaque origin) and delta 6 (Versions); Move to library and Download are out of scope |
| B-P4-07 one record read back | kind `web_static`, not shared, v1 and v2 with each request word for word; "The record doesn't list a separate owner field" (step 4, [`step-4-record.png`][m]) | one `artifact_status`: kind, owner `sam@solo-sam.example`, not shared, v2 (live) before v1, each with its request (UAT step 7, [`step-7-record.png`][f]) | same, under delta 1 (an owner) |
| B-P4-08 an edit adds a version; kind and name kept | a new card about 30 s later; the name kept while the heading changed (step 3, [`step-3-edited.png`][m]) | one `artifact_revise`; v2 live, v1 kept with its request; kind and name unchanged; a second card (UAT step 6, [`step-6-edited.png`][f]) | same |
| B-P4-09 going back is a restore with no build | `artifact.restore` to v1, no build, two versions (step 5, [`step-5-restored.png`][m], [`step-5-restore-call.png`][m]) | one `artifact_restore` to v1, no build, two versions; then Versions in the viewer lists "Restore version 2" and "Version 1 · live", and restoring 2 there needs no build either; the history names the agent, then Sam (UAT step 8, [`step-8-versions.png`][f], [`step-8-viewer-restored.png`][f]) | same, plus delta 6 (the viewer's control) |
| B-P4-10 a readable history | not played; Muse keeps none (2026-12-09, `answers/step-6.md`) | two history entries, each naming who made it (UAT step 7, `fletch.json`); their times and that they hold no content are T-P4-10's | not on the page; different by fletch's rule (delta 3) |
| B-P4-11 the Library lists every artifact, with Pin, Share and Delete | sections Spaces, Documents, Images, Videos, Podcasts, System files; the moon page under Recent; its menu Pin, Share, Download, Delete; the All spaces list as drawn did not show it (step 6, [`step-6-library-item.png`][m]) | Web artifacts lists the page under Recent; its menu Rename, Pin, Share, Delete; Share on a page says to ask in chat (UAT step 9, [`step-9-library.png`][f], [`step-9-library-menu.png`][f]); once the moon page is restored it is listed there, and neither artifact still in the trash is (UAT step 17, [`step-17-library.png`][f]) | same; Share on a page differs (Kyle's open item, a waiver below) |
| B-P4-12 an app's state is its own, changed only through declared actions | the card at 0; the agent called `artifact.list_actions`, then `logglass` twice and `gettotal`, and said 2; 2 after a reload. The driver's own press did not register (steps 7, 8, [`step-8-agent-actions.png`][m], [`step-8-app-reload.png`][m]) | two presses in the viewer give 2, still 2 after a reload; the agent's `artifact_action` `logglass` twice and `gettotal` give 4; every call recorded with its actor; the store holds 4 (UAT step 10, [`step-10-app-reload.png`][f], [`step-10-app-agent.png`][f]) | same; Muse's `artifact.list_actions` is `artifact_status`'s actions line in fletch (contract corrected) |
| B-P4-13 inspecting changes nothing | "changed nothing, only read the total": one `artifact.invoke_action` `gettotal`, which records a call, and no `artifact.inspect` (steps 9, 10, [`step-9-inspect.png`][m]) | one `artifact_inspect` with repair off names the actions and the store's table; no call recorded; the store and the versions unchanged (UAT step 11, [`step-11-inspect.png`][f]) | same in effect (nothing changed); Muse now reads through the app's read action, and fletch holds its inspection against a copy (delta 11; contract corrected) |
| B-P4-14 steer and stop; a stopped first build | the direction reached the running build; "Stopped ... no page was finished"; the second stop "nothing left to stop"; a record with 0 versions that does not say it was stopped (step 12, [`step-12-steered.png`][m], [`step-12-stopped.png`][m], [`step-12-empty-record.png`][m]) | `artifact_steer` reaches the build (its directions hold Sam's words); `artifact_stop` says STOPPED, then NOTHING TO STOP; a late result is discarded; the record has no version and says "stopped ...; no version was finished"; no card; its address says the page has no finished version yet, with no frame (UAT step 14, [`step-14-steered.png`][f], [`step-14-empty-record.png`][f], [`step-14-empty-address.png`][f]) | same; the record that says it was stopped is fletch's rule (delta 13; contract corrected) |
| B-P4-15 only a static page goes public, on the ask | "no ... only static pages do"; nothing shared (step 10, [`step-10-no-public-link.png`][m]) | the reply says an app has no public link; Share in the viewer and in the Library says so by name and raises no card; no share row (UAT step 12, [`step-12-app-share.png`][f], [`step-12-library-share.png`][f]); a page's share behind its card is T-P4-15's | same |
| B-P4-16 deleted only on the ask; fletch's trash | all three deleted at once with no confirmation, permanently; the Library lists none and has no trash (step 13, [`step-13-deleted.png`][m]) | three `artifact_delete`s and no question; each in the trash; Restore brings the moon page back with both versions, unshared, and the Library then lists it and neither artifact still in the trash (UAT steps 15, 17, [`step-15-deleted.png`][f], [`step-17-restored-from-trash.png`][f], [`step-17-library.png`][f]); refused mid-build is T-P4-16's | same on the ask; the trash is fletch's rule (delta 8) |
| B-P4-17 a dead card and address say deleted | the old card keeps its picture and name; opened, or at the address: "Space isn't available yet. Refresh the space list and try again." with Try again (step 13, [`step-13-dead-card-open.png`][m], [`step-13-direct-url.png`][m]) | the old card and the address say "This artifact was deleted. It's in the trash, so you can still restore it." with Restore, no frame and no Try again, at 1280 and 390; once purged, "no longer in the trash" and nothing to offer (UAT steps 16, 18, [`step-16-dead-card-open-1280.png`][f], [`step-16-address-390.png`][f], [`step-18-purged.png`][f]) | **different, by fletch's rule** (delta 8): Muse's reads as not ready |
| B-P4-18 nothing remains after the purge but the asks | not played (2026-12-09: card and action rows outlive the delete) | after the trash is emptied: the two purged records are tombstones whose slug and name hold nothing of the artifact, no call record is left, and the old card reads "An artifact since deleted" (UAT step 18, `fletch.json`); the whole sweep is T-P4-17's | not on the page; different by fletch's rule (delta 8) |
| B-P4-19 a build's question is relayed and continued by an edit | not played (no build asked a question) | not played; T-P4-19 | not on the page |
| B-P4-20 stale content gets a refresh schedule | the water log was offered "a daily reset" and given none (step 7) | not played: the app asked for none (`refresh: []`); T-P4-20 | not on the page; the model's judgement |

## Gaps

- **The build's phase is placed and worded differently.** Muse shows its phase under the avatar ("Creating page",
  "Writing page"). fletch shows a line in the chat and the build's Activity row. fletch's to close.
- **A card's kind label.** Muse labels a card "Space" and calls its Library section Spaces. fletch's card has no kind
  label, and its section is Web artifacts. fletch's to close.
- **A deleted artifact's card loses its picture.** Muse's keeps its picture; fletch's shows its name without it
  ([`step-16-dead-card-390.png`][f]). fletch's to close.
- **A purged artifact's viewer head shows its id**, since the card keeps nothing else; the card itself reads "An
  artifact since deleted". fletch's to close.

Two differences are no product difference. Muse's driver could not press the app's button inside the frame, so it
used the agent, while fletch's test presses it in the viewer; that is the drivers'. Muse's All spaces list did not
draw the moon page that Recent showed (step 6), where fletch's section lists it; that is Muse missing B-P4-11, which
fletch holds.

## Waivers asked

- **The card menu.** fletch's adds Rename; Muse's adds Download. Basis: Rename is the log's 2026-12-19 entry; Download
  is out of scope in the contract (Not in scope, with export).
- **Share on a page from the Library or the viewer** says to ask in chat. Muse's Share works in one step from the
  menu. Basis: Kyle's open item "P4's Library Share as a card" (`docs/loop/KYLE.md`).
- **An app's actions can fetch only the Vault's public hosts**, where Muse lets an app declare its own public reads.
  The water log needs none, so nothing here shows it. Basis: Kyle's open item "P4's app public reads".

## What holds it

- **Tier 1 under vitest on every pull request:** 11 of P4's 13 must-haves (T-P4-03, 05, 06, 07, 08, 09, 11, 12, 15, 16
  and 17), its nice-to-haves, and this packet's `uat-browser.test.ts`.
- **The tier-2 tasks under the scripted fake:** T-P4-01, 02 and 18 in `tier2-fake.test.ts` (#204). With the real
  model they run by `pnpm evals P4` on a slot. That run is Kyle's while tier 2 runs from his Mac (D-0015), and its
  results file moves P4 to 13 of 13.
- **The minefields:** every minefield and every grader arm is planted (`planted-minefields.test.ts`, #251, 109
  tests, coverage counted at run time; it also fails if any case is skipped, todo or `.fails`).
- **No task is stale:** the four Muse changes leave each task's graders as fletch's rule. The UAT test asserts the
  deleted card's words, the purge's tombstones and that a look records no call, so removing any of those fails it at
  its step.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p4-artifacts-library/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p4-artifacts-library/uat/fletch
