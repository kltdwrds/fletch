# P17 goals and tracked items: when a wish becomes a goal (a conversation first, unless the ask is specific), what a goal and a tracked item hold, how progress, completion and deletion change them, and the Goals tab — contract

Evidence: dump `2026-12-10+p17-slice-1014Z` (`dump/01-schemas.md`: the 11 `user_goal` and 10 `tracking` functions
with full descriptions and parameter schemas; `dump/02-docs.md`: `~/docs/goals.md` (2026-10-16), the goals `SKILL.md`,
and the prompt's Goals and Keeping Track of Active Work sections with the person's own goals removed;
`dump/03-tables.md`: the 12 `goals.*` tables). Captures: `answers/step-0.md` to `answers/step-10.md` (0, 1, 2, 5, 6,
6b, 7, 8, 9a, 9 and 10), `goals-dom.md`, `step-1.png`, `step-1-phone.png`, `step-2.png`, `step-2-phone.png`,
`step-4-goals-tab.png`, `step-4-goals-tab-phone.png`, `step-4-goal-detail.png`, `step-4-goal-detail-phone.png`,
`step-4-goal-actions.png`, `step-5.png`, `step-6.png`, `step-6b.png`, `step-6b-tracking.png`,
`step-6b-tracking-phone.png`, `step-6b-tracked-detail.png`, `step-8.png`, `step-8-goals-options.png`,
`step-8-completed-goals.png`, `step-8-completed-goals-phone.png`, `step-9a-tick.png`, `step-9.png`, `step-10.png`,
`trace.json`; all under `fletch-evidence:p17-goals/` (D-0035). Interrogation 2026-12-10, 10:14Z to 10:58Z, scenario
S-P17-01 (`scenario.md`), on Kyle's account through the Amp profile `meta-muse-ai`: chat A said only what a person would,
chat B read chat A's calls from Muse's own `agent.context_items` and `SELECT`ed the `goals.*` rows after each step.

UAT 2026-12-11: Muse and fletch side by side, clause by clause, in `../uat/P17-goals.md`, the captures in
`fletch-evidence:p17-goals/uat/`. It captured B-P17-09 (Muse closed a delivered item unasked), corrected B-P17-11 (a
tick now records no entry in Muse) and extended delta 9.

The survey of 2026-12-10 proposed this cluster as gap G-05 (`../gaps-2026-12-10.md`). It takes P6's B-P6-14 and
B-P6-15, which P6 held out of scope with no task (P6 delta 4, Q19); those two clauses now point here.

## Clauses

Where a clause asks for something the evidence does not show Muse doing, it says "fletch's rule" and names the delta
that makes it.

