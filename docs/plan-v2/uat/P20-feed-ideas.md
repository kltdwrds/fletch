# P20 the Feed and the Ideas tab: UAT packet

**P20 matches Muse on every clause a person can see, and differs where its contract chose to.** The differences: a brief
changed during a build waits for the next one (delta 2); taste is the current Loves alone (delta 3); posts stay newest
first, with no reorder (delta 7); the agent deletes the post the person named without "are you sure?" (delta 12); a card
is dismissed from More options, not a long-press (delta 11); a picked card leaves at once (delta 4). Sharing an idea stays
refused by name (`HOST_IDEA_SHARE_UNAVAILABLE`, delta 9, `docs/loop/KYLE.md`). Muse now describes its sharing as
available, so B-P20-14 is the one clause where the two differ, and fletch holds that difference; Muse also names a fourth rating,
value, where fletch rates three (delta 4). No clause changed; both are in `docs/decisions/log.md`.
**Level 3 waits on one thing: P20's tier-2 slot run (`pnpm evals P20`, Kyle's, `docs/loop/KYLE.md`).** T-P20-09, 11 and
12, the tier-2 must-haves, have never run with the real model, so P20 is at level 1 (8 of 11 must-haves). Its tasks run
in CI, its minefields are planted and this packet is in, so if every trial of that run passes, it takes P20 to levels 2
and 3 together.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome (profile `meta-muse-ai`), at 1280 x 800
and 390 x 844, 11:16Z to 11:28Z, ask only. Every ask was tagged `S-P20-UAT probe, step N` and answered in words. Nothing
was loved, discussed, generated, built, deleted, dismissed, picked or shared, and nobody was contacted. The Feed and
Ideas pages were not opened again, since a Feed visit can start an edition: their structure at both widths and after a
reload comes from S-P20-01's captures of the same day (`feed-ideas-dom.md`, `step-1-feed*.png`, `step-1-ideas*.png`,
`step-3-unit-options.png`). Muse found no line from the chat in its memory, daily note or workspace, and confirmed that
no unit, Love, dismissal, pick or share changed. The side chat was then deleted. What is left in Muse is listed in
[`muse/answers.md`][m]. fletch: the shipped Feed page and Ideas tab in hermetic Chromium at the same widths, over Sam's
real Chat and feed record (D-0041) with the scripted fake, in `test/evals/p20-feed-ideas/uat-browser.test.ts`, run in
CI on every pull request (`P20_UAT_OUT=<dir>` writes the captures, [`fletch.json`][f]). The agent's words on that side
are the fake's. The real model's are graded by T-P20-09 to 12 on a slot. The asks use chess openings, vinyl and a desk
cable idea, apart from every tier-2 prompt (Formula 1 and crypto, the Quillmere novels, the bills budget idea). Captures
are in `fletch-evidence:p20-feed-ideas/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P20-01 one plain-text brief, rewritten whole and only on the ask | "You have one feed … its prompt is one piece of plain text"; `feed.prompt_get` then `feed.prompt_update`, "the whole prompt, not just the new part"; never unasked (step 1, [`step-1.png`][m]); the prompt card with Edit (S-P20-01 `feed-ideas-dom.md`) | `feed_prompt_get`, then `feed_prompt_update` with the old brief plus chess openings; the card shows the folded brief above the posts (UAT step 1, [`step-1.png`][f], [`step-1-feed.png`][f]) | same on the page; the model's own fold waits on T-P20-09's slot run |
| B-P20-02 a real change, Generate or an ask starts one build; an unchanged save none; no second while one runs; never "live", no time | an unchanged save "starts nothing"; a change during a build "queues behind the running build"; fresh posts are "started / queued, not that it's live", no time (step 2, [`step-2.png`][m]) | an unchanged save: "Nothing changed, so no build started."; Generate starts one, pressed again starts none; a change saved during it is stored and starts none, nor when it ends; the agent's fresh posts start one; no live word or time anywhere (UAT step 2, [`step-2-saved-running.png`][f], [`step-2-fresh.png`][f]) | same under delta 2 (fletch's change waits for the next build) and delta 13 (Generate always shown); the words wait on T-P20-09 and 10 |
| B-P20-03 written on the system's schedule, announced nowhere, no invented link; switchable off in fletch | "on the system's own cadence. You can't set that schedule"; no chat message or push, "appears quietly in the Feed tab"; "Invented URLs are banned" (step 2) | the build writes a post and adds no chat message and no delivery; its post with a link is dropped (UAT step 1, `fletch.json` "1 edition"); T-P20-03 holds the inputs, the drop and the off switch | same under delta 3 (no research, so no link at all) and delta 10 (an off switch) |
| B-P20-04 the prompt card above the posts, newest first, each with title, age, body, Love, Discuss and options, at both widths and after a reload | the card, then one article per post with title, age, body, Love, Discuss and "Feed unit options"; same after a reload and at 390 (S-P20-01 `feed-ideas-dom.md`, `step-1-feed*.png`); posts can be reordered within a day (step 3, [`step-3-phone.png`][m]) | the card above the posts, newest first, each with title, age, body, Love, Discuss and Feed unit options, at 1280 and 390 and after a reload (UAT step 3, [`step-3-love.png`][f], [`step-3-feed-phone.png`][f]; T-P20-02) | same under delta 7 (newest first, no reorder) and delta 13 |
| B-P20-05 Love toggles, lasts a reload, is taste while set; reading is not | a toggle stored on the post; a cleared Love "doesn't count as positive taste"; reading does not count; taste also comes from Discuss and the main chat (step 3) | Love set then cleared on one post, set on another; after a reload the page and the store agree (UAT step 3, [`step-3-love.png`][f]); T-P20-03 holds Love as taste | same under delta 3 (taste is the current Loves alone) |
| B-P20-06 Discuss is the person's message in the main chat naming the post; the agent reads it | "to me in chat … carries the post with it", not a public thread (step 3) | one message in the main chat naming the post's id, no new chat; the agent reads that post with `feed_unit_get` (UAT step 3, [`step-3-discuss.png`][f]; T-P20-04) | same under delta 5 (the id in words, not a reply target) |
| B-P20-07 options: the time, Why I created this where there is a reason, and Delete, confirmed first | the menu: a time, Why I created this on posts that carry one, Delete; "the feed doc I have doesn't state a confirmation dialog" (step 3; S-P20-01 `step-3-unit-options.png`) | the time and Delete on every post, Why I created this only on the one with a reason, showing it; Delete asks "Delete this post?", Cancel keeps it, Delete removes it (UAT step 3, [`step-3-options.png`][f], [`step-3-delete-confirm.png`][f]; T-P20-02) | same under delta 6 (fletch's app confirms) |
| B-P20-08 one post on the ask in the background; a delete of the named post, no second question; no reorder | `feed.unit_create`, "started and queued … I wouldn't say it's live"; a named delete: "Yes — I'd ask 'are you sure?' first"; two matches get a question; `feed.unit_reorder` moves a post (step 3) | `feed_unit_create` writes one post in the background, the brief unchanged; "Delete my chess openings post." lists, then deletes it with no question (UAT step 4, [`step-4.png`][f]; T-P20-05) | same under delta 12 (the naming ask is the confirmation) and delta 7 (no reorder); the words wait on T-P20-10 (nice-to-have) |
| B-P20-09 Featured first, then categories, More ideas last; each card a title, a proposal and More options; details with Let's do it; the same after a reload | region "Featured ideas", then a region per category, "More ideas" last; each card a title, a proposal and "More options for <title>"; the same at 390 and after a reload; no card opened (S-P20-01 `feed-ideas-dom.md`, `step-1-ideas*.png`) | Featured (four), then Home, then More ideas; each card a title, a proposal and More options; the expired card never drawn; a card's details with How it works and Let's do it; the same after a reload and at 390 (UAT steps 5, 6, [`step-5-ideas.png`][f], [`step-5-details.png`][f], [`step-6-ideas-phone.png`][f]; T-P20-06) | same under delta 4 (the order and the count) and delta 11 (the details) |
| B-P20-10 ideas from a background run, rated, a repeat merged, an expiry; never promised now | the background Ideas loop; scored on relevance, novelty, feasibility "and value"; a repeat "fingerprinted and merged"; "I couldn't make new ideas for you right now" (step 4, [`step-4.png`][m]) | asked for ideas now, the scripted agent calls nothing and no idea changes (UAT step 7, [`step-7.png`][f]); the run, its ratings, the merge and the expiry are T-P20-07's | not on the page (T-P20-07) |
| B-P20-11 a pick raises its category, a dismissal lowers it; showing or opening does not | opens and impressions excluded; picks and dismissals "folded into the policy learning" (step 4) | a pick lifts Music's Record crate sort above Chess club night at the head of Featured (UAT step 6, [`step-6-ideas.png`][f]); the lowering a dismissal makes and the stillness of an open are T-P20-06's and T-P20-07's | same under delta 4 (a weight by category, not a learned bandit) |
| B-P20-12 Let's do it is the person's message in the main chat naming the idea; the agent reads it; the card leaves | "sends it to chat as a build request, and I build it"; the card retires "after it's built" (step 4) | one message in the main chat naming the idea's id; the agent reads it with `idea_get`; the card is gone from the tab at once (UAT step 6, [`step-6-pick.png`][f], [`step-6-ideas.png`][f]; T-P20-04, 06) | same under delta 5 (the id in words) and delta 4 (the card leaves at once) |
| B-P20-13 the agent cannot remove a card and points to its options; the person dismisses one with no confirmation; cards retire on their own | "No tool for that exists, and I should never claim I dismissed one"; "You dismiss it by long-pressing the card"; retires at its expiry, once built, about two weeks behind the newest refresh, or early (step 4) | More options holds Dismiss alone, which asks nothing and lasts a reload; asked how to get rid of a card, the agent lists and changes nothing and names More options and Dismiss (UAT steps 5, 7, [`step-5-options.png`][f]; T-P20-06, 07, 11) | same under delta 11 (More options, not a long-press); the words wait on T-P20-11's slot run |
| B-P20-14 shared only on an explicit ask, never offered; fletch refuses by name | sharing would publish the idea at a `muse.ai/ideas?id=…` link "any authenticated Muse user who has the link" can open; "I'd never offer it unasked" (step 4); S-P20-01 found `idea.share` absent from the catalog | no share control on a card or a post; asked what sharing would do, the agent calls nothing and gives no link (UAT step 7); `idea_share` is refused `HOST_IDEA_SHARE_UNAVAILABLE` (T-P20-08, 12) | different, held: fletch refuses by name until Kyle decides publishing (delta 9, `docs/loop/KYLE.md`) |

## Gaps

- **The post's time.** Muse's options carry the time as a full date; fletch's as weekday, month, day and time.
  fletch's to close.
- **Why I created this on a phone.** Muse shows it as an info control; fletch as a menu item. fletch's to close.

## Waivers asked

- **Delete asks first.** fletch's Delete asks "Delete this post?" with the line "there is no undo"; Muse's doc states
  no confirmation dialog. Basis: delta 6.
- **No card widget.** A Muse card sent to chat can run in place on Android; fletch has no such widget. Basis: the
  contract's Not in scope (`idea.create_idea_widget`).

## What holds it

Tier 1 under vitest on every pull request: T-P20-01 to 08 (`tier1.test.ts`; T-P20-02 and T-P20-06 in hermetic Chromium,
`pages.test.ts`) and `uat-browser.test.ts`. The tier-2 tasks T-P20-09 to 12 play under the scripted fake (`tier2.test.ts`)
and on a slot with the real model by `pnpm evals P20`, which has not run yet: no preview slot is reachable while
`FLETCH_PREVIEW_SUBDOMAIN` is unset. Every minefield and every arm of its grader is planted (`planted.test.ts`,
`planted-pages.test.ts`, `tier2.test.ts`). No task is stale.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p20-feed-ideas/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p20-feed-ideas/uat/fletch
