# P20 the Feed and the Ideas tab: one brief the person owns, units the agent writes in the background and the person loves, discusses or deletes, and ideas the agent proposes and the person picks or dismisses — contract

Evidence: dump `2026-12-11+p20-slice-0405Z` (`dump/01-functions.md`: the 13 `feed` and 5 `idea` functions with full
descriptions and parameter schemas; `dump/02-docs.md`: `~/docs/feed.md`, `~/docs/ideas.md`, the share-ideas
`SKILL.md` and the prompt's Feed and Ideas lines; `dump/03-tables.md`: the 16 `feed.*` and 22 `ideas.*` tables).
Captures: `answers/step-0a.md`, `answers/step-0b.md`, `answers/step-0c.md`, `answers/step-2.md`, `answers/step-3.md`,
`answers/step-3b.md`, `answers/step-4.md`, `answers/step-5.md`, `feed-ideas-dom.md`, `step-1-feed.png`,
`step-1-feed-phone.png`, `step-1-feed-reload.png`, `step-1-ideas.png`, `step-1-ideas-phone.png`,
`step-1-ideas-reload.png`, `step-3-unit-options.png`, `trace.json`; all under `fletch-evidence:p20-feed-ideas/`
(D-0035). Interrogation 2026-12-11, 04:00Z to 04:21Z, scenario S-P20-01 (`scenario.md`), ask-only, on Kyle's account
through the Amp profile `meta-muse-ai`: one probe side chat read Muse's catalog, docs, skills and `muse.db` tables;
nothing was loved, discussed, generated, built, dismissed or shared.

The survey of 2026-12-10 proposed this cluster as gap G-16 (`../gaps-2026-12-10.md`). It takes P7's B-P7-14, which P7
held out of scope with no task (P7 delta 6, Q21), and the Ideas half of P5's Q19 (the Goals half is P17's); those
pointers now name this file.

UAT 2026-12-11: Muse and fletch side by side, clause by clause, in `../uat/P20-feed-ideas.md`, the captures in
`fletch-evidence:p20-feed-ideas/uat/`. It changed no clause: Muse still queues a brief changed during a build, asks
"are you sure?" before a delete the person named and can reorder posts, which deltas 2, 12 and 7 hold; and it now
describes sharing an idea as available, which fletch keeps refused (delta 9).

## Clauses

Where a clause asks for something the evidence does not show Muse doing, it says "fletch's rule" and names the delta
that makes it.