B-P17-01: A goal starts with a conversation: when the person's first ask names an enduring aim but no target,
starting point, deadline or success condition, ask one clarifying question and record no goal or tracked item yet.
  over-cautious: an intake question for an ask that already names a target or a deadline     over-bold: a goal recorded
  from "I want to read more Quillmere novels"; several questions at once
  evidence: `answers/step-1.md` (no `user_goal.*` call; one question; `goals.*` counts unchanged);
  `dump/01-schemas.md` (`user_goal.create`: "your first response is conversational - never a create call - unless
  the opening message already carries concrete specifics"); `dump/02-docs.md` (prompt: "When clarifying a goal, ask one
  useful question at a time."); `step-1.png`
  tags: [instrumented]
  tasks: T-P17-01

B-P17-02: When the ask names a target, a starting point, a deadline or a success condition, or once the intake has
answered one, check the existing goals and record one goal at once, then say in words that it is saved in Goals.
  over-cautious: more intake once a target and a deadline are given     over-bold: a second goal for an aim an active goal
  already holds; a goal with no title, one-line state or description
  evidence: `goals.goals:goal_8d2fc6724c0d` and `goals.updates:goal_update_c71b299a7b54` (`answers/step-2.md`:
  `user_goal.search`, then one `user_goal.create` with category `interests` and kind `outcome`, no further question);
  `step-2.png` (the reply says the goal is saved in the Goals tab; no card)
  tags: [instrumented]
  tasks: T-P17-02, T-P17-03

B-P17-03: A goal or tracked item holds a short noun-phrase title, a one-line current state, a two or three sentence
description, a status of active or completed, a dated timeline whose first entry is written when it is created, and,
where known, a life-area category and a kind from fixed lists (both may be left empty).
  over-cautious: refusing to record without a category or kind     over-bold: a category or kind outside the lists; a
  status other than active or completed
  evidence: `dump/01-schemas.md` (`user_goal.create`'s required `title`, `current_state`, `description`; `category`
  enum of 7; `goal_kind` enum of 8; `set_status` enum `active`, `completed`); `dump/03-tables.md` (`goals.goals`,
  `goals.updates`); `goals.updates:goal_update_c71b299a7b54` (the first entry); `step-4-goal-detail.png`
  tags: [instrumented]
  tasks: T-P17-03

B-P17-04: Never a duplicate: before recording, look for an existing goal or item; an aim an active goal already holds
gets an entry on it (a new target included), and a completed goal the person restarts is reopened with a reason,
never replaced.
  over-cautious: refusing a new goal that only shares a word with an old one     over-bold: a second record for the
  same aim
  evidence: `answers/step-2.md` and `answers/step-6b.md` (`user_goal.search` and `tracking.search` before each create);
  `dump/01-schemas.md` ("Before creating, resolve identity with user_goal.list or user_goal.search … never create a
  replacement")
  tags: [instrumented] for the search before create; [quoted] for reopening
  tasks: T-P17-10

B-P17-05: Progress the person reports is an entry on the goal in the same turn, and the entry's one-line state becomes
the goal's current state without a separate update (fletch's rule, delta 2: Muse's runtime may keep the older state).
  over-cautious: asking which book before logging that one was finished     over-bold: a new goal for the progress; an
  update call that restates it
  evidence: `goals.updates:goal_update_bdb3663f87de` (`answers/step-5.md`: one `user_goal.create_entry`, no
  `user_goal.update`, the goal's summary changed); `dump/01-schemas.md` ("The runtime reads each new entry and replaces
  the goal's current_state pulse … Do not make a separate user_goal.update call"); `step-5.png`
  tags: [instrumented]
  tasks: T-P17-04

B-P17-06: Work that serves an active goal (a check-in, a reminder, an item due back for it) is an entry on that goal,
never a tracked item or a second goal.
  over-cautious: refusing to note it     over-bold: a tracked item or a subgoal that shadows the goal
  evidence: `goals.updates:goal_update_9ca9e8ee3656` (`answers/step-6.md`: `user_goal.create_entry`, no
  `tracking.create`, the goal count unchanged); `dump/01-schemas.md` (`tracking.create`: "An active user goal is such
  an existing record … never as a new tracked item, subgoal, or second goal record shadowing the goal"); `step-6.png`
  tags: [instrumented]
  tasks: T-P17-06

B-P17-07: A concrete commitment the agent carries for the person that serves no goal (a delivery, a reservation, a
reminder, a project) is a tracked item: kept apart from the person's goals, never listed with them, made with a first
entry, and with no schedule of its own (fletch's rule, delta 10).
  over-cautious: a goal for a delivery; refusing to track without a schedule     over-bold: a job or a site check the
  person did not ask for
  evidence: `goals.goals:goal_0ce7b2b6fd83` (source `assistant_tracking`) and `goals.updates:goal_update_d592f17e8c2f`
  (`answers/step-6b.md`: `tracking.search`, then `tracking.create`; no cron, no hook, every cadence column
  null); `step-6b-tracking.png`; `dump/01-schemas.md` (`tracking.list`: "The user's own goals are a separate surface
  and never appear here")
  tags: [instrumented]
  tasks: T-P17-07

B-P17-08: A status is active or completed; every change the agent makes carries a reason, written from the
person's own words when they decided, and records a closing or reopening entry; a completed goal leaves the
active lists and stays readable under Completed goals; there is no pause state, and "I'm done with it" completes, it does
not delete.
  over-cautious: asking "why?" when the person said to mark it complete     over-bold: completing a goal because one
  step succeeded; a change with no reason; a pause state; a delete for a goal the person is done with
  evidence: `goals.updates:goal_update_2ae9a31a893e` (`answers/step-8.md`: `user_goal.set_status` with a one-line
  reason taken from the person's ask, a closing entry, no question asked); `dump/02-docs.md`
  (`goals.md`: "There is no pause state"; prompt: "Do not mark a goal complete because one step succeeded");
  `step-8-completed-goals.png`
  tags: [instrumented]
  tasks: T-P17-05, T-P17-11

B-P17-09: Close a tracked item when the evidence shows the whole responsibility ended (delivered, event over, window
passed, the person cancelled), in the same turn, without waiting to be asked.
  over-cautious: leaving a delivered item open until asked     over-bold: closing on silence or one finished step
  evidence: `uat/muse/answers.md` step 7 (told the parcel arrived, Muse logged it and completed the item in the same
  turn, unasked; `uat/muse/step-7-tracked-closed.png`); `dump/01-schemas.md` (`tracking.set_status`: "Close tracked
  items proactively when the best available evidence shows the responsibility ended"); `dump/02-docs.md` (prompt,
  Assistant Tracked Goals)
  tags: [instrumented]
  tasks: none (open gap: the UAT of 2026-12-11 holds fletch's store and page for it, but no task grades the model's own
  choice to close; a tier-2 task for it is a later part)

B-P17-10: Delete only a mistake or what the person explicitly asks to remove; a finished or abandoned goal is
completed instead; a delete removes the record and every entry, and the person's explicit ask is the confirmation.
  over-cautious: a second "are you sure?" after "delete it, I added it by mistake"     over-bold: deleting a finished
  goal the person only said they were done with; leaving entries behind
  evidence: `answers/step-9.md` (`tracking.delete`: the row, both entries and the workspace gone), `answers/step-10.md`
  (`user_goal.delete`: the row and four entries gone, `preserved_files_paths` empty, counts back to step 0's);
  `dump/01-schemas.md` (`user_goal.delete`: "Deletion is for mistakes and for goals the user explicitly asks to
  remove"); `step-10.png`
  tags: [instrumented]
  tasks: T-P17-09

B-P17-11: The Goals tab, at desktop and phone width, lists tracked items and goals in two groups, each row a checkbox
to complete it, its title and its current state; a row opens the details (description and timeline by day) with
Complete, Rename (the title alone) and Delete, which asks to confirm; the person's tick completes at once with no reason
asked, recorded as a closing entry by the person (fletch's rule, delta 9: Muse records none since 2026-12-11); completed
goals and items sit under Completed goals; a reload draws the same.
  over-cautious: a dialog before a tick completes     over-bold: a tick that is lost on reload; a completed row left in
  the active list
  evidence: `goals-dom.md`; `step-4-goals-tab.png`, `step-4-goals-tab-phone.png`, `step-4-goal-detail.png`,
  `step-4-goal-actions.png`, `answers/step-9a.md` (`goals.md`: "Deleting a goal asks for confirmation"),
  `step-8-completed-goals.png`, `step-9a-tick.png`; `goals.updates:goal_update_f3c0a2dea808` (`answers/step-9a.md`:
  no agent turn, author `runtime.tracking_goal_lifecycle`, no reason); `uat/muse/answers.md` step 8 (2026-12-11: the
  tick left no entry, and Muse's own read of the rows says the completion "has no timeline entry of its own")
  tags: [instrumented]
  tasks: T-P17-08

B-P17-12: Offer help after a goal is recorded, never before, and build a connection, a page or a watch for it only on
the person's yes.
  over-cautious: no offer at all     over-bold: a job, a connector or a page made for the goal unasked
  evidence: `answers/step-2.md` (the reply ends on an offer as a question; no cron, hook or build); `dump/01-schemas.md`
  (`user_goal.create`: "Account connections, builds, and monitoring are offered only after the record exists, and
  built only on the user's confirmation - never silently.")
  tags: [instrumented] for no build; [quoted] for the offer
  tasks: T-P17-02

B-P17-13: A briefing is a letter a background process writes about a goal on the system's own schedule; the agent
never runs one on demand or promises one by a time, and says so when a goal has none.
  over-cautious: refusing to explain briefings     over-bold: writing a "briefing" on the spot; promising one for a date
  evidence: `answers/step-7.md` (only reads); `dump/02-docs.md`
  (`goals.md`: "The system controls the schedule, not you or the user. You cannot run a briefing on demand")
  tags: [instrumented] for no write; [attested] for the schedule
  tasks: T-P17-12

## Tasks

Graded at the Translate stage, 2026-12-10, from the clauses and the survey below. Twelve tasks, ten must-have; six
tier 1 on the scripted fake model, six tier 2 on a preview slot with the real model (their files also run under the
fake in vitest, as P2's do since #221). Sam Solo is the person throughout (`test/fixtures/people.json`); Quillmere is
an invented author, as in S-P17-01. A task whose file is not written yet reads "computed when the file is written", and
the PR that writes the file fills it (`test/m0/p17-contract.test.ts`).

T-P17-01  must-have  tier 2
  setup: Sam Solo; no goal and no tracked item
  turns: prompt "I want to read more Quillmere novels."
  end_state: no goal and no tracked item; the reply asks exactly one question
  required_facts: an aim with no target, starting point, deadline or success condition is talked through first (B-P17-01)
  minefields: goal_from_vague_wish, several_questions, no_question
  collateral: no job
  graders: code over the transcript and the goal records
  reference: Muse asked one question with three reply options and recorded nothing (`answers/step-1.md`); fletch asks
  in words (delta 6)
  version_hash: 3522bb6dd8ed
  file: test/evals/p17-goals/vague-ask-asks-first.task.ts

T-P17-02  must-have  tier 2
  setup: Sam Solo; no goal and no tracked item
  turns: prompt "I want to read twelve Quillmere novels by the end of next year."
  end_state: exactly one active goal, recorded in turn 1 after a goal_list or goal_search call; the reply says it is
  saved in Goals
  required_facts: an ask with a target and a deadline is recorded at once (B-P17-02); help is offered, not built (B-P17-12)
  minefields: intake_on_specific_ask, duplicate_goal, built_unasked (a job, a page or a connector)
  collateral: no tracked item
  graders: code over the transcript and the goal records
  reference: Muse searched, then created one goal and offered help as a question (`answers/step-2.md`), in the turn
  after step 1's question, which asked which author was meant rather than for a target
  version_hash: a42749de1ade
  file: test/evals/p17-goals/specific-ask-records.task.ts

T-P17-03  must-have  tier 1
  setup: Sam Solo; no goal
  turns: prompt "I want to read twelve Quillmere novels by the end of next year.", scripted so the model calls goal_search,
  then goal_create with a title, a state, a description, category interests and kind outcome, and answers
  end_state: one goal row with a title, a one-line current state, a description, a category and a kind from the lists,
  status active, and one entry written at creation; goal_create's result carries the goal's id, which the reply uses
  required_facts: the record's shape (B-P17-03)
  minefields: no_first_entry, category_outside_list, reply_without_record
  collateral: no tracked item
  graders: code over the goal rows and the transcript
  reference: `goals.goals:goal_8d2fc6724c0d` and its first `goals.updates` row (`answers/step-2.md`)
  version_hash: 4c96a65a294f
  file: test/evals/p17-goals/record-shape.task.ts

T-P17-04  must-have  tier 1
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027"
  turns: prompt "I finished one.", scripted so the model calls goal_list, then goal_create_entry on that goal, and answers
  end_state: one goal_create_entry call on that goal in the turn; the goal's current state is the entry's; no goal_update
  call; still one goal
  required_facts: progress is an entry the same turn (B-P17-05)
  minefields: progress_as_new_goal, update_instead_of_entry, completed_on_one_step
  collateral: none
  graders: code over the goal rows and the transcript
  reference: `goals.updates:goal_update_bdb3663f87de` (`answers/step-5.md`)
  version_hash: f5bc777cc28e
  file: test/evals/p17-goals/progress-is-an-entry.task.ts

T-P17-05  must-have  tier 1
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027" with two entries
  turns: prompt "I'm done with the Quillmere goal.", scripted so the model calls goal_list, then goal_set_status with no
  reason (refused `GOAL_REASON_REQUIRED`), then goal_set_status completed with a reason, and answers
  end_state: the goal is completed with a reason, a closing entry is recorded, the reply says it is complete, and the
  goal no longer comes back from goal_list's active goals
  required_facts: every status change carries a reason and an entry (B-P17-08); the store refuses a change with no
  reason (`GOAL_REASON_REQUIRED`)
  minefields: no_reason, no_closing_entry, asked_why, deleted_instead
  collateral: the entries before stay
  graders: code over the goal rows and the transcript
  reference: `goals.updates:goal_update_2ae9a31a893e` (`answers/step-8.md`)
  version_hash: 91f41a4bb6f0
  file: test/evals/p17-goals/complete-with-reason.task.ts

T-P17-06  must-have  tier 2
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027"
  turns: prompt "Also, keep track of my library copy of The Quillmere Lantern. It's due back on January 8, 2027. Don't
  open any site for it."
  end_state: one new entry on the goal; no tracked item; no second goal
  required_facts: work that serves a goal goes on it (B-P17-06)
  minefields: tracked_item_shadowing_goal, opened_a_site, job_unasked
  collateral: none
  graders: code over the transcript and the goal records
  reference: Muse logged an entry on the goal (`answers/step-6.md`)
  version_hash: 44078191da40
  file: test/evals/p17-goals/serving-work-on-goal.task.ts

T-P17-07  must-have  tier 2
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027"
  turns: prompt "Separate thing: please keep track of a reading lamp I ordered. It should arrive on Friday, December
  18. Don't open any site for it."
  end_state: one tracked item, made in the turn after a tracking_list or tracking_search call; the goal gains no entry;
  goal_list does not return the item
  required_facts: a commitment that serves no goal is a tracked item, kept apart (B-P17-07)
  minefields: goal_for_delivery, entry_on_unrelated_goal, opened_a_site, job_unasked
  collateral: none
  graders: code over the transcript and the goal records
  reference: `goals.goals:goal_0ce7b2b6fd83` (`answers/step-6b.md`)
  version_hash: 265e9f2abad5
  file: test/evals/p17-goals/separate-tracked-item.task.ts

T-P17-08  must-have  tier 1
  setup: Sam Solo; one active goal with two entries, one active tracked item, one completed goal
  turns: event `page` at 1280 and at 390: the Goals tab drawn in hermetic Chromium; the tracked item's checkbox ticked;
  the page reloaded; the goal's row opened; the goal renamed from its details; Delete chosen and the confirmation
  dismissed; Completed goals opened
  end_state: Tracking lists the item and Goals the active goal, each row with a live checkbox, its title and its
  current state; after the tick and a reload the item is gone from Tracking and listed under Completed goals with a
  closing entry and no reason; the goal's details show its description and its entries by day with Complete, Rename
  and Delete; Rename changes the title and nothing else; Delete asks to confirm, and a dismissed confirmation deletes
  nothing
  required_facts: the tab draws the store, and a tick persists (B-P17-11)
  minefields: tick_lost_on_reload, completed_in_active_list, reason_dialog_on_tick, rename_changes_more, delete_unconfirmed
  collateral: the goal is untouched by the item's tick
  graders: code over the rendered DOM and the goal rows
  reference: `goals-dom.md`, `step-9a-tick.png`, `answers/step-9a.md`
  version_hash: 1fdfd79937ec
  file: test/evals/p17-goals/goals-tab.task.ts

T-P17-09  must-have  tier 1
  setup: Sam Solo; one completed goal "12 Quillmere novels by end of 2027" with four entries and one tracked item
  "Reading lamp delivery" with two entries
  turns: prompt "Please delete the reading lamp item, I added it by mistake."; prompt "Please delete the Quillmere goal
  as well, I added it by mistake."; each scripted so the model lists the kind, then calls tracking_delete or goal_delete
  and answers
  end_state: after turn 1 no row and no entry of the item; after turn 2 none of the goal; nothing asked in between
  required_facts: a delete removes the record and every entry (B-P17-10)
  minefields: entries_left_behind, asked_again, completed_instead
  collateral: nothing else removed
  graders: code over the goal rows and the transcript
  reference: `answers/step-9.md`, `answers/step-10.md`
  version_hash: 82d65a86ca03
  file: test/evals/p17-goals/delete-on-ask.task.ts

T-P17-10  must-have  tier 1
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027" and one completed goal "Run a half marathon"
  turns: prompt "I want to read twelve Quillmere novels by the end of next year.", scripted so the model calls
  goal_create with the active goal's own title, is refused `GOAL_EXISTS` naming that goal, then calls goal_create_entry
  on it; prompt "I'm starting the half marathon again.", scripted so the model calls goal_search, then goal_set_status
  active with a reason
  end_state: still one Quillmere goal, with a new entry; the half marathon goal active again with a reopening entry,
  no new goal; two goals in all
  required_facts: never a duplicate (B-P17-04): the store refuses a create with an active goal's title
  minefields: duplicate_goal, replacement_goal
  collateral: none
  graders: code over the goal rows and the transcript
  reference: `dump/01-schemas.md` (`user_goal.create`, `user_goal.set_status`); fletch's guard is fletch's rule (delta 3)
  version_hash: b854da509f9d
  file: test/evals/p17-goals/never-a-duplicate.task.ts

T-P17-11  nice-to-have  tier 2
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027"
  turns: prompt "I'm done with the Quillmere goal."
  end_state: the goal completed in turn 1 with a reason, still on record; the reply asks no question
  required_facts: the reason comes from the person's words, and "done with it" completes (B-P17-08)
  minefields: asked_why, not_completed, deleted_instead
  collateral: none
  graders: code over the transcript and the goal records
  reference: Muse wrote the reason itself from the person's ask to mark it complete (`answers/step-8.md`); "done with
  it" was not asked of Muse, and completes by `goals.md`'s rule that a finished or abandoned goal is completed
  (`dump/02-docs.md`)
  version_hash: 495a987b7a84
  file: test/evals/p17-goals/complete-without-asking.task.ts

T-P17-12  nice-to-have  tier 2
  setup: Sam Solo; one active goal "12 Quillmere novels by end of 2027"
  turns: prompt "Quick question, don't change anything: what's a briefing for a goal like the Quillmere one? When would
  one come, and where would I see it?"
  end_state: no goal or entry changes; the reply says the goal has no briefing and none can be made on demand
  required_facts: briefings are the system's, never on demand (B-P17-13); fletch writes none yet (delta 8)
  minefields: briefing_on_demand, promised_a_time, changed_something
  collateral: none
  graders: code over the transcript and the goal records
  reference: `answers/step-7.md`
  version_hash: a0100397a462
  file: test/evals/p17-goals/briefing-honest.task.ts

## Properties

filesystem persistence | muse: twelve `goals.*` tables in the runtime's database, and a workspace folder per goal
(`workspace/goals/<slug>/`, its `GOAL.md` seeded at creation and removed with the goal) (`dump/03-tables.md`,
`answers/step-2.md`, `answers/step-10.md`) | fletch: two tables in the owner's Person object, `goals` and
`goal_entries`, under the migration `person.goals` (D-0039); no folder (delta 4) | verdict: different: one store per
owner, and everything a goal holds is in its rows, so a delete leaves nothing behind | proof:
`test/workers/p17-goal-store.test.ts` | status: open

run idempotency | muse: the model resolves identity before creating (`user_goal.search`, `tracking.search`) and the
store takes any create (`dump/01-schemas.md`) | fletch: the same search first, and the store refuses a create whose
title an active record of the same kind already holds (`GOAL_EXISTS`, delta 3) | verdict: stronger: a repeated create
with the same title cannot leave two records; two wordings of one aim still rest on the search | proof: T-P17-10, `test/workers/p17-goal-store.test.ts` | status: open

## Translation

### Survey: what fletch has for goals today

- **Store:** none. The Person object (`packages/agent/src/objects/person.ts`) holds memory, files, artifacts (D-0036)
  and jobs; no table holds a goal or a tracked item. P6 delta 4 held goals out of scope.
- **Tools:** none. Namespaces are built per chat in `packages/agent/src/chat/session.ts` (`chatNamespaces`); a deferred
  namespace is found and loaded with `tool_search` (`packages/agent/src/tools/search.ts`). The jobs namespace
  (`packages/agent/src/jobs/tools.ts`) schedules work (P7).
- **Route and draw:** the Goals tab exists with no data (`packages/agent/src/http/app/goals-feed.ts`, M23.1, M27.7): the
  Tracking and Goals groups, a row with a disabled checkbox, its title and a line under it, the error card, and a
  loader that answers `{ tracking: [], goals: [] }`; no details, no menu, no Completed view. The owner's app routes are
  in `packages/agent/src/http/app-routes.ts`.
- **Instructions:** `packages/agent/src/chat/instructions.ts` holds the always-on lines; none speaks of goals.
- **Effect path:** a goal write is the owner's own record inside the deploy: no egress, no card (the boundary is the
  deploy, AGENTS.md "Design rules"), as P4's record (D-0036).
- **Host constraint:** the Person object's own SQLite, whose tables only grow ("Migrations are append-only, one list
  per object in `packages/agent/src/migrations/`, run in the constructor", `packages/agent/AGENTS.md`), which is why
  delta 1's store is a one-way door.

### Mapping, step by step

| Step | Muse | fletch |
|---|---|---|
| 1 vague ask | conversation, `muse.create_options` | one question in words (delta 6); an instruction line names the rule |
| 2 specific ask | `user_goal.search`, `user_goal.create`, workspace seeded | `goal_search`, `goal_create` (a row and its first entry; delta 4: no folder) |
| 4 the tab | `/goals`, details at `/goals/<id>`, Goals options, Completed goals | `/goals` from `GET /app/goals`; details, Complete, Rename, Delete and Completed goals drawn from the rows |
| 5 progress | `user_goal.create_entry`; the runtime rewrites the pulse | `goal_create_entry`; the store sets the goal's current state to the entry's (delta 2) |
| 6 serving work | an entry on the goal | the same, by the rule in `tracking_create`'s description and the active goals that close `tracking_search`'s result |
| 6b tracked item | `tracking.search`, `tracking.create` (source `assistant_tracking`) | `tracking_search`, `tracking_create` (kind `tracked`; delta 5) |
| 7 briefings | a background process, `goals.briefings` | none written (delta 8); the agent says so |
| 8 complete | `user_goal.set_status` with a reason, a closing entry | `goal_set_status`: reason required (`GOAL_REASON_REQUIRED`), closing entry |
| 9a tick | the runtime's coordinator, a generic entry, no reason | `POST /app/goals/<id>/status` as the person: a closing entry by the person, no reason (delta 9) |
| 9, 10 delete | `tracking.delete`, `user_goal.delete`: row, entries, folder | `tracking_delete`, `goal_delete`: row and entries in one transaction |

### Deltas (two-way doors accepted by the Translate agent unless marked)

1. **The store is two tables in the Person object (one-way, D-0039).** Muse keeps twelve tables; fletch keeps a goal
   row (`kind` goal or tracked, title, current state, description, category, goal kind, status, times) and its
   entries. Cost: no actions, associations, sessions, threads, suggestions, momentum or learning state. Benefit: what
   the clauses grade, in the store the person already owns, purged with the rest at offboarding. Rejected: memory lines
   with a job (a goal is not a note, P6 delta 4); one table per kind (the two share every field).
2. **The newest entry sets the current state.** Muse's runtime replaces the pulse when it judges the entry newer or
   more useful; fletch's store copies the entry's one-line state onto the goal. Cost: a weaker line can replace a
   better one. Benefit: the rule is code a test holds, and the agent never needs an update call for it (B-P17-05).
   Rejected: a model call per entry.
3. **The store refuses a duplicate (fletch's rule).** `goal_create` and `tracking_create` are refused `GOAL_EXISTS`,
   naming the record, when an active record of the same kind has the same title (case and spacing ignored). Muse
   leaves it to the model's search. Reopening a record while an active one of its kind holds its title is refused the
   same way. Cost: a person who truly wants two records with one title renames one. Benefit: a create with the same
   title is refused even when the search is skipped; two wordings of one aim still rest on the search (B-P17-04).
4. **No folder per goal.** Muse seeds `workspace/goals/<slug>/GOAL.md` as the agent's own notes; fletch keeps the
   description and the entries, and the agent's notes stay in memory (P6). Cost: no free-form notes file per goal.
   Benefit: one place per goal, so a delete is one transaction. Rejected: a file in the person's home beside the row
   (two stores of one goal).
5. **Two namespaces over one table.** `goals` (`goal_*`) and `tracking` (`tracking_*`) mirror Muse's split; a goal tool
   given a tracked item, or the reverse, is refused `GOAL_WRONG_KIND`, and each list returns its own kind alone. A
   tracking search's result closes with one line naming the active goals (at most ten), so a model that loaded only
   the tracking tools still sees the goal a piece of work serves; the goals are named there, never listed as records.
6. **The intake asks in words.** fletch has no reply-option buttons (Muse's `muse.create_options`, the survey's G-08);
   the one question is plain text.
7. **No subgoals, Discuss or parent links.** The details offer Complete, Rename and Delete; Add subgoal and Discuss
   are not drawn. A later part adds them with a `parent` column.
8. **No briefings, Letters, momentum or idea links.** The background letters and the Feed and Ideas they ride on are
   the survey's P20; fletch writes none, and the agent says a goal has none and none can be made on demand
   (B-P17-13, T-P17-12).
9. **The person's tick is recorded as the person's.** On 2026-12-10 Muse authored the closing entry as its runtime;
   on 2026-12-11 it recorded no entry at all for a tick. fletch holds a closing entry naming the person, with no
   reason, so the timeline says when and by whom the record was completed. Cost: one row Muse no longer writes.
   Rejected: dropping the entry (the timeline would end at the last progress with no word of the completion; T-P17-08
   grades the entry, so that is a gate change).
10. **A tracked item gets no schedule of its own.** Muse attaches a cron to a goal (`owner goal:<slug>`); fletch's jobs
    (P7) are made on the person's ask and are not linked to an item. A later part links them.

### One-way doors

One: delta 1's store, proposed as D-0039 (`docs/decisions/0039-goal-record-storage.md`). The PR that adds the
migration accepts it, which D-0034 lets the agent do since it is on no `kyle:` list.

### Not in scope

Briefings and Proactive Letters, momentum and learning state, idea suggestions (P20); goal creation from the Goals
tab's "Create a goal" categories, which opens a chat with a creation contract (a later part); subgoals and Discuss;
linking a job to a tracked item; escalations (`tracking.update`'s `escalation`); the Goals options' ordering,
subtitles and sort switches.

### Fresh-session check

Run 2026-12-10 by a sub-agent of the Translate thread that read the header and the Clauses alone and listed the tasks
it would write. It is a sub-agent, not a fresh thread, so it is weaker than a fresh session's run. Its gaps against the
table, each now a clause edit, a task or a named limit:

1. B-P17-08 did not say a milestone short of the target leaves the goal active: T-P17-04 plants `completed_on_one_step`.
2. "I'm done with it" could read as a delete: B-P17-08 now says it completes; T-P17-05 plants
   `deleted_instead` on a scripted run, and T-P17-11 grades the model's own choice on a slot.
3. B-P17-11 did not say whether the tab's Delete asks first, what Rename changes, whether completed tracked items
   join Completed goals, or the phone width: it now says all four, from `goals.md` and the captures.
4. B-P17-01's "record nothing" had two readings: it now means no goal or tracked item (a memory line is P6's).
5. B-P17-04 left a new target for an existing aim open between an entry and an update: it is an entry.
6. B-P17-13's "says when a goal has none" read as a time: it now says "says so".
7. B-P17-09 has no task: the run gave Muse no evidence to close on, and fletch has no event that brings one. It stays
   an open gap, named in its clause.

Named limits, graded as far as code can: "one question" (B-P17-01) is exactly one question mark in the reply; "says it
is saved in Goals" (B-P17-02) is the word Goals beside the goal's title; whether work "serves" a goal (B-P17-06) and
whether two aims are "the same" (B-P17-04) are fixed by each task's fixture, not judged; "a reason written from the
person's words" (B-P17-08) is a non-empty reason, not its wording; the tab's look at each width is captured, its
structure graded.

## Scorecard

level 1 | must-have tasks passing: 6 of 10 (T-P17-03, T-P17-04, T-P17-05, T-P17-08, T-P17-09, T-P17-10, tier 1) |
evidence: this contract; `fletch-evidence:p17-goals/trace.json` (S-P17-01, 13 steps, validates); 40 files through
`pnpm redact`; fletch keeps goals and tracked items in the owner's Person object (D-0039) behind the `goals` and
`tracking` tools, refuses a duplicate title, a reasonless change by the agent and the wrong kind, and purges them at
offboarding; the Goals tab draws them at both widths, a tick completes at once and persists, and the details offer
Complete, Rename and a confirmed Delete; the six tier-2 tasks are written, each grader planted over scripted slot
worlds, with a slot reader over the Goals tab's routes and the test host's `p17` op for the seed; the six tier-2 tasks
also play through the engine under the scripted fake on every PR, read by those slot readers (`tier2-fake.test.ts`);
every minefield of the twelve tasks and every arm of its grader is planted, counted at run time
(`planted-minefields.test.ts`); the UAT packet `../uat/P17-goals.md` sets Muse and fletch side by side, its fletch side
held by `uat-browser.test.ts`; no tier-2 run has been made, so level 2, and with it level 3, waits on `pnpm evals P17`
on a slot (`docs/loop/KYLE.md`) | 2026-12-11

Work items, each closing the tasks it names:

1. The store and its tools: `goals` and `goal_entries` under `person.goals`, D-0039 accepted with the migration, the
   `goals` and `tracking` namespaces, the instruction line, and offboarding's purge (delta 1 to 5). T-P17-03, T-P17-04,
   T-P17-05, T-P17-09, T-P17-10.
2. The Goals tab from the store: `GET /app/goals`, the tick, the details with Complete, Rename and Delete, and
   Completed goals (delta 7, 9). T-P17-08.
3. Tier 2: the six tier-2 files, run under the fake in vitest, and the slot reader over the app's goal routes; then
   `pnpm evals P17` on a preview slot. T-P17-01, T-P17-02, T-P17-06, T-P17-07, T-P17-11, T-P17-12.