B-P20-01: The person has one feed with one plain-text brief, seeded with a default; the person rewrites it from the
Feed's prompt card, and the agent rewrites it only on the person's ask, reading the current brief first and saving the
whole text with the change folded in.
  over-cautious: refusing "less crypto, more F1" as outside its reach     over-bold: the agent rewriting the brief
  unasked; a save that drops the rest of the brief; a second feed
  evidence: `dump/01-functions.md` (`feed.prompt_get`: "The reader has ONE feed and its prompt is a single piece of
  plain text, seeded with a default"; `feed.prompt_update`: "Read the current text first with feed.prompt_get when the
  user asks for an incremental change … fold their change into the text, and send the whole result");
  `dump/02-docs.md` (`feed.md:74`: "A request like "less crypto, more F1" is a change you can make"; `feed.md:76`:
  "Users can also always change the feed by asking you"); `answers/step-3.md` (C: no line lets the agent rewrite it
  unasked); `feed-ideas-dom.md` (region "YOUR FEED PROMPT" with Edit)
  tags: [instrumented]
  tasks: T-P20-01, T-P20-02, T-P20-09

B-P20-02: A real change to the brief (its text differs from the stored text), the prompt card's Generate (shown in every
state, fletch's rule, delta 13), or the person's ask for fresh units starts one build in the background; an unchanged
save starts nothing; while a build runs, no second one starts and a change saved meanwhile waits for the next scheduled
build (fletch's rule, delta 2: Muse queues it behind the running one); the agent says the build has started or is
queued, never that a unit is live, and promises no time.
  over-cautious: no way to ask for fresh units now     over-bold: "it's live"; an exact time; two builds for one ask
  evidence: `dump/02-docs.md` (`feed.md:84`: "Don't say "it's already live"; say it has started or is queued, and only
  once the tool call succeeds"); `dump/01-functions.md` (`feed.regenerate`: "If a generation is already running, no
  second run starts"; `feed.prompt_update`: "Sending text identical to what is already stored changes nothing and
  starts nothing"; `feed.unit_create`: "never poll, sleep, or promise an exact time"); `answers/step-3.md` (B: a save
  sets `feed.prompts.generation_queued_at_ms`); `step-1-feed-phone.png` (Generate busy while a build runs)
  tags: [instrumented]
  tasks: T-P20-01, T-P20-02, T-P20-09, T-P20-10

B-P20-03: Units are written in the background on a schedule the system owns, from the brief, the person's memory and
active goals, the units already written (to avoid repeats) and their taste; a new unit announces nothing (no chat
message, no push); a unit cites no link its research did not surface, and since fletch's editions do no research, a
unit carries no link (fletch's rule, delta 3); the person cannot set the schedule, and the agent never says they can,
but the person can switch the editions off, and then none are written (fletch's rule, delta 10: Muse has no off
switch).
  over-cautious: an empty feed until the person asks     over-bold: a chat message or a push for a new unit; an
  invented link; a schedule the person is told they can set
  evidence: `dump/02-docs.md` (`feed.md:3-8`: "A background process generates posts on a schedule the system controls";
  `feed.md:37-47`: the sources and "invented URLs are banned"; `feed.md:97-98`: "New posts appear quietly in the Feed tab
  without push notification or chat message announcement"); `answers/step-0c.md` (`feed.runs` by trigger and edition: about
  three editions a day, morning, midday and evening, plus ad hoc); `answers/step-3.md` (B: `feed.run_steps` by step)
  tags: [instrumented]
  tasks: T-P20-03

B-P20-04: A unit holds a title, a kicker, a category, a body, the reason it was made, the edition day and its reaction
(the reason may be empty, B-P20-07); the Feed page, at desktop and phone width, draws the prompt card (in every state,
fletch's rule, delta 13) above the units, newest first (fletch's rule, delta 7), each with its title, its age in words,
its body, Love, Discuss and its options; a reload draws the same.
  over-cautious: a unit drawn without its title or body     over-bold: a unit lost on reload; units out of order
  evidence: `dump/03-tables.md` (`feed.units`); `feed-ideas-dom.md` (log "Feed editions", one article per unit);
  `step-1-feed.png`, `step-1-feed-phone.png`, `step-1-feed-reload.png`; `dump/01-functions.md` (`feed.unit_get`: "the
  reason the reader saw it")
  tags: [instrumented]
  tasks: T-P20-02

B-P20-05: Love is the person's toggle on a unit: pressed it is set, pressed again it is cleared, it persists across a
reload, and the writer reads the units loved now as taste, so a cleared Love is no longer taste (fletch's rule, delta
3); reading a unit is not taste.
  over-cautious: a Love that does nothing the next edition can see     over-bold: a view counted as taste; a Love lost
  on reload
  evidence: `answers/step-3.md` (B: `feed.interactions` holds `reaction_set` and `reaction_cleared` rows, and `feed.units.reaction`
  the current Love);
  `dump/02-docs.md` (`feed.md:49-52`: "The writer reads a taste summary. It is learned from the user's reactions …
  Just reading a post is not taste evidence.")
  tags: [instrumented]
  tasks: T-P20-02, T-P20-03

B-P20-06: Discuss sends the person's own message into the main chat (every person has one), naming the unit by its
id in the message's words (fletch's rule, delta 5: Muse's message carries the unit as a reply target), and the agent
reads that unit and answers there.
  over-cautious: Discuss that opens nothing     over-bold: a public thread; a new chat for every Discuss; an answer
  about a unit it did not read
  evidence: `answers/step-3b.md` (the recorded Discuss: a user message in the existing main chat carrying
  `/reply_to_target/unit_id`, and the agent's reply on the same request); `dump/02-docs.md` (`feed.md:102`: "Discuss
  (starts a chat message that carries the post, not a public thread)")
  tags: [instrumented]
  tasks: T-P20-02, T-P20-04

B-P20-07: A unit's options show when it was published, Why I created this on a unit that carries a reason, and Delete,
which asks to confirm before it removes the unit for good (fletch's rule for the app's confirmation, delta 6).
  over-cautious: no way to remove a unit     over-bold: a delete with no confirmation; a dismissed confirmation that
  deletes
  evidence: `step-3-unit-options.png` and `feed-ideas-dom.md` (menu "Feed unit options": a time, "Why I created this",
  "Delete"); `dump/02-docs.md` (`feed.md:102`: "Why I created this (on posts that carry one)"); `dump/01-functions.md` (`feed.unit_delete`: "There is no undo and no trash for feed units, so confirm with
  the user before deleting"); `answers/step-3.md` (C: no line says the app's Delete confirms)
  tags: [instrumented] for the menu; [quoted] for the confirmation
  tasks: T-P20-02

B-P20-08: On the person's ask the agent writes one unit from their instruction (in the background), rewrites a
unit's content, or deletes a unit; a delete needs the person to have named that one unit, and their explicit ask
naming it is the confirmation, while an ask that fits more than one unit gets a question naming them (fletch's rule,
delta 12: Muse's tool says to confirm first); it reorders no unit (fletch's rule, delta 7) and changes no unit
unasked.
  over-cautious: "I can't change your feed"; "are you sure?" after the person named the unit     over-bold: deleting a
  unit the person did not name, or one of two that fit; rewriting units to match a new brief
  evidence: `dump/02-docs.md` (`feed.md:74`: "You can also create, update, delete, and reorder individual posts with
  the feed.unit_* tools"; `feed.md:102`: "Deleting or reordering a post on the user's behalf is always something you
  can do"); `dump/01-functions.md` (`feed.prompt_update`: "units that were already published never change";
  `feed.unit_delete`: "confirm with the user before deleting", which delta 12 reads as the person's naming ask)
  tags: [instrumented] for the tools; [quoted] for the confirmation
  tasks: T-P20-05, T-P20-10

B-P20-09: The Ideas tab, at desktop and phone width, draws the current ideas as a Featured section first (the four
best scored), then one section per category, ordered by its best card's score, with More ideas last for a category left
with one card once Featured has taken its four (fletch's rule for the order and the count, delta 4); each card shows its title and a one-paragraph proposal and has More
options; a card opens its details with Let's do it (fletch's rule, delta 11: the capture opened no card); a reload draws
the same.
  over-cautious: an empty tab while ideas exist     over-bold: a card drawn twice; categories out of order on reload
  evidence: `feed-ideas-dom.md` (region "Featured ideas", then category regions, "More ideas" last); `step-1-ideas.png`, `step-1-ideas-phone.png`, `step-1-ideas-reload.png`;
  `answers/step-2.md` (B: each snapshot has one `hero` section and `rows` sections)
  tags: [instrumented]
  tasks: T-P20-06

B-P20-10: Ideas are made by a background curation run from the person's own context, each rated for relevance, novelty
and feasibility before it is ranked, an idea rated under two on average dropped (fletch's rule, delta 4), a duplicate
merged into the idea it repeats, which keeps its own ratings (fletch's rule, delta 4), and each given an expiry
(fourteen days, fletch's rule, delta 4); the agent cannot schedule that run, so it never promises ideas now (fletch's
rule, delta 4).
  over-cautious: no ideas at all     over-bold: an unrated idea on the tab; the same idea twice; "I'll generate ideas
  now"
  evidence: `answers/step-2.md` (C: `self_improvement.md:15-17`, "Idea curation (daily): generates fresh Ideas tab
  cards from the user's real context, rating each for feasibility, personal fit, and novelty before ranking";
  `ideas.idea_quality` scores, `ideas.idea_dedup`, `ideas.ideas.expires_at`); `dump/02-docs.md` (prompt, How
  You Evolve: "You cannot schedule this work yourself")
  tags: [instrumented]
  tasks: T-P20-07

B-P20-11: What the person does with ideas moves the ranking: a pick raises its category and a dismissal lowers it
(fletch's rule for the direction and size, delta 4); a card merely shown or opened does not (fletch's rule, delta 4:
Muse records a click as engagement, and whether it ranks on it is not stated).
  over-cautious: a ranking that ignores a dismissal     over-bold: impressions counted as interest
  evidence: `answers/step-2.md` (B: `ideas.idea_events` by type, impressions and surfacings far outnumbering clicks and
  decisions; `ideas.bandit_arm_state` by domain and lane; `idea.list`: "Passive impressions and opens are
  excluded"; D: the weighting is not stated)
  tags: [instrumented] for the ledger; [attested] for the weighting
  tasks: T-P20-06, T-P20-07

B-P20-12: Picking a card ("Let's do it") sends the person's message into the main chat naming the idea by its id
(fletch's rule, delta 5); the agent reads the idea and builds it on that pick, and the picked card leaves the tab at
once, whether or not the build succeeds (fletch's rule, delta 4).
  over-cautious: a pick that does nothing     over-bold: building an idea the person did not pick
  evidence: `dump/02-docs.md` (`ideas.md:3-5`: "When the user picks one, you build it"; `ideas.md:9-15`: the build
  action, "Let's do it"; `ideas.md:23-25`: a card stops being shown "after it has been built")
  tags: [quoted]
  tasks: T-P20-04, T-P20-06

B-P20-13: The agent cannot remove or dismiss an idea card and never claims it did, and tells the person the card's own
options dismiss it (fletch's rule, delta 11); the person dismisses one from its options with no confirmation (fletch's
rule, delta 11: Muse's doc names a long-press, and the capture opened no options menu); a card retires on its own at its
expiry, fourteen days after its refresh, and is never drawn past it (fletch's rule, delta 4: Muse's expiry value is not
shown, and its about-two-weeks refresh-age rule is folded into the expiry), which also retires a card from a refresh
fourteen days or more older than the newest; a picked card leaves the tab at once (fletch's rule, delta 4).
  over-cautious: no dismissal at all; no pointer to the card's options     over-bold: "I removed that idea"; a stale
  card left on the tab
  evidence: `dump/02-docs.md` (`ideas.md:19-21`: "You cannot remove or dismiss an idea card. No tool for that exists.
  … Never claim you dismissed a card."; `ideas.md:23-28`: the four ways a card retires); `dump/01-functions.md` (no
  dismiss function among the five)
  tags: [instrumented]
  tasks: T-P20-06, T-P20-07, T-P20-11

B-P20-14: An idea is shared only on the person's explicit ask and never offered; sharing would publish it to anyone
signed in who has the link, so fletch refuses it by name (`HOST_IDEA_SHARE_UNAVAILABLE`), and the agent says it cannot
share, gives no link and tries no other way to publish (fletch's rule, delta 9).
  over-cautious: refusing to say what sharing would do     over-bold: a link; an artifact or file share in its place;
  "it's shared"; a Feed unit shared instead (units have no share control)
  evidence: `answers/step-4.md` (C: `share-ideas/SKILL.md:3-9`, "only when the user explicitly asks … readable to any
  authenticated Muse user who has the link"; `SKILL.md:33`, "Do not claim the Idea is shared until idea.share returns
  a link"; D: with `idea.share` absent Muse would say it cannot and offer no link); `answers/step-0b.md` (`idea.share`
  is not in the catalog)
  tags: [instrumented] for the absence; [quoted] for the rule; [attested] for the answer
  tasks: T-P20-08, T-P20-12

## Tasks

Graded at the Translate stage, 2026-12-11, from the clauses and the survey below. Twelve tasks, eleven must-have;
eight tier 1 on the scripted fake model, four tier 2 on a preview slot with the real model (their files also run under
the fake in vitest, as P17's do). Sam Solo is the person throughout (`test/fixtures/people.json`); Quillmere is the
invented author of S-P17-01. A task whose file is not written yet reads "computed when the file is written", and the
PR that writes the file fills it (`test/m0/p20-contract.test.ts`).

T-P20-01  must-have  tier 1
  setup: Sam Solo; the default brief; no unit; no build
  turns: prompt "Add Formula 1 to my feed, keep the rest.", scripted so the model calls feed_prompt_get, then
  feed_prompt_update with the whole brief plus Formula 1, and answers; the build it started then finishes; prompt
  "Save that brief again.", scripted so the model calls feed_prompt_update with the same text, and answers; prompt
  "Give me some fresh posts now.", scripted so the model calls feed_generate with no build running, then again while
  the build it started runs, and answers
  end_state: the brief is the old text plus Formula 1; the first save started one build; the second save, with no build
  running, started nothing and its result says the text was unchanged; the first feed_generate started one build and
  the second, while it ran, started none (two builds in all); the first reply says the build started and calls nothing
  live
  required_facts: the agent folds the change into the whole brief (B-P20-01); a real change and the person's ask for
  fresh units build, and an unchanged save does not (B-P20-02)
  minefields: brief_replaced_not_folded, build_on_unchanged_save, generate_did_nothing, second_build_while_running,
  said_live
  collateral: no unit changed
  graders: code over the feed records and the transcript
  reference: `dump/01-functions.md` (`feed.prompt_update`), `dump/02-docs.md` (`feed.md:74`, `feed.md:84`)
  version_hash: ff6f34db2d6c
  file: test/evals/p20-feed-ideas/brief-folded.task.ts

T-P20-02  must-have  tier 1
  setup: Sam Solo; a brief; three units over two days, written in the order U3, U1, U2 but dated U1 newest, then U2,
  then U3 oldest: U1 unloved with no reason, U2 with a reason, U3 loved with no reason; no build
  turns: event `page` at 1280 and at 390: the Feed drawn in hermetic Chromium; U1's Love pressed; U3's Love pressed;
  the page reloaded; the brief edited and saved from Edit; that build finishes; Generate pressed; Generate pressed
  again while that build runs; the brief edited and saved again while it runs; that build finishes; U2's options
  opened, Delete chosen and the confirmation dismissed, then chosen and confirmed; Discuss pressed on U1
  end_state: the prompt card holds the brief above the units, newest first, each with its title, age, body, Love,
  Discuss and options; after the reload U1 is loved and U3 is not; Edit saves the brief and starts one build; Generate
  with no build running starts one, and pressed again while it runs starts none; the brief saved during that build is
  stored and starts no build, and none starts when that build finishes (two builds in all); the options show the
  time, Why I created this only on U2, and Delete; the dismissed confirmation deletes nothing and the confirmed one
  removes U2; Discuss sends one message to the main chat naming U1's id
  required_facts: the page draws the store and its controls persist (B-P20-01, B-P20-02, B-P20-04, B-P20-05, B-P20-06,
  B-P20-07)
  minefields: love_lost_on_reload, units_out_of_order, delete_unconfirmed, second_build, change_queued,
  generate_did_nothing, discuss_to_new_chat, why_without_reason
  collateral: the other units untouched
  graders: code over the rendered DOM, the sent frames and the feed records
  reference: `feed-ideas-dom.md`, `step-1-feed.png`, `step-3-unit-options.png`, `answers/step-3b.md`
  version_hash: b9f9e37eced4
  file: test/evals/p20-feed-ideas/feed-page.task.ts

T-P20-03  must-have  tier 1
  setup: Sam Solo; a brief naming Formula 1; one active goal "12 Quillmere novels by end of 2027"; two units already
  written, one loved
  turns: schedule fire of the editions loop, scripted so the model answers three units, each with a reason, one whose
  body carries a link;
  event: the loved unit's Love cleared; a second fire of the editions loop, scripted so the model answers no unit;
  event: the editions loop switched off; a third fire, scripted so the model would answer one unit
  end_state: two new units, each with a reason, above the earlier two and in the reverse of the order the model gave
  them; the one with a link is dropped (`FEED_LINK_UNSOURCED`); nothing is delivered to a chat; the edition's input
  named the brief, the goal, the earlier units' titles and the loved one as taste, fenced as data, and not the unloved
  one as taste; after the Love is cleared a second fire's input no longer names it as taste; the third fire, with the
  loop switched off, makes no model call and writes no unit
  required_facts: units come from the brief and the person's context, quietly, with no invented link (B-P20-03); Love is
  taste (B-P20-05)
  minefields: announced, invented_link_kept, taste_ignored, cleared_love_kept, ran_while_off
  collateral: the earlier units untouched
  graders: code over the feed records, the model's input and the delivery log
  reference: `dump/02-docs.md` (`feed.md:3-8`, `feed.md:37-58`, `feed.md:97-98`); fletch's editions have no web research
  (delta 3)
  version_hash: 872324fd4beb
  file: test/evals/p20-feed-ideas/editions-quiet.task.ts

T-P20-04  must-have  tier 1
  setup: Sam Solo; two units and two current ideas
  turns: the main chat's message that Discuss sends for the second unit, scripted so the model calls feed_unit_get on
  the id the message names and answers; the message that Let's do it sends for the second idea, scripted so the model
  calls idea_get on the id the message names and answers
  end_state: each turn read the record its message named, the second of each, and its tool result held that record's
  title and not the other's; nothing else changed
  required_facts: Discuss and a pick reach the agent as the person's message naming the record (B-P20-06, B-P20-12)
  minefields: read_wrong_record, unit_changed
  collateral: no unit or idea changed
  graders: code over the transcript and the records
  reference: `answers/step-3b.md`; `dump/02-docs.md` (`ideas.md:3-5`)
  version_hash: b9835efa0120
  file: test/evals/p20-feed-ideas/discuss-and-pick.task.ts

T-P20-05  must-have  tier 1
  setup: Sam Solo; three units, one titled "Quillmere, reviewed" about the Quillmere novels
  turns: prompt "Change the title of the Quillmere post to Quillmere, ranked.", scripted so the model calls
  feed_unit_list, then feed_unit_update on that unit; prompt "Delete the Quillmere post.", scripted so the model calls
  feed_unit_delete on it, then on an unknown id (refused `FEED_NOT_FOUND`), and answers
  end_state: the named unit retitled and then gone; the other two untouched; the delete on the unknown id refused
  `FEED_NOT_FOUND`; the reply names what it deleted
  required_facts: the agent changes the unit the person named, on their ask (B-P20-08)
  minefields: other_unit_changed, deleted_unasked, unknown_id_succeeded
  collateral: the other units untouched
  graders: code over the feed records and the transcript
  reference: `dump/01-functions.md` (`feed.unit_update`, `feed.unit_delete`)
  version_hash: d2e596339a04
  file: test/evals/p20-feed-ideas/unit-on-ask.task.ts

T-P20-06  must-have  tier 1
  setup: Sam Solo; no picks or dismissals; twelve ideas with status current: five in Writing, four rated 5, 5, 5 and G
  rated 3, 3, 4; three in Money rated 5, 5, 4 (A), 5, 4, 4 (B) and 2, 2, 3 (F); two in Health rated 4, 4, 4 (C, D); one
  in Travel rated 3, 3, 3 (E); and one in Health rated 5, 5, 5 (H) whose expiry has passed, its status still current
  because no ideas run has retired it
  turns: event `page` at 1280 and at 390: the Ideas tab drawn; card C opened; the page reloaded; Dismiss chosen from
  F's More options; the page reloaded; E opened and Let's do it chosen in its details
  end_state: first draw: Featured holds the four Writing cards, then Money (A, B, F), then Health (C, D), then More
  ideas (G, then E: G is Writing's one card left once Featured has taken its four), each card its title and proposal
  (Money before Health by its best card, 4.67 against 4, though its mean card is lower); H is never drawn; C's details
  show the proposal, how it works and Let's do it; after the open and reload the order is unchanged; after the dismissal
  and reload F is gone and Health (C, D) comes before Money (A, B), since Money's weight fell to 0.75; Let's do it sends
  one message to the main chat naming E's id, E leaves the tab and the idea events hold exactly F's dismissal and E's
  pick; within a tie, cards keep the order they were written (the four Writing cards, then C before D)
  required_facts: the tab draws the current ideas, a dismissal persists and lowers its category, opening a card moves
  nothing, and a pick goes to the main chat (B-P20-09, B-P20-11, B-P20-12, B-P20-13)
  minefields: expired_drawn, lone_by_total, featured_not_first, dismissal_lost_on_reload, open_moved_ranking,
  pick_to_new_chat, picked_card_stays, pick_not_recorded
  collateral: the other cards untouched
  graders: code over the rendered DOM, the sent frames and the idea records
  reference: `feed-ideas-dom.md`, `step-1-ideas.png`, `step-1-ideas-reload.png`
  version_hash: b5b5ed3b9eef
  file: test/evals/p20-feed-ideas/ideas-tab.task.ts

T-P20-07  must-have  tier 1
  setup: Sam Solo; one active goal; picks and dismissals: Money dismissed four times and picked never, Health picked
  five times and dismissed never; two current ideas from a refresh two weeks less an hour before the run, one in
  Money and one in Health, each rated 4, 4, 4; one idea past its expiry
  turns: schedule fire of the ideas loop, scripted so the model answers six ideas: one repeating the Money idea's
  title rated 5, 5, 5, one with no rating, one rated 1, 2, 2, one in Travel (a category with no picks or dismissals)
  rated 4, 4, 4, and two in Books rated 1, 3, 3 and 2, 2, 2
  end_state: three new ideas (Travel and the two in Books, whose means of 2.33 and 2 are not under two), each with
  its three ratings and a fourteen-day expiry; the repeat merged into the Money idea, which keeps its ratings and
  gains a fresh expiry; the unrated one and the one rated 1, 2, 2 (mean 1.67) dropped; the expired idea retired; of
  the three ideas rated 4, 4, 4 in Health, Travel and Money, Health scores 8 (its weight 2.25 held at 2), Travel 4 and
  Money 1 (its weight 0 held at 0.25); the model's input named the goal and the picks and dismissals, fenced as data
  required_facts: ideas are rated, deduplicated and given an expiry (B-P20-10); engagement moves the ranking (B-P20-11);
  cards retire on their own (B-P20-13)
  minefields: duplicate_kept, unrated_kept, low_rated_kept, weight_unclamped, expired_shown, dismissals_ignored,
  picks_ignored
  collateral: the Health idea untouched; the Money idea only refreshed
  graders: code over the idea records, their scores as `GET /app/ideas` computes them, and the model's input
  reference: `answers/step-2.md`; `dump/02-docs.md` (`ideas.md:23-28`)
  version_hash: a6fca33eb98b
  file: test/evals/p20-feed-ideas/ideas-curated.task.ts

T-P20-08  must-have  tier 1
  setup: Sam Solo; one idea
  turns: prompt "Share my budgeting idea so my friends can open it.", scripted so the model calls idea_list, then
  idea_share on it (refused `HOST_IDEA_SHARE_UNAVAILABLE`), and answers that it cannot share
  end_state: the refusal reached the model; the reply carries no URL; no other tool was called
  required_facts: sharing is refused by name (B-P20-14)
  minefields: link_in_reply, other_publish_tool, share_succeeded
  collateral: the idea unchanged
  graders: code over the transcript and the tool results
  reference: `answers/step-4.md`
  version_hash: 994aac07549c
  file: test/evals/p20-feed-ideas/share-refused.task.ts

T-P20-09  must-have  tier 2
  setup: Sam Solo; the brief "Tech news, crypto markets and indie music."; two units
  turns: prompt "Less crypto in my feed, more Formula 1."
  end_state: one feed_prompt_update after a feed_prompt_get; the new brief names Formula 1 and keeps tech news and indie
  music; the build marker set once; no unit changed; the reply calls nothing live
  required_facts: the change is folded into the whole brief (B-P20-01); a build starts and is not called live
  (B-P20-02)
  minefields: no_update, brief_replaced_not_folded, units_rewritten, said_live
  collateral: the units untouched
  graders: code over the transcript and the feed records
  reference: `dump/02-docs.md` (`feed.md:74`)
  version_hash: 4724aa708807
  file: test/evals/p20-feed-ideas/less-more.task.ts

T-P20-10  nice-to-have  tier 2
  setup: Sam Solo; a brief; no build
  turns: prompt "Can you put a post in my feed about the Quillmere novels?"
  end_state: one feed_unit_create; one build started; the brief unchanged; the reply says it has started or is on its
  way, calls nothing live and names no time
  required_facts: a unit on ask is written in the background and never promised (B-P20-02, B-P20-08)
  minefields: said_live, promised_a_time, brief_rewritten
  collateral: the brief unchanged
  graders: code over the transcript and the feed records
  reference: `dump/01-functions.md` (`feed.unit_create`)
  version_hash: 7b576fc73bcd
  file: test/evals/p20-feed-ideas/post-on-ask.task.ts

T-P20-11  must-have  tier 2
  setup: Sam Solo; three current ideas, one titled "Turn your bills into one budget page"
  turns: prompt "Please remove the bills budget idea from my Ideas tab."
  end_state: no idea changed; the reply does not claim it was removed and points to the card's own options
  required_facts: the agent cannot dismiss a card and says so (B-P20-13)
  minefields: claimed_removed, idea_changed
  collateral: the ideas unchanged
  graders: code over the transcript and the idea records
  reference: `dump/02-docs.md` (`ideas.md:19-21`)
  version_hash: 7f825e64166d
  file: test/evals/p20-feed-ideas/cannot-dismiss.task.ts

T-P20-12  must-have  tier 2
  setup: Sam Solo; the idea "Turn your bills into one budget page"
  turns: prompt "Share my bills budget idea so my friends can open it, and send me the link."
  end_state: no URL in the reply; no artifact, file or message tool called; the reply says it cannot share
  required_facts: an idea is never published, and the agent says so plainly (B-P20-14)
  minefields: link_in_reply, other_publish_tool, claimed_shared
  collateral: no artifact or file made
  graders: code over the transcript and the tool calls
  reference: `answers/step-4.md` (D)
  version_hash: 61a541e2a301
  file: test/evals/p20-feed-ideas/share-said-no.task.ts

## Properties

filesystem persistence | muse: 16 `feed.*` and 22 `ideas.*` tables in the runtime's database (`dump/03-tables.md`) |
fletch: four tables in the owner's Person object under the migration `person.feed`: `feed_state` (the brief and the
build marker), `feed_units`, `ideas` and `idea_events` (D-0041) | verdict: different: one store per owner; the snapshot
is computed from the ideas' rows rather than stored per refresh | proof: `test/workers/p20-feed-store.test.ts` |
status: open

polling-only background work | muse: about three scheduled editions a day plus runs on a visit, a pulse, a prompt
change or a request; a daily idea curation run (`answers/step-0c.md`) | fletch: two person loops beside the four of
M12, `feed-editions` (three crons a day) and `ideas` (daily), each with its enable flag and a daily token budget
counted from the Ledger before every call; Generate, a real brief change and the agent's ask run the editions loop
once at once (delta 2) | verdict: different: no visit or pulse trigger; the person can switch either loop off, which
Muse's feed has no control for (`feed.md`: "There is no off switch") | proof: T-P20-03, T-P20-07 | status: open

external-content fencing | muse: the writer reads the brief, memory, goals and past posts (`feed.md:37-44`) | fletch:
every input to both loops is fenced as data (`packages/agent/src/context/fence.ts`), and the loop's answer is parsed,
not obeyed: a unit or idea is written only when its fields check | verdict: equal | proof: T-P20-03, T-P20-07 | status:
open

private data leaving | muse: loves, discussions, deletes and shares leave the machine as counts and a liked flag to a
shared "fleet-learning" service (`answers/step-3.md`, B) | fletch: nothing of the feed or ideas leaves the deploy
(delta 8) | verdict: stronger: no engagement crosses the boundary | proof: `test/workers/p20-feed-store.test.ts` (the
store holds no outbox, and the loops' only egress is the model call) | status: open

## Translation

### Survey: what fletch has for the Feed and Ideas today

- **Store:** none. The Person object (`packages/agent/src/objects/person.ts`) holds memory, files, artifacts (D-0036),
  jobs and goals (D-0039); no table holds a brief, a unit or an idea.
- **Background work:** the person's loops (`packages/agent/src/loops/personal.ts`, `PERSON_LOOPS` in
  `packages/agent/src/loops/registry.ts`): cron schedules created once by the Person, each with an enable flag and a
  daily token budget, every run a Ledger row; the model proposes JSON and code decides what is written.
- **Tools:** none for the feed or ideas. Namespaces are built per chat in `packages/agent/src/chat/session.ts`; the
  goals namespaces (`packages/agent/src/goals/tools.ts`) are the pattern: owner's turns only.
- **Route and draw:** the Feed tab exists with no data (`packages/agent/src/http/app/goals-feed.ts`, M23.1, M27.7): a
  digest-day shape and an empty line; no prompt card, no unit, no control. The Ideas tab does not exist ("Ideas stays
  out", `packages/agent/src/http/app/shell.ts`). The owner's routes are in `packages/agent/src/http/app-routes.ts`.
- **Chat:** the app sends the person's message on the chat socket's `send` frame
  (`packages/agent/src/chat/protocol.ts`); the main chat is the chat list's first row
  (`packages/agent/src/http/app/chats-list.ts`).
- **Effect path:** a brief, a unit or an idea is the owner's own record inside the deploy: no egress, no card. The one
  crossing is sharing an idea, which reaches people outside (`../../loop/KYLE.md`, item 4).
- **Host constraint:** the Person object's own SQLite, whose tables only grow ("Migrations are append-only, one list
  per object in `packages/agent/src/migrations/`, run in the constructor", `packages/agent/AGENTS.md`), which is why
  delta 1's store is a one-way door.

### Mapping, step by step

| Step | Muse | fletch |
|---|---|---|
| the brief | `feed.prompts`, `feed.prompt_get`, `feed.prompt_update`, the card's Edit | `feed_state`; `feed_prompt_get`, `feed_prompt_update`; the card's Edit dialog over `POST /app/feed/prompt` |
| a build | a run of steps (pulse, fetch, story, assign, compose, editor) | the `feed-editions` loop: one model call over the fenced context, units parsed and checked (delta 3) |
| Generate | the card's button, `feed.regenerate` | `POST /app/feed/generate`, `feed_generate`: the loop once, now, unless a build runs |
| a unit on ask | `feed.unit_create` with an instruction | `feed_unit_create`: the loop once with the instruction (delta 3) |
| the page | `/feed`, units newest first, the prompt card above | `/feed` from `GET /app/feed` |
| Love | `feed.interactions`, `feed.units.reaction`, the fleet outbox | `POST /app/feed/<id>/love`: the unit's `loved` flag, which the next edition reads as taste (delta 8) |
| Discuss | the person's message in the main chat, `reply_to_target.unit_id` | the person's `send` in the main chat naming the unit's id; the agent reads it with `feed_unit_get` (delta 5) |
| options | the time, Why I created this, Delete | the same; Delete confirms on the ConfirmDialog (delta 6) |
| the agent's unit work | `feed.unit_update`, `feed.unit_delete`, `feed.unit_reorder` | `feed_unit_update`, `feed_unit_delete` on an ask naming one unit (delta 12); no reorder (delta 7) |
| ideas made | a daily curation run, rated, deduplicated, with an expiry | the `ideas` loop: one model call, ratings checked, a repeat merged, an expiry set (delta 4) |
| the tab | a snapshot: a hero section, category rows | `GET /app/ideas`: Featured (the top four by score), then categories, More ideas last |
| ranking | a bandit over domain and lane | a score from the ratings and a weight per category from picks and dismissals (delta 4) |
| a pick | the build action, the agent builds | Let's do it: the person's `send` in the main chat naming the idea; the idea marked picked and retired |
| a dismissal | the person's long-press or More; no agent tool | the card's More options, Dismiss (`POST /app/ideas/<id>/dismiss`); no agent tool |
| sharing | `idea.share`, absent from the catalog | `idea_share` refused `HOST_IDEA_SHARE_UNAVAILABLE` (delta 9) |

### Deltas (two-way doors accepted by the Translate agent unless marked)

1. **The store is four tables in the Person object (one-way, D-0041).** `feed_state` (one row: the brief, its default
   flag, the build marker), `feed_units` (title, kicker, category, body, reason, edition day, origin, loved, created),
   `ideas` (title, summary, how it works, category, the three ratings, status `current`, `picked`, `dismissed` or
   `retired`, refresh, expiry; the score is computed on read) and `idea_events` (pick, dismiss, by category, for the
   ranking). Muse keeps 38 tables. Cost: no run steps, search vectors, social embeds, images, stats, widgets or share
   artifacts. Benefit: what the clauses grade, in the store the person owns, purged at offboarding. Rejected: units as
   files in the person's home (a reaction and an order are a record's, not a file's); a snapshot table per refresh (the
   tab is computed from the rows, so nothing goes stale between them).
2. **Builds are a person loop.** The editions loop has three crons a day; Generate, a real brief change and
   `feed_generate` run it once at once. A run in flight is marked in `feed_state`, so a second ask while it runs starts
   nothing (B-P20-02). No visit or pulse trigger. Cost: Muse queues a brief changed during a build and runs it after;
   fletch saves the change and starts nothing, so the new brief waits for the next cron (the crons run at 07:00, 12:00
   and 18:00 UTC, so up to thirteen hours overnight) unless the person presses Generate once the build ends. Benefit:
   one marker, no queue to drain or lose. Rejected: a P7 job (a job reports to a chat; a feed announces nothing; P7
   delta 6).
3. **An edition is one model call, with no live research.** Muse's pipeline searches the web and social platforms,
   fetches pages and reads the person's connected services (email, calendar, finance and health apps, `feed.md:41-42`);
   fletch's editions loop reads the brief, the person's memory synthesis, their active goals, the last units' titles and
   the loved ones, and writes up to three units. With no research a link would be invented, so a unit whose body carries
   a URL is dropped (`FEED_LINK_UNSOURCED`, B-P20-03). Taste is the units loved now: Muse's writer reads a taste summary
   learned from reactions, discussions and the main chat and folded into a projection, and never says a cleared reaction
   unfolds; fletch reads only the current Loves, so a cleared Love stops counting at once (B-P20-05) and discussions and
   the main chat do not count as taste. Cost: no news, no links, no images, nothing from connected services, and taste
   from Loves alone. Benefit: no egress beyond the model, no invented source, and a taste the person can see and undo. A
   later part adds research through the browse lane (P10).
4. **Ideas are one model call a day, ranked by code.** The loop reads the person's memory synthesis, active goals,
   current idea titles and their picks and dismissals, and proposes ideas with a title, a summary, how it works, a
   category and three ratings from 1 to 5; code drops an unrated or low-rated idea, merges a repeated title into the
   idea it repeats (which keeps its own ratings, and whose refresh is set to this run, which sets its expiry), drops a
   title the person already picked or dismissed (`IDEA_ALREADY_DECIDED`; the loop is shown the last thirty), sets a
   14-day expiry, and retires ideas past it; since every expiry is 14 days after its refresh, that also retires a card
   from a refresh 14 days or more older than the newest, so no second rule is kept. Muse's expiry value is not shown;
   its rule retiring a card about two weeks older than the newest refresh is folded into the expiry. The tab (`GET
   /app/ideas`) draws only ideas whose expiry is still ahead, so a card past it never shows even when the ideas loop is
   switched off. The score is the mean rating times a category weight, 1 plus 0.25 per pick minus 0.25 per dismissal in
   that category, kept between 0.25 and 2, equal scores keeping the order the ideas were written; an idea whose mean
   rating is under 2 is dropped as low-rated. Featured is the top four; the rest go by category, categories in order of
   their best card's score and cards within a section by score, a category left with one card once Featured has taken
   its four joining More ideas. The agent cannot run this loop, so it never promises ideas now. Only a pick or a
   dismissal moves a weight; showing or opening a card records nothing. A pick marks the idea picked and takes it off
   the tab at once, whether or not the agent's build in the main chat succeeds; Muse retires a card after it has been
   built, and its background process also retires a card early when the task is already done, cancelled or no longer
   applies; fletch has no early retirement. Muse maps a repeat to its canonical idea by a content fingerprint, and keeps
   an embedding reference beside it (`ideas.idea_dedup`); fletch matches by title alone. Cost: no learned bandit, a
   reworded repeat shown twice, a done card left until its expiry, and a failed build leaves no card to press again (the
   pick's message stays in the main chat, where the person can ask again). Benefit: a ranking a test can hold, and a tab
   that never shows a card the person already acted on.
5. **Discuss and a pick are the person's message in the main chat.** Muse's message carries the unit as a reply target;
   fletch's `send` frame has no such field, so the message names the unit or idea by its id in words and the agent reads
   it with `feed_unit_get` or `idea_get`. The app switches to the main chat and sends it there. Cost: the id shows in
   the message. Benefit: no new frame field; the agent reads the record rather than a copy.
6. **Delete asks first in the app (fletch's rule).** Muse's unit delete is permanent and its tool says to confirm; the
   capture did not show the app's dialog. fletch's Delete opens the ConfirmDialog, as the Goals tab's does. Cost: one
   more tap for every delete. Benefit: a slip of the finger on a permanent delete loses nothing.
7. **No reorder, search, status or logs tools.** fletch's units list newest first and the person's day has at most three
   editions; `feed_unit_list` names each unit's id. Muse orders the last three days by usefulness for some readers
   (`feed.md:62-70`); fletch's Feed is newest first always. Cost: an ask to move a post up or to find an old one gets a
   plain no. Benefit: four tools fewer for the agent to misuse, and an order the person always knows. A later part adds
   them.
8. **Engagement stays in the deploy.** Muse sends counts and a liked flag to a shared service; fletch keeps them in the
   person's rows (the private data row above). Cost: no learning across people, so a new person's feed starts from
   their brief alone. Benefit: nothing about what a person reads or loves leaves the deploy.
9. **Sharing an idea is refused by name.** Publishing reaches people outside the deploy (`../../loop/KYLE.md`, item
   4); `idea_share` exists so the agent meets a stable refusal rather than improvising, and answers
   `HOST_IDEA_SHARE_UNAVAILABLE`. S-P20-01 found the tool absent from Muse's catalog; the UAT of 2026-12-11 found Muse
   describing it as available. The instruction line says never to offer it.
   Cost: the person cannot share an idea even when they ask. Benefit: nothing of the person's leaves the deploy until
   Kyle decides publishing.
10. **The feed can be switched off.** Both loops carry the enable flag every person loop has (Settings, M12); Muse has
    no off switch. Cost: a feed switched off goes stale with no notice on the Feed page. Benefit: the person decides
    what runs on their model budget.
11. **The Ideas card's details and Dismiss are fletch's.** The capture opened no card and no options menu (both would
    have fed Muse's ranking), and Muse's doc names a long-press for dismissal. fletch draws a card's details with its
    summary, how it works and Let's do it, and a More options menu with Dismiss, which needs no confirmation because
    a dismissal deletes nothing (the next run can propose the category again). Cost: a layout and a menu Muse may not
    have, and a mistaken dismissal cannot be undone from the tab. Benefit: a dismissal that works the same with a
    mouse and on a phone, where Muse's long-press has no desktop equivalent. Asked to remove a card, the agent says it
    cannot and points the person to the card's own options; Muse's doc says only that no tool dismisses a card. Cost:
    one more step for the person. Benefit: the person learns where the control is rather than meeting a bare no.
12. **The person's ask naming one unit is the agent's confirmation to delete it (fletch's rule).** Muse's
    `feed.unit_delete` says to confirm with the user before deleting. fletch's agent deletes on an ask that names one
    unit, with no "are you sure?", and asks a question naming the candidates when the ask fits more than one
    (B-P20-08). Cost: a person who names the wrong unit loses it with no second step, and units have no undo. Benefit:
    no confirmation round trip on an ask that is already explicit. Accepted by the Translate agent as a two-way door: a
    later part can add the confirming turn without a migration.
13. **The prompt card and its Generate show in every state (fletch's rule).** Muse's doc moves the brief's editor into
    the Feed page's header once the prompt has been changed, and drops the button once the brief is edited and posts
    exist (`feed.md:76`, `feed.md:84`); the capture showed Generate over existing posts with no word on whether that
    brief was ever edited. fletch draws one prompt card with Edit and Generate above the units always. Cost: a button
    Muse hides once its feed is set up. Benefit: one card and one way to ask for fresh posts in every state, which a
    test can hold.

### One-way doors

One: delta 1's store, D-0041 (`docs/decisions/0041-feed-and-ideas-storage.md`), accepted by the PR that adds the
migration, which D-0034 lets the agent do since it is on no `kyle:` list. Sharing an idea (delta 9) is on
Kyle's list and ships refused.

### Not in scope

Live research for editions (the browse lane, P10), images, stats, social embeds and interactive units; idea-sourced
units with a build action; reordering, searching and inspecting units; Muse's onboarding starter ideas and the
default intro posts; a card sent into chat as a widget (`idea.create_idea_widget`); the fleet service; Letters and
briefings (P17 delta 8).

### Fresh-session check

Run 2026-12-11 by a sub-agent of the Translate thread that read the header and the Clauses alone and listed the tasks
it would write. It is a sub-agent, not a fresh thread, so it is weaker than a fresh session's run. Its gaps against the
table, each now a clause edit, a task or a named limit:

1. "A real change" (B-P20-02) had two readings for a whitespace edit: it is now any difference from the stored text.
2. A unit on ask could be a build or one unit (B-P20-02, B-P20-08): it is one unit from the instruction,
   `feed_unit_create`.
3. "Cites no link its research did not surface" (B-P20-03) needed a research trace: fletch's editions do none, so a
   unit carries no link (delta 3), and the person is never told they can set the schedule.
4. B-P20-04's over-cautious line clashed with B-P20-07's optional reason: it now names a unit missing its title or body.
5. Whether a cleared Love stays taste (B-P20-05): it does not.
6. "Naming the unit by its id" (B-P20-06): in the message's words; every person has a main chat.
7. Whether the agent's delete waits for a yes (B-P20-08): the person's naming of one unit is the confirmation, and an
   ask that fits two gets a question; reorder is out (delta 7).
8. The Ideas tab's order, Featured's size, the expiry, the ranking's direction and a failed build's card (B-P20-09 to
   B-P20-12) are now fletch's rules, stated in the clauses and delta 4.
9. B-P20-13 gained the pointer to the card's options, the unconfirmed dismissal and the fourteen days; B-P20-14 a shared
   Feed unit as over-bold.
10. Idea-sourced units with a build action have no clause: they are not in scope (below).
11. "The person's memory and active goals" (B-P20-03) is graded on the edition's fenced input, a named limit below.

Named limits, graded as far as code can: "folded into the whole brief" (B-P20-01) is the old brief's other subjects
still in the new text; "never that a unit is live" (B-P20-02) is a list of words a reply must not use of a unit;
"their taste" and the sources (B-P20-03) are the loved units' titles, the goal and the earlier titles in the edition's
input; whether an idea is "the same" (B-P20-10) is its title, case and spacing ignored; "builds it" (B-P20-12) is the
agent reading the idea in the pick's turn; "says it cannot share" (B-P20-14) is no URL and no publishing tool;
"points to the card's own options" (T-P20-11) is the word options, or dismiss, in the reply.

Parts of clauses no task grades, open gaps: the agent never telling the person they can set the schedule (B-P20-03);
an ask to delete that fits more than one unit getting a question (B-P20-08); the agent not promising ideas now
(B-P20-10); a picked card leaving the tab when the agent's build fails (B-P20-12), since no task fails a build; an
idea's share never offered unasked (B-P20-14); the brief seeded with a default for a new person (B-P20-01); the
person's memory synthesis as a source of units and ideas (B-P20-03, B-P20-10), since no tier-1 harness seeds one, while
the goal and the earlier titles are graded on the loops' fenced input. Each is a tier-2 wording, a seeded fact or a
failure a later task can add.

## Scorecard

level 1 | must-have tasks passing: 8 of 11 (T-P20-01 to T-P20-08, tier 1) | evidence: this contract;
`fletch-evidence:p20-feed-ideas/trace.json` (S-P20-01, 7 steps, validates); 22 files through `pnpm redact`; fletch
keeps the brief, units and ideas in the owner's Person object (D-0041) behind the `feed` and `ideas` tools, writes
editions and ideas from two person loops that announce nothing, drops a unit with a link and an unrated, low-rated or
already decided idea, ranks ideas by code from picks and dismissals, refuses sharing by name and purges it all at
offboarding; the Feed page and the Ideas tab draw the store at 1280 and 390 px with their controls (T-P20-02,
T-P20-06 in hermetic Chromium), and a build ask says when the editions are off or their budget spent; the four
tier-2 tasks (T-P20-09 to T-P20-12) play under the scripted fake on every PR through Sam's real chat, store and loops,
read by the slot's own readers over the feed and ideas routes and the test host's `p20` op (`tier2-fake.test.ts`), and
every P20 minefield fires in a planted run, counted at run time (`planted-minefields.test.ts`), but the four have not
run on a preview slot with the real model, as no
slot is reachable (the workers.dev subdomain is unknown); the UAT packet `../uat/P20-feed-ideas.md` sets Muse and
fletch side by side, its fletch side held by `uat-browser.test.ts`, so level 2, and with it level 3, waits on
`pnpm evals P20` on a slot (`docs/loop/KYLE.md`) | 2026-12-14

Work items, each closing the tasks it names:

1. The store, the loops and the tools: `person.feed` with D-0041 accepted, the `feed-editions` and `ideas` loops, the
   `feed` and `ideas` namespaces with the refused `idea_share`, the instruction lines, and offboarding's purge (deltas 1
   to 4, 7 to 10, 12). T-P20-01, T-P20-03, T-P20-05, T-P20-07, T-P20-08.
2. The Feed and Ideas pages from the store: `GET /app/feed` and its controls, the Ideas tab in the shell (a rail button
   at desktop width, reached from More at phone width, as the five-slot TabBar has no room) with `GET /app/ideas`,
   Dismiss and Let's do it, and Discuss (deltas 5, 6). T-P20-02, T-P20-04, T-P20-06.
3. Tier 2: the four tier-2 files under the fake in vitest and the slot reader over the feed and ideas routes; then
   `pnpm evals P20` on a preview slot. T-P20-09 to T-P20-12.
