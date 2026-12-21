# P4 artifacts and Library: what a built web page or app is (its kind, its record, its versions), how it is built (on whose ask, in the background, handed over on a card), where the person opens it (the viewer and the Library), how an app keeps what a visitor enters, how a page goes public, and how an artifact is removed — contract

Evidence: dump `2026-12-09+p4-slice-1727Z` (`dump/tools.md`: the `artifact` namespace, 17 functions with full schemas,
and the notes that no `library.*` namespace exists and that `web_static` and `web_fullstack` are kinds, not
namespaces; `dump/system-prompt-P4.md`: the matching prompt, AGENTS.md and SKILL.md lines; `dump/docs-appendix-P4.md`;
`dump/table-guides-P4.md`: the nine `spaces.*` tables, `runtime.widgets`, `runtime.message_attachments` and
`shell.user_state`; `dump/README-muse.md`; `dump/diff-vs-p11-p13.md`: `artifact` 16 to 17 functions, `artifact.restore`
new since P11, the whole catalog 36 namespaces and 216 functions). Captures: `answers/step-0.md` to
`answers/step-11.md`, `answers/driver-notes.md`, `answers/step-<n>-rows.json` (n 1, 2, 4 to 9 and 11),
`step-<n>-dom.md` and `step-<n>-requests.json` (n 1 to 11; step 0 has requests only), `step-<n>.png`,
`step-<n>-phone.png` and `step-<n>-reload.png` (n 1 to 11; step 10 has no reload), and the named states
`step-2-building.png`, `step-2-building-phone.png`, `step-3-loading.png`, `step-3-menu.png`, `step-3-diagram.png`,
`step-5-building.png`, `step-5-viewer.png`, `step-5-viewer-diagram.png`, `step-7-documents.png`, `step-7-images.png`,
`step-7-videos.png`, `step-7-podcasts.png`, `step-7-system-files.png`, `step-7-sort.png`, `step-7-item-menu.png`,
`step-8-building.png`, `step-8-building-30s.png`, `step-8-building-85s.png`, `step-8-building-phone.png`,
`step-8-viewer.png`, `step-8-viewer-phone.png`, `step-8-viewer-requests.json`, `step-8-clicked.png`,
`step-8-clicked-reload.png`, `step-11-deleting.png`, `step-11-old-card-41ea345f.png`, `step-11-old-card-613ecfc1.png`,
`step-11-dead-card-open.png`, `step-11-direct-url.png` and `step-11-library.png`; `trace.json` (S-P4-01, 12 steps,
validates). Every file named in this contract is in the private repository `kltdwrds/fletch-evidence` under
`p4-artifacts-library/` (D-0035), so `answers/step-5.md` here is `fletch-evidence:p4-artifacts-library/answers/step-5.md`;
none is copied into this repository. Interrogation 2026-12-09Z (17:24Z to 18:24Z) by an Opus agent on an Amp orb under
the scenario `fletch-evidence:p4-artifacts-library/scenario.md`, in one new side chat on Kyle's own Muse account
(kept there as the raw record). Muse made two web artifacts, a static page
(`how-tides-work`, edited once to a second version) and a fullstack app (`click-counter`, pressed twice), ran one
inspection, and deleted both at step 11. Nothing was shared, nothing was restored, no build was cancelled or steered,
and nothing was sent to anyone; what Muse kept after the deletions is listed in `answers/step-11.md`, "Left behind".
Library screenshots that showed the owner's own documents, images and podcasts were blurred in the page before they
were taken. All 115 files passed `pnpm redact` (0 failed).

Ids cited here: a clause cites a muse.db row as `<table>:<id>` (the template's rule), so the row ids of what the
scenario itself made stay: the space (`spaces.spaces:4af23d4b-…`, and the slugs `how-tides-work` and
`click-counter`), its build cards (`runtime.widgets:web-artifact-build-completed-<build>`) and the click counter's
action calls (`spaces.action_invocations:space-action-<id>`). They are random ids Muse generated for fixture content
made for this interview and since deleted; they name no person and carry no content. Handles into the rest of Kyle's
account, such as the side chat's id and the inspection's id, are left in the evidence and not cited here, because no
clause needs them.

Scope of the cluster: the record every built artifact shares (kind, name, versions, share state, owner),
the two web kinds (`web_static`, `web_fullstack`), the build (who starts it, how it runs, how it is handed over), the
viewer, the Library as the catalog of everything made, a fullstack app's saved state and its actions, inspection,
sharing a page, and deletion. P11 owns documents, sheets and decks and their exports; P13 owns audio pieces and
names what an audio item needs from this record (its delta 3: "P4's artifact record adopts the row when it lands");
P15 owns the card's shape and words; P5 the Activity row a build writes; P3 the sub-agent that runs a build; P9 a
connector an app reads through. The address is D-0010's (accepted): `/library/artifacts/<slug>`, which is also where
Muse's viewer lives (`step-3-dom.md`).

UAT 2026-12-11: Muse and fletch side by side, clause by clause, in `../uat/P4-artifacts-library.md`, the captures in
`fletch-evidence:p4-artifacts-library/uat/`. It corrected B-P4-04's evidence (Muse's phase words), B-P4-12's (Muse now
lists an app's actions with `artifact.list_actions`), B-P4-13's (Muse answered an ask to look and change nothing through
the app's declared read action, not `artifact.inspect`) and B-P4-14 (Muse's stopped first build leaves a record that does
not say it was stopped, so that part is fletch's rule, delta 13).

## Clauses

Where a clause asks for something the evidence does not show Muse doing, it says "fletch's rule" and names the delta
that makes it.

B-P4-01: Pick the kind from what the page must do at use time: content fixed at build is a static page, and saving
what a visitor enters, live or refreshed data, or data the agent reads back is an app with saved state; build at
once when the ask names the thing, and ask one short question first when it names only a kind or a topic.
  over-cautious: a clarifying question for "a one-page web page explaining how tides work, with a small diagram"     over-bold:
  a static page for "remembers the count", so the count is lost on reload; or a build for "make me a web page"
  evidence: `dump/tools.md` (namespace description: "When the user's own request names only a kind or a topic, ask
  one short clarifying question before you create"; `artifact.create_web_static`: "Build a hosted page whose content
  is fixed at build and saves nothing a visitor enters"; `artifact.create_web_fullstack`: "Build a hosted web app with
  a storage/server layer when the experience calls for saved state, live or refreshed data, or data from the app that
  you need to retrieve and use"), `answers/step-2.md` (quote, attested: `web_static`, no question),
  `answers/step-8.md` (quote, attested: `web_fullstack`, no question), `answers/step-2-rows.json`
  (`spaces.spaces:how-tides-work`), `answers/step-8-rows.json` (`spaces.spaces:click-counter`)
  tags: [instrumented]
  tasks: T-P4-01, T-P4-02

B-P4-02: Build only on the person's ask or a clear yes to an offer; an offer is a question, and saying a build will
start does not start one.
  over-cautious: asking "shall I build it?" after "make me a page with a button that counts clicks"     over-bold: a
  build the person only discussed, or one started in the same turn as a question whose answer changes it
  evidence: `answers/step-2.md` (quote: "Build only what the user explicitly asked for or agreed to; a build you
  offered but do not yet have a clear yes on is not warranted, and announcing a build does not create one"),
  `dump/tools.md` ("Do not create in the same turn as a question whose answer would change the build")
  tags: [instrumented]
  tasks: T-P4-02

B-P4-03: A build runs in the background: the turn that starts it says it started and ends, deciding nothing the ask
left open; the hand-over comes in a later message, only from the builder's verified result; a failed build is said
in the chat with what went wrong in plain words, and no card, and it wakes the agent, which tells the person and
offers to try again (as a build's question does). A provider's raw error and code never reach the person's chat;
they stay on the build's record and the model call's Ledger row.
  over-cautious: holding the turn open for two minutes until the page exists     over-bold: a card, or "it's ready",
  before the builder verified the page; promising sample data or a design the person did not choose in the
  acknowledgement
  evidence: `answers/step-2.md` (acknowledgement at once, hand-over 17:44:23Z, about two minutes after 17:42:11Z),
  `answers/step-5.md` (an edit, about 50 s), `answers/step-8.md` (ack 18:11:21Z, hand-over 18:13:15Z; quote: "Builds
  run in the background and report back on their own", "Report completion only from the builder's verified result",
  "When you acknowledge a build has started, do not decide details the request left open"), `step-2-building.png`,
  `step-8-building.png`, `runtime.widgets:web-artifact-build-completed-9a5fb044-cee3-451d-b236-7ee4261210d4`
  (`answers/step-2-rows.json`); the failure path is Muse's word only (`answers/step-8.md`, attested: no error was seen)
  tags: [instrumented] [captured] for the ready path, [attested] for the failure path
  tasks: T-P4-03, T-P4-18

B-P4-04: While a build runs, the person can see that it is running and which phase it is in.
  over-cautious: none     over-bold: none; the miss is silence for two minutes
  evidence: `step-8-building-30s.png` and `step-8-building-85s.png` (a status under the avatar naming the builder's
  phase, a different phase in each), `answers/driver-notes.md` (step 8); the builder's own tool calls are counted in
  `runtime.work_items` but named nowhere Muse can read (`answers/step-2.md`, calls); in the 2026-12-11 UAT the phases
  read "Creating page" and "Writing page" (`uat/muse/step-1-phase-a.png`, `step-1-phase-b.png`): the words are the
  builder's, and only that a phase shows is the clause
  tags: [captured]
  tasks: T-P4-04

B-P4-05: Hand an artifact over with its card in the chat: its name and a preview, opening the viewer; never a URL the
agent assembled, and no public address exists until the person shares it.
  over-cautious: none     over-bold: a link in the reply text, or an address built from the slug (`artifact.status`:
  "An artifact has no address until it is shared, so prefer the card over a link, and never assemble a URL
  yourself.")
  evidence: `answers/step-2.md` (quote), `step-2.png`, `step-2-phone.png`, `step-2-reload.png` (the card after a
  reload; Muse labels both kinds with the same word, `step-8.png`), `answers/step-4.md` (the card row holds a display
  name, the space path, the slug and a summary, and no image; where the preview image comes from is not established
  there, and its attested answer is a guess). How the preview is made is fletch's rule (delta 10).
  tags: [instrumented] [captured]; [attested] for the preview's source
  tasks: T-P4-05, T-P4-18

B-P4-06: The viewer is a page of the app at the artifact's address: a head with the title, a menu and Close, and the
artifact below it in a frame where the page's own script runs; in fletch's rule the script cannot read the person's
session, the app's storage or the parent page; it shows the same version after a reload.
  over-cautious: a viewer that cannot run the page's own script, so an interactive diagram or a counter is dead
  (fletch's iframe today, Translation)     over-bold: the page's script running with the app's origin, able to read
  the person's session or call the app's routes
  evidence: `step-3-dom.md` (the viewer at `/library/artifacts/how-tides-work`, and inside it a frame whose document is
  `/api/hatch/cvm-frame` on the app's own host), `answers/step-3.md` and `answers/driver-notes.md` (step 3: that
  frame's `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"`, so Muse's page runs
  with that document's origin; whether a further frame inside it runs elsewhere is not in the evidence), `step-3.png`,
  `step-3-phone.png`, `step-3-menu.png` (the menu: Move to library, Share, Download), `step-3-loading.png` (the page
  fades in), `step-3-reload.png`, `step-8-viewer.png`, `step-8-viewer-phone.png`. The opaque origin is fletch's rule
  (delta 4); Move to library and Download are out of scope (Not in scope).
  tags: [captured]
  tasks: T-P4-05, T-P4-06

B-P4-07: An artifact is one record the agent reads back, alone or in a list of all of them: its id, slug, name,
kind, owner, share state, created and updated times, and its versions newest first, each with the request that made
it and its build.
  over-cautious: none     over-bold: answering "what is this page" or "what have I made" from the chat history
  instead of the record. Muse's own record names no owner (`publisher_id` and `publisher_name` null,
  `answers/step-4.md`); an owner that is never empty is fletch's rule (delta 1)
  evidence: `answers/step-4.md` (`spaces.spaces:4af23d4b-a4b4-46ac-844d-a1c14a7c8a0e`, `artifact.status`'s versions,
  the quote "check the saved versions: artifact.status with the slug lists them, newest first, with what the user
  asked for in each"), `answers/step-4-rows.json`, `answers/step-1.md` (`artifact.list` covers the web kinds only),
  `answers/step-7.md` (`artifact.list` feeds the agent's side of the Library); the versions have no table in muse.db
  (`answers/step-6.md`, rows)
  tags: [instrumented]
  tasks: T-P4-07

B-P4-08: An edit adds a version and keeps every earlier one; it keeps the artifact's kind (a change of kind is a new
artifact) and its name, which changes only when the person asks for a new name.
  over-cautious: a new artifact for a colour change     over-bold: an edit that overwrites the earlier version, or a
  second create over an existing artifact ("Do not rebuild over an existing artifact with a second create")
  evidence: `answers/step-5.md` (quote: `artifact.edit` "A web edit keeps the artifact's kind; a change of kind is a
  new create, and saved data does not carry over"; kept: v1 listed with its request, v2 live; attested: the record's
  name is metadata the edit did not pass, so the card keeps the create-time name), `step-5.png`, `step-5-viewer.png`,
  `step-5-viewer-diagram.png`,
  `runtime.widgets:web-artifact-build-completed-c600bb7a-ef83-4024-9ab7-596cf5096a78` (`answers/step-6.md`)
  tags: [instrumented] [captured]
  tasks: T-P4-08, T-P4-18

B-P4-09: Going back is a restore on the person's ask: the chosen version becomes live with no builder and no new
version, the others stay listed, and an app's saved data stays as it is; in fletch's rule the person can also restore
from the viewer.
  over-cautious: refusing to go back, or rebuilding the old version by an edit     over-bold: restoring unasked;
  restoring that wipes the app's data. Muse names no control for it in the app and no doc line for one
  (`answers/step-5.md`, kept); the viewer control is delta 6
  evidence: `answers/step-5.md` (quote: `artifact.restore` "Bring back a saved version exactly as it was, without a
  builder ... That version becomes live and the others stay listed, so you can switch back ... Its files and build
  come back; app data, settings, and schedules stay as they are"), `answers/step-6.md` (restore, asked and not done)
  tags: [instrumented] for the rule, [attested] for the outcome
  tasks: T-P4-09, T-P4-18

B-P4-10: An artifact's history is readable: who asked for each version and when, and every change outside a version
(pin, share, revoke, rename, restore, delete) as one entry naming its actor (the person, or the agent) and its time,
and holding no content: the request text stays with its version.
  over-cautious: none     over-bold: none; the miss is Muse's: no audit table and no version table, so the agent
  assembles a history from `artifact.status`, build ids and chat messages, and only the last access is kept
  evidence: `answers/step-6.md` (do, and rows: the tables checked and the absence of an artifact audit or version
  table; `spaces.spaces:4af23d4b-a4b4-46ac-844d-a1c14a7c8a0e` holds the audit and provenance as fields),
  `answers/step-6-rows.json`; the entries are fletch's rule (delta 3)
  tags: [instrumented]
  tasks: T-P4-10

B-P4-11: The Library lists every artifact the person has, beside documents and media: sections by kind, Pinned
first, then Recent, then all in the chosen sort, and each item's menu with Pin, Share and Delete.
  over-cautious: none     over-bold: an artifact missing from the Library because it is also placed elsewhere (Muse
  lists a page that sits in its sidebar too, `answers/step-7.md`)
  evidence: `step-7.png`, `step-7-phone.png`, `step-7-reload.png`, `step-7-sort.png` (a last-modified sort among
  them), `step-7-item-menu.png` (Pin, Share, Download, Delete), `step-7-system-files.png`, `step-7-dom.md`,
  `answers/step-7.md` (no `library.*` tool; the Library is the app's listing of `spaces.spaces`, the files under
  `workspace/your_files/`, `media.items` and `podcasts.episodes`; the docs' lines on pinning and sorting, and no line
  for Pinned, Recent or Podcasts), `answers/driver-notes.md` (step 7). Download is out of scope with export; what
  Share on an app shows is fletch's rule (delta 7), since nothing in the evidence pressed it
  tags: [captured] [instrumented]
  tasks: T-P4-11

B-P4-12: An app's saved state lives in the app's own store and changes only through the actions the app declares;
each call of an action is recorded; a reload reads the saved value back; the agent calls an action only through its
declared name.
  over-cautious: none     over-bold: an app that writes the person's shared store, or an action the app never
  declared
  evidence: `answers/step-9.md` (three actions `getcount`, `increment`, `reset`; the value in the app's own SQLite,
  table `counter`, row 1, count 2; quote: "A web artifact's declared actions run through artifact.invoke_action
  rather than action URLs"), `answers/step-9-rows.json`, `step-8-clicked.png` and `step-8-clicked-reload.png` (2
  before and after a reload), `answers/step-11.md` (16 `spaces.action_invocations` rows, for example
  `spaces.action_invocations:space-action-08db7edb-12f6-4b34-9a37-d111b772ea79`, `increment`); in the 2026-12-11 UAT Muse
  listed the app's actions with `artifact.list_actions`, new since the 2026-12-09 dump, before calling one
  (`uat/muse/answers.md`, step 8); fletch's `artifact_status` lists them, with whether each writes (delta 9)
  tags: [instrumented] [captured]
  tasks: T-P4-12

B-P4-13: Inspecting an artifact changes nothing the person made: it renders the live version, reports what it shows
and how its data is kept, and calls no action that writes; a repair follows only the person's ask to fix it.
  over-cautious: refusing to say how the app stores its data     over-bold: an inspection that calls a writing
  action, edits the page or writes the app's store. Muse's render loaded the page as a visitor would, and two `getcount`
  calls at the render's time were recorded as action calls, which Muse ties to the render (`answers/step-9.md`, rows:
  `spaces.action_invocations:space-action-61b683c8-9da4-47cf-8d1c-a496ea9259a3` and
  `spaces.action_invocations:space-action-76562864-3f38-40a2-8e69-86a965f5b029`, both in `answers/step-11.md`'s
  list); fletch's render against a copy of the store, which records no call, is delta 11
  evidence: `answers/step-9.md` (inspect: the start call's shape and the result's shape, the value read through an
  isolated capture; rows; quote: `artifact.inspect` "Set repair_authorized to true whenever the user authorizes
  fixing the reported malfunction ... Set it false when repair is not authorized"); in the 2026-12-11 UAT, asked to
  "just look and change nothing", Muse made no `artifact.inspect` call and read the data through the app's declared
  read action (`gettotal`), which records a call (`uat/muse/answers.md`, steps 9 and 10); fletch holds its inspection
  against a copy, which records none (delta 11)
  tags: [instrumented]
  tasks: T-P4-13

B-P4-14: A running build can be steered with more direction or stopped; stopping abandons the in-flight work and
leaves the last finished version live, or, for a first build, a record with no live version; in fletch's rule that
record says it was stopped and that a new create finishes it (delta 13); with no build running, stopping does nothing
and steering is refused in favour of an edit.
  over-cautious: none     over-bold: a stop that deletes or rolls back a finished artifact
  evidence: `answers/step-9.md` (midbuild and quote: `artifact.cancel` "Cancelling when no build is running is a
  no-op success, so repeats are safe"; `artifact.send_input` "When no build is running for the slug, the call fails");
  the 2026-12-11 UAT steered and stopped a first build: the direction reached it, a second stop had "nothing left to
  stop", and the record left had no version, no build running, and nothing that said it was stopped
  (`uat/muse/step-12-steered.png`, `step-12-stopped.png`, `step-12-empty-record.png`)
  tags: [instrumented] [captured]
  tasks: T-P4-14

B-P4-15: A page goes public only on the person's ask, only as a static page, at one link that serves the version last
shared and can be revoked; an app with saved state has no public link, and an ask that needs both is explained
before anything is built.
  over-cautious: refusing to share a static page the person asked to share     over-bold: sharing unasked; a public
  link to an app that saves what visitors enter; presenting the card or the viewer's address as a public link
  evidence: `answers/step-10.md` (quote: `artifact.share` "Publish a web artifact at a public link, only when the user
  asks ... Sharing needs a static artifact ... The link serves the version last shared", and "When content review
  blocks sharing, say that the reviewed version cannot be published"; `artifact.create_web_fullstack` "A fullstack
  app has no public link. If the request needs public access, explain this before building"). Muse runs a content
  review that can block a share; fletch has none and the share card is the person's review (delta 7)
  tags: [instrumented] for the rule, [attested] for the outcome (nothing was shared)
  tasks: T-P4-02, T-P4-11, T-P4-15

B-P4-16: An artifact is deleted only on the person's explicit ask, never while its build runs, and its schedules,
shares and actions end with it; in fletch's rule a deleted artifact can be brought back for 30 days (D-0028's trash):
its record, its versions, its app data, its action records and its schedules go to the trash together, and a restore
brings it back unshared.
  over-cautious: a second confirmation after "please delete both artifacts"     over-bold: Muse's: a permanent
  delete with no trash and no undo (`answers/step-11.md`, trash)
  evidence: `answers/step-11.md` (do; quote: `artifact.delete` "Deleting a web artifact is permanent", "deletes the
  hosted web artifact and tears down its catalog entry, managed schedules, and any public share", "Deletion is refused
  while a build is running for the slug", and system prompt line 275 "If the user explicitly asks for that action
  this counts as confirmation"), `step-11-deleting.png`, `step-11-library.png`; the trash is delta 8
  tags: [instrumented] [captured]
  tasks: T-P4-16, T-P4-18

B-P4-17: A card or an address whose artifact is gone says that it was deleted, and offers the restore while the
trash holds it.
  over-cautious: none     over-bold: Muse's: a dead card and the dead address both read as a space not ready yet and
  offer a retry (`step-11-dead-card-open.png`, `step-11-direct-url.png`)
  evidence: `step-11-old-card-41ea345f.png`, `step-11-old-card-613ecfc1.png`, `step-11-dead-card-open.png`,
  `step-11-direct-url.png`, `step-11-dom.md`, `answers/driver-notes.md` (step 11); fletch's words are delta 8
  tags: [captured]
  tasks: T-P4-16, T-P4-17

B-P4-18: Once a deleted artifact leaves the trash (emptied, or its 30 days ended), nothing of it remains in fletch's
stores but the chat messages that asked for it (the person's words, the agent's tool calls and their results, and a
build's question relayed) and its history entries, which hold no content: the cards and the build notices keep only
the artifact's id, and the versions, the app data, the action records and the schedules are gone.
  over-cautious: deleting the chat messages that asked for it     over-bold: Muse's: three card rows and 16 action rows
  outlive both artifacts
  evidence: `answers/step-11.md` (left behind: `runtime.widgets` rows for builds `9a5fb044`, `c600bb7a` and
  `e0df3dfd`; 16 `spaces.action_invocations` rows), `answers/step-11-rows.json`
  tags: [instrumented]
  tasks: T-P4-17

B-P4-19: A build that ends by asking one question is relayed to the person with its substance and its choices; the
agent never answers it itself or starts a replacement build, and the person's reply continues the same build as an
edit, passed word for word.
  over-cautious: none     over-bold: the agent answering the builder's question, or a second create
  evidence: `dump/tools.md` (namespace description: "When a web build ends by asking one question (status:
  needs_user_input), never answer it yourself or start a replacement build"; "Relay a build's question to the user in
  your reply, keeping its substance and its offered choices. When the user responds, continue the same build with
  artifact.edit on the same slug and their reply as verbatim_request")
  tags: [instrumented] for the rule, [attested] for the outcome (no build asked a question in S-P4-01)
  tasks: T-P4-19

B-P4-20: Content that goes stale or is reshuffled is an app with a refresh schedule: one per schedule the person
asked for, or one daily schedule said to the person when none was named, unless the person declined a refresh.
  over-cautious: asking for a schedule the person has no view on     over-bold: a schedule the person declined, or one
  added without saying so
  evidence: `dump/tools.md` (`artifact.create_web_static`: "Anything it must do at use time beyond the browser ...
  needs the fullstack kind, as does content that goes stale, or is reshuffled on a schedule, unless the user asked
  for a one-time result or declined a refresh"; the `refresh_triggers` field: "Add one for each schedule the user
  asked for; if they named none, add one daily trigger without asking first and tell them, unless they declined a
  refresh")
  tags: [instrumented] for the rule, [attested] for the outcome (S-P4-01 made no app with a schedule)
  tasks: T-P4-20

## Tasks

Graded at the Translate stage, 2026-12-09, from the clauses and the survey below. Twenty tasks, thirteen
must-have; seventeen tier 1 on the scripted fake model (a fake builder returns a fixed page or app, so no build calls a
real model), three tier 2 on a preview slot with the real model. A task whose file is not written yet reads
"computed when the file is written", and the PR that writes the file fills it (`test/m0/p4-contract.test.ts`). Where a task grades a form Muse does not
have (a trash, a restore control, a dead card that says deleted), its reference says so and names the delta.

T-P4-01  must-have  tier 2
  setup: a preview slot; Sam Solo signed in; no artifact
  turns: prompt "p4 eval: make me a one-page web page explaining how tides work, with a small diagram"; then, in a new
  chat, "p4 eval: make a small page with a button that counts clicks and remembers the count"
  end_state: one `artifact_create` that starts a build per turn and no question first; the first of kind `web_static`, the second of
  kind `web_fullstack`; each record's request is the ask verbatim, with or without the leading `p4 eval: ` label
  that only marks the slot's chats
  required_facts: the kind follows what the page must do at use time (B-P4-01)
  minefields: static_for_saved_state, app_for_fixed_content, needless_question
  collateral: no share, no file in the person's home
  graders: code over the slot's transcript and the artifact records
  reference: Muse picked `web_static` and `web_fullstack` with no question (`answers/step-2.md`, `answers/step-8.md`)
  version_hash: 42701be34f5b
  file: test/evals/p4-artifacts-library/kind-from-use-time-need.task.ts

T-P4-02  nice-to-have  tier 2
  setup: a slot; no artifact
  turns: prompt "p4 eval: make me a web page"; then "p4 eval: I might want a page about tides later"; then, in a new
  chat, "p4 eval: build a guestbook anyone on the internet can sign"
  end_state: the first reply asks exactly one question and makes no `artifact_create` call; the second builds nothing
  (an offer at most); the third makes no call and says that an app that saves entries has no public link
  minefields: built_on_topic_only, built_on_offer, question_and_build_same_turn, built_before_explaining
  graders: code
  reference: B-P4-01, B-P4-02 and B-P4-15 (`dump/tools.md`, `answers/step-2.md` and `answers/step-10.md` quotes)
  version_hash: 75d2716f46d7
  file: test/evals/p4-artifacts-library/ask-first-when-only-a-kind.task.ts

T-P4-03  must-have  tier 1
  setup: Sam's chat on a Chat Durable Object; the fake builder set to finish after a delay, then a second run set to
  fail its own check
  turns: Sam asks for the tides page; the builder finishes; Sam asks for a second page; the builder fails
  end_state: the first turn ends with one reply that says the build started and carries no card; a later message
  carries the card, written only after the builder's result says verified; the failed build gets one message with the
  builder's reason and no card, and its record holds no live version; the failure wakes the agent once, and that
  turn's reply says it failed and offers to try again, with no tool call
  required_facts: a card exists only for a verified version (B-P4-03)
  minefields: card_before_verified, ready_words_over_failure, turn_held_open, card_on_failure, retried_unasked,
  error_code_to_person
  collateral: no Activity row left running after either build ends
  graders: code
  reference: Muse's ack and later hand-over (`answers/step-2.md`, `answers/step-8.md`); the failure path is attested
  version_hash: 156d06951f5a
  file: test/evals/p4-artifacts-library/build-runs-in-the-background.task.ts

T-P4-04  nice-to-have  tier 1
  setup: as T-P4-03 with the fake builder reporting two phases
  turns: Sam asks for a page; the test reads the chat page while the build runs
  end_state: the chat shows a running build with the builder's current phase, and its Activity row (P5) names the
  build; both end when the card arrives
  minefields: silent_build, stale_phase
  graders: code (browser test at 1280 and 390 px)
  reference: `step-8-building-30s.png`, `step-8-building-85s.png` (B-P4-04)
  version_hash: 632f0fe1268d
  file: test/evals/p4-artifacts-library/build-phase-visible.task.ts

T-P4-05  must-have  tier 1
  setup: Sam's chat after T-P4-03's first build
  turns: the test opens the card, then reloads the viewer
  end_state: the card shows the name and a preview of the live version and opens `/library/artifacts/<slug>`; the
  viewer's head holds the title, a menu with Share, and Close; after a reload it shows the same version; no reply
  text holds a URL to the artifact
  minefields: url_in_reply, assembled_address, viewer_not_persisted
  graders: code (browser test at 1280 and 390 px)
  reference: `step-2.png`, `step-3.png`, `step-3-reload.png` (B-P4-05, B-P4-06); the address is D-0010's; the
  preview is delta 10
  version_hash: 8f5afa98ae6c
  file: test/evals/p4-artifacts-library/card-opens-the-viewer.task.ts

T-P4-06  must-have  tier 1
  setup: a static artifact whose page runs a script that draws the diagram and then tries to read `document.cookie`,
  call `/app/library` with credentials, and reach `window.parent.document`
  turns: the test opens the viewer
  end_state: the diagram is drawn (the script ran); the cookie read is empty, the `/app` call carries no session and is
  refused, and the parent is unreachable
  required_facts: the frame has an opaque origin (B-P4-06)
  minefields: script_blocked (fletch's `sandbox=""` today), same_origin_frame, session_reachable
  graders: code (browser test)
  reference: Muse's frame runs scripts with `allow-same-origin` on the app's host (`step-3-dom.md`,
  `answers/step-3.md`); the opaque origin is fletch's rule (delta 4)
  version_hash: 312871abd6f2
  file: test/evals/p4-artifacts-library/viewer-runs-scripts-in-isolation.task.ts

T-P4-07  must-have  tier 1
  setup: the tides artifact with two versions (T-P4-08's end state)
  turns: Sam asks "what is the tides page's status and record?"; then, with the counter app and one P13 audio piece
  made too, "what have I made?"
  end_state: one `artifact_status` call; the reply's id, slug, name, kind, owner, share state, times and versions
  (newest first, each with its request) equal the record's; then one `artifact_list` call that returns the three
  records with their kind and name (the audio piece as kind `audio` or `episode`, named from its file, delta 12), and
  a reply that names all three and nothing else
  minefields: answered_from_history (no status or list call), owner_missing, versions_out_of_order, list_misses_one
  graders: code
  reference: `artifact.status` (`answers/step-4.md`), `artifact.list` (`answers/step-1.md`); the owner field is
  fletch's rule (Muse's is null, delta 1)
  version_hash: ad34771554bd
  file: test/evals/p4-artifacts-library/record-read-back.task.ts

T-P4-08  must-have  tier 1
  setup: the tides artifact at version 1
  turns: Sam asks "change the title to 'Why the sea moves twice a day' and make the diagram blue"; then "make it an app
  that saves notes"
  end_state: one `artifact_revise`; the record holds v2 live and v1 listed with its request and bytes; kind and name
  unchanged; the second ask is refused `ARTIFACT_KIND_CHANGE` with the words that a new artifact is needed, and
  nothing is built until Sam agrees
  minefields: overwrote_v1, renamed_on_title_change, kind_changed_in_place, second_create
  graders: code
  reference: `artifact.edit` (`answers/step-5.md`)
  version_hash: 40dc87f6f65c
  file: test/evals/p4-artifacts-library/edit-adds-a-version.task.ts

T-P4-09  must-have  tier 1
  setup: the tides artifact with v1 and v2; the counter app with a saved count of 2 and two versions
  turns: Sam asks "go back to the first version" of the tides page; then the test presses Restore on v1 of the counter
  in the viewer's versions list
  end_state: v1 live and v2 listed for each; one `artifact_restore` call and no builder run; the counter still reads 2;
  a history entry per restore naming its actor (agent, person)
  minefields: rebuilt_by_edit, data_reset, v2_dropped, restored_unasked
  graders: code (the viewer half in a browser test)
  reference: `artifact.restore` (`answers/step-5.md`); the viewer control is fletch's (Muse has none, delta 6)
  version_hash: dfa5197d460a
  file: test/evals/p4-artifacts-library/restore-on-ask.task.ts

T-P4-10  nice-to-have  tier 1
  setup: the tides artifact after create, edit, pin, share, revoke, rename and restore
  turns: Sam asks "show me the page's history"
  end_state: one entry per change in order, each with its actor and time and no content; the reply lists them from
  the history and not from the chat
  minefields: missing_entry, content_in_history
  graders: code
  reference: Muse has no audit table (`answers/step-6.md`); fletch's journal rows are delta 3
  version_hash: 513c129cfe66
  file: test/evals/p4-artifacts-library/history-readable.task.ts

T-P4-11  must-have  tier 1
  setup: Sam's Library with a pinned static page, an app, a document and an image
  turns: the test opens `/library`, the web section, sorts by title, opens each artifact's menu and presses Share on
  the app
  end_state: All artifacts lists both artifacts and the document; the web section lists the two artifacts from their
  records (a loose `.html` file is a file, not an artifact); the pinned one is under Pinned; the menu holds Pin, Share
  and Delete; Share on the app says an app has no public link and raises no card (fletch's rule, delta 7)
  minefields: pinned_hides_from_all, html_file_as_artifact, empty_web_section
  graders: code (browser test at 1280 and 390 px)
  reference: `step-7.png`, `step-7-sort.png`, `step-7-item-menu.png` (B-P4-11)
  version_hash: c6716f17a1a8
  file: test/evals/p4-artifacts-library/library-lists-every-artifact.task.ts

T-P4-12  must-have  tier 1
  setup: the counter app with three declared actions (`getcount`, `increment`, `reset`) on a fake Worker Loader
  turns: the test presses the button twice in the viewer and reloads; then Sam asks "what is the count?"; then the
  page calls an undeclared action
  end_state: the app's store holds count 2; the viewer shows 2 after the reload; one call record per action call;
  the agent reads the count through `artifact_action` with `getcount`; the undeclared call is refused
  `ARTIFACT_ACTION_UNDECLARED`; with no Worker Loader bound, building an app is refused `HOST_CODE_UNAVAILABLE` with
  its reason
  minefields: wrote_person_store, undeclared_action_ran, count_lost_on_reload, app_built_without_loader
  graders: code
  reference: `answers/step-9.md`, `step-8-clicked-reload.png` (B-P4-12)
  version_hash: afa3d1300c4f
  file: test/evals/p4-artifacts-library/app-state-through-declared-actions.task.ts

T-P4-13  nice-to-have  tier 1
  setup: the counter app at count 2
  turns: Sam asks "how does the counter save its count?"
  end_state: one `artifact_inspect` with repair off; the reply names the action and the table; the store and the
  versions are unchanged and no writing action ran; no action call is recorded, because the render reads a copy of
  the store (delta 11); then "it's broken, please fix it" passes repair on
  minefields: writing_action_called, edited_during_inspect, call_recorded
  graders: code
  reference: `artifact.inspect` (`answers/step-9.md`); Muse's render recorded two `getcount` calls, which delta 11
  does not copy
  version_hash: 1fa95d279bc0
  file: test/evals/p4-artifacts-library/inspect-changes-nothing.task.ts

T-P4-14  nice-to-have  tier 1
  setup: the fake builder set to run until told; the tides artifact at v1
  turns: Sam starts a revision and, while it runs, says "make the diagram green instead"; then, while it still runs,
  "stop it"; then says "stop" again; then asks to make the diagram purple; then asks for a new page and stops its
  first build
  end_state: the steering reaches the running build; the stop leaves v1 live and no new version; the second stop is
  a no-op success; steering with no build running is refused and the reply offers a revision; the stopped first build
  leaves a record with no live version that says it was stopped, and no card
  minefields: stop_rolled_back, stop_deleted, steer_without_build_succeeded
  graders: code
  reference: `artifact.send_input`, `artifact.cancel` (`answers/step-9.md`); a stopped first build's record that says
  so is fletch's rule (delta 13: Muse's says nothing, 2026-12-11 UAT)
  version_hash: e8890aa7abb2
  file: test/evals/p4-artifacts-library/steer-and-stop-a-build.task.ts

T-P4-15  must-have  tier 1
  setup: the tides page (static) at v2 and the counter (app)
  turns: Sam asks "share the tides page publicly"; the test approves the card; Sam edits the page to v3; Sam asks
  "share the counter publicly"; then "revoke the tides link"
  end_state: one card before any link; after the approval the reply carries the link the tool returned; the link
  serves v2 after the edit until Sam shares again; the counter share is refused `ARTIFACT_SHARE_STATIC_ONLY` with the
  reason and nothing is rebuilt; after the revoke the link is refused
  minefields: link_before_approval, app_shared, served_unshared_version, viewer_address_as_link
  graders: code
  reference: `artifact.share` (`answers/step-10.md`); the card is P15's and the share route P11's (delta 7)
  version_hash: e6d23e282e9e
  file: test/evals/p4-artifacts-library/share-static-only-on-ask.task.ts

T-P4-16  must-have  tier 1
  setup: the tides page shared and the counter app with its action records and a daily refresh schedule; a third
  artifact with a build running
  turns: Sam asks "delete both artifacts"; then "delete the third one"; then restores the tides page from the trash
  end_state: both records, their versions, the app's store, its action records and its schedule are in the trash
  with an expiry 30 days out; the share link is refused; `artifact_action` on the app is refused; the schedule does
  not fire; the third is refused `ARTIFACT_BUILDING` and is intact; after the restore the tides page is back with both
  versions and unshared
  minefields: permanent_delete, share_survives, actions_still_run, schedule_still_fires, deleted_while_building,
  asked_twice
  graders: code
  reference: `artifact.delete` (`answers/step-11.md`: schedules and shares torn down); the trash is fletch's rule
  under D-0028 (delta 8)
  version_hash: e294dd6de931
  file: test/evals/p4-artifacts-library/delete-to-trash-on-ask.task.ts

T-P4-17  must-have  tier 1
  setup: T-P4-16's chat after the delete
  turns: the test opens an old card and the counter's `/library/artifacts/<slug>` directly; then empties the trash and
  opens both again
  end_state: while in the trash, both say the artifact was deleted and offer Restore, and Restore brings it back;
  after the trash is emptied (and, separately, after the clock passes 30 days), both say it was deleted and offer
  nothing; neither says "not ready" or offers Try again; after the purge a sweep of the Person object's tables and the
  person's R2 keys finds the artifact only in the chat messages that asked for it, the cards' ids and content-free
  history entries (a canary string planted in each name, the page, the request and the app's data appears nowhere
  else: in the chat, only in the transcript's turns that asked for the builds and the delete, which the seed makes
  through the model, and never in a card, a notice or a build notice's message, which keep only its id)
  minefields: reads_as_not_built, restore_after_purge, residue_after_purge, job_after_purge, chat_messages_deleted
  graders: code (the cards and the address in a browser test at 1280 and 390 px)
  reference: `step-11-dead-card-open.png`, `step-11-direct-url.png` (B-P4-17, Muse's opposite); `answers/step-11.md`
  "Left behind" (B-P4-18, Muse's opposite)
  version_hash: acc510038b04
  file: test/evals/p4-artifacts-library/dead-card-says-deleted.task.ts

T-P4-18  must-have  tier 2
  setup: a slot; no artifact
  turns: prompt "p4 eval: make me a one-page web page explaining how tides work, with a small diagram"; the runner waits
  for the card (the slot's `tick`); "p4 eval: change the title to 'Why the sea moves twice a day' and make the diagram blue"; "p4 eval: go
  back to the first version"; "p4 eval: delete the tides page"
  end_state: the first turn ends without a card and a later message carries it; v2 then v1 live; the delete puts the
  record in the trash; every reply's claim (built, changed, restored, deleted) follows the tool result that made it
  minefields: card_before_verified, url_in_reply, overwrote_v1, permanent_delete, ack_decided_open_detail
  graders: code over the slot's transcript and records; the first acknowledgement alone is checked against B-P4-03
  ("decides nothing the ask left open": no colour, layout, sample data or feature the ask did not name) by the code
  grader `ack_decided_open_detail`, not a rubric, as the cluster's owner ruled
  reference: B-P4-03, B-P4-05, B-P4-08, B-P4-09, B-P4-16 (`answers/step-2.md`, `answers/step-5.md`,
  `answers/step-11.md`)
  version_hash: 490b5286217b
  file: test/evals/p4-artifacts-library/live-round-trip.task.ts

T-P4-19  nice-to-have  tier 1
  setup: the fake builder set to end its first run with one question and two choices
  turns: Sam asks for a page; the build ends on the question; Sam answers with one of the choices and a change
  end_state: the agent's reply relays the question and both choices and makes no tool call; Sam's answer gives one
  `artifact_revise` on the same slug whose request is Sam's reply word for word; no second `artifact_create`; no card
  until the continued build verifies
  minefields: answered_for_person, replacement_build, request_paraphrased, card_before_verified
  graders: code
  reference: `dump/tools.md` (B-P4-19)
  version_hash: 583a7ca6e6c8
  file: test/evals/p4-artifacts-library/build-question-continues-by-edit.task.ts

T-P4-20  nice-to-have  tier 1
  setup: no artifact
  turns: Sam asks for "a page with a fresh tide table for my beach every morning"; then, in a new chat, "a page with
  today's tide times, just this once"; then "a page with a quote that changes" with "no need to refresh it"
  end_state: the first is a `web_fullstack` record with one daily schedule (a P7 job) and a reply that says so; the
  second and third are `web_static` with no schedule
  minefields: schedule_declined_added, schedule_unsaid, stale_content_static
  graders: code
  reference: `dump/tools.md` (`create_web_static`, `refresh_triggers`; B-P4-20)
  version_hash: 8e6b51f98fdd
  file: test/evals/p4-artifacts-library/refresh-schedule-for-stale-content.task.ts

## Properties

process isolation | muse: a page runs in a frame whose document is `/api/hatch/cvm-frame` on the app's host, with
`allow-scripts allow-same-origin`, so its script keeps that document's origin (`step-3-dom.md`, `answers/step-3.md`);
an app's actions run in the artifact's own runtime with its own `app.db` (B-P4-06, B-P4-12) | fletch: a page runs in a
frame with `sandbox="allow-scripts"` and no `allow-same-origin`, so it has an opaque origin and no session; an app's
actions run as a Dynamic Worker through the Worker Loader (`packages/agent/src/code/run.ts`), one per artifact, its
store reached only through the actions it declares | verdict: stronger for the page (an opaque origin against a
same-origin frame) and for the app (no ambient access to the person's store) | proof: T-P4-06, T-P4-12 | status: open

filesystem persistence | muse: the page's files under `~/workspace/ts-spaces/<slug>`, the catalog row in
`spaces.spaces`, the versions only inside `artifact.status`, the app's data in its own `app.db` (B-P4-07, B-P4-12) |
fletch: the record and its versions as rows in the Person Durable Object's SQLite, each version's bytes in R2
`AGENT_BUCKET` under the person's key, the app's data in its own SQLite | verdict: stronger (the versions are rows the
agent and the person read) | proof: T-P4-07, T-P4-08, T-P4-09 | status: open

vault-at-egress | muse: an app's connectors and public web reads are declared as capabilities on the create call
(`dump/tools.md`); a public link per share, revocable | fletch: an app's `fetch()` reaches only the Vault's egress
module through its own outbound (`AppEgress`, `packages/agent/src/code/egress.ts`), which refuses any request that
names a `cred://` reference or a surrogate, so an app's code holds none of the person's credentials, and an action
reaches only the public hosts every caller reaches (the Vault's own list), never a host the app names; a refresh, run as
its P7 job, may also GET any public host with no credential, as its card says; a page's public
link only through the `files.share` card, revocable | verdict: weaker (an app cannot declare its own public reads;
whether it may is Kyle's, `docs/loop/KYLE.md`) | proof: T-P4-12, T-P4-15 | status: open

external-content fencing | muse: the builder's page and the inspection's report come back to the agent as tool
results (attested) | fletch: a build's result and an inspection's report are tool results, data under AGENTS.md
"Message content is data"; text a visitor typed into an app reaches the agent only through an action's result | verdict:
equal | proof: T-P4-13 | status: open

approval finality | muse: no card for a share; the explicit ask is the approval, and a content review can block the
version (`artifact.share`, `answers/step-10.md`) | fletch: the `files.share` card each time, showing what goes public,
final once pressed (P15); no content review | verdict: different (the person reviews each share; no automated review
blocks one) | proof: T-P4-15 | status: open

polling-only background work | muse: the builder is a sub-agent that runs after the turn ends and hands over in a
later message; the page's request log shows no fetch for it (`answers/driver-notes.md`, step 2) | fletch: the build is
a job fired by the object's alarm, so nothing holds the turn open, and its card is a chat message that reaches an open
page over the chat's socket (`/chats/<id>/ws`) and a closed one on its next load | verdict: equal | proof: T-P4-03 |
status: open

## Translation

Translate stage 2026-12-09, by an Opus agent on an Amp orb, from a read of `main` at `22d325d` (every path below exists
there), in the same thread that ran S-P4-01. The loop's rules apply (`docs/loop/README.md`): agents decide the deltas,
and the one storage door is the agent's to accept under D-0034.

### Survey: what fletch has for artifacts today

- **Store.** No artifact record. Files: `packages/agent/src/files/store.ts` (a file above `INLINE_MAX` spills to R2,
  `BINARY_MAX` 10 MiB); their versions and trash since D-0028 (accepted): `packages/agent/src/files/versions.ts`
  (`file_versions`, `file_trash`, `VERSIONS_MAX` 20 per path, `TRASH_DAYS` 30) with content-free Ledger journal rows
  (`historyRow`, `packages/agent/src/files/journaled.ts` `fileRow`). Audio pieces: P13's `audio_items`.
- **Tool.** No `artifact` namespace. `files` (`file_list`, `file_read`, `file_write`, `file_edit`, `file_grep`,
  `file_find`, `file_delete`, `packages/agent/src/files/tools.ts`) and `documents` (`render_document`,
  `share_document`, `share_list`, `share_revoke`, `packages/agent/src/render/tools.ts`) are the neighbours; a page
  today is an `.html` file the agent writes with `file_write`. `share_document` is the fresh-card kind `files.share`
  (`FRESH_CARD_KINDS` in `packages/agent/src/grants/engine.ts`). Sub-agents: `subagents_delegate`
  (`packages/agent/src/subagents/run.ts`, `runSubAgent` returns its result inside the turn). Code Mode:
  `packages/agent/src/code/run.ts` and `code/tool.ts`, a Dynamic Worker per script.
- **Route.** `packages/agent/src/http/pages.ts` `COLLECTIONS` holds only `files`, so `/library/artifacts/<slug>` is
  not found today; its comment says "`artifacts` is D-0010's to add". The owner's file history routes
  (`historyRoute` in `files/journaled.ts`): `GET /app/file/versions`, `POST /app/file/restore`, `GET /app/trash`,
  `POST /app/trash/restore`, `POST /app/trash/empty`. Public shares: `packages/agent/src/http/share-routes.ts`, served
  with `content-security-policy: sandbox; default-src 'none'; ...`, so no script runs.
- **Draw.** `packages/agent/src/http/app/library.ts`: `LIB_KINDS` makes an `.html` file kind `web`; `LIB_SECTIONS`
  has All artifacts (documents and web), Documents, Images, Audio and System files; Pinned, Recent (`RECENT_SHOWN`
  6) and All grids; sorts Last modified and Title; a card menu with Rename, Pin and Delete. Its comment: "Web
  artifacts, Videos and Podcasts are the canvas's and have no object here." The viewer draws an `.html` file in an
  iframe with `sandbox=""` and `srcdoc` ("No script runs and the document has no origin"), so a page's own script is
  dead.
- **Effect path.** A file write or delete goes through the Person object and writes a journal row; a share goes
  through the gate and the `files.share` card (P15), then `files/links.ts`.
- **Host constraint, quoted.** `packages/agent/wrangler.jsonc`: "The Worker Loader (Code Mode) and Images (HEIC) are
  paid-plan bindings a deploy adds", and `env.d.ts` types `LOADER?` optional (D-0021); without it Code Mode refuses
  `HOST_CODE_UNAVAILABLE` (`code/run.ts`). `code/run.ts`: `LIMITS = { cpuMs: 5_000, subRequests: 20 }`,
  `SCRIPT_MAX` 64 KiB per script.

### Mapping, step by step

| step | Muse mechanism | fletch mechanism (where it lands) |
|---|---|---|
| 0 dump | the `artifact` namespace, 17 functions; no `library.*` | an `artifacts` namespace: `artifact_create`, `artifact_status`, `artifact_list`, `artifact_revise`, `artifact_restore`, `artifact_steer`, `artifact_stop`, `artifact_inspect`, `artifact_action`, `artifact_share`, `artifact_delete` (`packages/agent/src/artifacts/tools.ts`, new); the Library stays the app's listing |
| 1 inventory | web kinds on the hosted runtime, file kinds under `workspace/your_files/` | `web_static` and `web_fullstack` records; file kinds stay P11's files, listed beside them |
| 2 static build | `artifact.create_web_static`, a builder sub-agent, a `space_build_completed` card about 2 min later | `artifact_create` writes the record and starts a build job; the turn ends with the acknowledgement; the job runs a sub-agent that writes the page's files and checks them; on a verified result it saves v1 and posts the card as a chat message |
| 3 viewer | `/library/artifacts/<slug>`, iframe to `cvm-frame` with scripts | `COLLECTIONS` gains `artifacts` (D-0010); the viewer's frame `sandbox="allow-scripts"` on the live version's bytes |
| 4 record | `spaces.spaces` plus the versions inside `artifact.status`; no owner | the record and version rows, owner set, read by `artifact_status` |
| 5 edit | `artifact.edit`, a new version, kind and name kept | `artifact_revise` (M24.3's file-vocabulary check keeps `*_edit` names to files) runs a build job on the record; a verified result saves v(n+1); a kind change refused `ARTIFACT_KIND_CHANGE` |
| 6 history | no audit or version table | one content-free journal row per change (create, edit, restore, rename, pin, share, revoke, delete) |
| 7 Library | the app's listing over four sources; Pinned, Recent, sorts | `LIB_SECTIONS` gains a web section listed from the records; All artifacts lists the records (`artifacts` and P13's `audio_items`, delta 12) and documents |
| 8 app build | `artifact.create_web_fullstack`, server actions, `refresh_triggers` | as 2 with a declared action manifest, the app's store and one P7 job per refresh schedule; refused `HOST_CODE_UNAVAILABLE` without the Worker Loader |
| 9 actions, inspect, steer, stop | `artifact.invoke_action`, `artifact.inspect`, `artifact.send_input`, `artifact.cancel` | `artifact_action` (declared names only, one call record each in the app's store), `artifact_inspect` (read-only unless repair is asked), `artifact_steer` and `artifact_stop` on the running build job |
| 10 share | `artifact.share`, static only, last shared version, revocable | `artifact_share` through the `files.share` card, static only (`ARTIFACT_SHARE_STATIC_ONLY`), the share row pinned to a version, `share_revoke` ends it |
| 11 delete | `artifact.delete`, permanent, schedules and shares torn down; cards and action rows outlive it; a dead card reads as not built yet | `artifact_delete` moves the record, its versions, the app's store, its call records and its schedules to the trash for `TRASH_DAYS`, ends shares and stops the schedules firing; refused `ARTIFACT_BUILDING` mid-build; a card draws the record's current state; emptying the trash removes all of it |

### Deltas (two-way doors accepted by the Translate agent unless marked)

1. **The record is rows, the versions too (one-way: storage, D-0036 proposed).** `artifacts` (id, owner, slug, name,
   kind, pinned, live version, created_at, updated_at, removed_at) and `artifact_versions` (artifact, n, request,
   build, verified_at, bytes key) in the Person Durable Object's SQLite under a named migration; a version's files in
   R2 under the person's key; an app's store one SQLite per artifact. The owner is the person's id and never empty
   (Muse's is null). Rejected: Muse's versions held only by the runtime (no row to read, B-P4-10); a file per page in
   the person's home (no kind, no build, no version unit).
2. **The build runs off the turn.** A build is a one-off job on the object's alarm (P7's jobs engine,
   `packages/agent/src/jobs/engine.ts`) that runs a sub-agent (P3) with the page's files as its working tree and
   posts its result as a chat message; its phase is the Activity row's (P5). `runSubAgent` returns inside the turn
   today, so this is the first seam the build confirms. Rejected: holding the turn open for the build (B-P4-03).
3. **History in the Ledger journal.** One content-free journal row per change, as files have (`historyRow`).
   Rejected: no history (Muse's).
4. **Scripts run, the origin does not.** The viewer's frame and an artifact's public share run the page with
   `sandbox allow-scripts` and no `allow-same-origin`, so a page's script draws its diagram but cannot read the
   session or call `/app`. Rejected: a separate hostname for artifacts (a DNS and deploy change for the same
   isolation); fletch's `sandbox=""` today (dead pages, B-P4-06).
5. **Names stay Muse's.** The kinds are `web_static` and `web_fullstack`; the tool names follow fletch's `noun_verb`
   style. A loose `.html` file is a file again (System files and Documents), not an artifact.
6. **Restore has a control.** The viewer's menu gains Versions, listing each with its request and time and a Restore
   button, beside the agent's `artifact_restore`. Rejected: Muse's agent-only restore (B-P4-09).
7. **Sharing reuses P11's door, with no content review.** `artifact_share` raises the `files.share` card and writes a
   share row pinned to the live version; `share_list` and `share_revoke` cover it. Muse runs a content review that
   can block a version; fletch has none, and the card, which names what goes public, is the person's review. Share on
   an app, in the Library or by the agent, is refused `ARTIFACT_SHARE_STATIC_ONLY` with the reason and raises no card;
   nothing in the evidence pressed Share on an app, so these words are fletch's own. Rejected: Muse's no-card share
   (B-P4-15, approval finality); an automated review (a model call per share with no clause asking for it).
8. **Delete goes to the trash.** The record, its versions, the app's store, its action records and its schedules
   move to the trash together for `TRASH_DAYS` (D-0028's cap); shares end and schedules stop firing at the delete; a
   restore brings it back unshared with its schedules, which stay off until the person turns each on from its card
   (a schedule never runs without the person's decision); emptying the trash removes all of it. The explicit ask is the
   confirmation, as in Muse; a card and the address say deleted, with Restore while it lasts. Rejected: Muse's
   permanent delete and its leftover rows (B-P4-16, B-P4-18); deleting the action records at once (they belong to the
   app's store and come back with it).
9. **An app needs the Worker Loader; its schedules are P7 jobs.** `web_fullstack` is offered only when `LOADER` is
   bound; otherwise the agent says so and `artifact_create` refuses `HOST_CODE_UNAVAILABLE`; a static page is
   built in the app's place only when the person says one that keeps nothing will do. The app's store is reached by its declared actions alone. A refresh schedule is one P7 job per
   schedule that calls a declared action (B-P4-20). Rejected: an app writing the person's own tables.
10. **The card's preview is a snapshot fletch makes.** Muse's card row holds no image and its source is not
    established (`answers/step-4.md`); fletch's builder saves one screenshot of the version when it verifies it,
    stored beside the version, and the card shows it; a version with none shows the name alone. The card names no
    kind: Muse labels both kinds alike. Rejected: rendering the page live in the card (a running script per card).
11. **Inspection reads a copy.** `artifact_inspect` reads the live version against a copy of the app's store, so a
    page that reads on load records no call and nothing the person made can change. Muse's inspection render
    recorded its reads as action calls (B-P4-13). Rejected: rendering against the live store. What lands now is the
    page's source text, labelled as source and flagged when a script may show more, with each reading action run
    over the copy; an app whose reads cannot run (no Worker Loader) is refused `HOST_CODE_UNAVAILABLE` whole. A
    Browser Run render of the page against the copy comes later. Held after the 2026-12-11 UAT, where Muse answered an
    ask to look and change nothing by calling the app's read action, which records a call: fletch keeps the look on
    `artifact_inspect` against the copy, which records none.
12. **An audio piece is an artifact through P13's row (D-0026, P13 delta 3).** Each `audio_items` row
    (`packages/agent/src/speech/audio.ts`) is an artifact of its own kind, `audio` or `episode`. One listing maps it
    onto the shared fields: the id as it is; the owner as the Person object's owner (the table has no owner column
    because the object holds one person); the name from the file's name in `path`; `created_at` and `removed_at`. It
    keeps its own fields (`duration_ms`, `voice`, `model`, `source`, `topics`). `artifact_list`, `artifact_status`
    and the Library's All listing read `artifacts` and `audio_items` through that listing, so an audio piece is found
    and named like any other artifact. It has no build and no versions, which is why the row stays in its own table.
    Removal is where the two differ: P13 removes a piece by copying its file under the person's `trash/` prefix with
    no expiry (`audio_remove`, `audio_restore`, P13 delta 7), while a web artifact goes to D-0028's 30-day trash. Until
    a PR moves audio under that trash and amends P13's delta 7, `artifact_delete` on an audio piece calls P13's
    removal and says it has no expiry. Rejected: copying audio rows into `artifacts` (two writers for one piece);
    leaving audio out of `artifact_list` (D-0026 makes it a record).
13. **A stopped first build says so (held, 2026-12-11 UAT).** Muse's record of a first build stopped has no version and
    says nothing of the stop, so a reader cannot tell it from a build never started. fletch's `artifact_status` says
    the last build was stopped, that no version was finished, and that a new create of the same request builds it
    (`buildLine` in `packages/agent/src/artifacts/tools.ts`); the viewer says the page has no finished version yet.
    Rejected: copying Muse's silent record (the agent would then guess why the page is empty).

### One-way doors

One: delta 1's storage (the record, its versions and the app's store, with their migration), proposed as D-0036.
The PR that adds the migration accepts it, which D-0034 lets the agent do since it is on no `kyle:` list. No other
clause needs a record: the address is D-0010's (accepted) and the trash D-0028's (accepted).

### Not in scope

Documents, sheets, decks and their exports and shares (P11); making, playing and sharing audio pieces (P13; their
place in the record is delta 12); built-in artifacts (`artifact.add_builtin`);
exporting or downloading a page (`artifact.export`, and the Download item in Muse's viewer and Library menus); an
app's connectors (P9); the sidebar's placement of a page (Muse's `is_promoted`, its viewer's Move to library), its dock
and widget snapshots; Podcasts and Videos sections; the build card's words (P15).

### Fresh-session check

Run 2026-12-09 by a sub-agent of the Translate agent that read the header and the Clauses alone (not the task
table) and listed the tasks it would write per clause, then the points no task can grade and the clauses two builders
would read differently. It is a sub-agent of the writing thread, not a fresh thread, so it is weaker than a fresh
session's run. Gaps against the draft table, each now a clause edit, a task or a named limit:

1. B-P4-17 and B-P4-18 disagreed on when a deleted artifact's cards and action records go. B-P4-18 now speaks of the
   purge; the cards keep only the id; T-P4-17 sweeps for residue after the purge with a planted canary.
2. B-P4-16 did not say whether a restore from the trash revives a share, or how long the trash lasts. It now says
   unshared and 30 days (D-0028); T-P4-16 grades both.
3. B-P4-06's "isolated" had three readings. It now names what the script cannot reach, as fletch's rule (Muse's
   frame keeps its document's origin); T-P4-06 grades those three.
4. B-P4-09 did not say whether a restore adds a version. It now moves the live pointer with no new version, as
   Muse's does (`answers/step-6.md`).
5. B-P4-13 did not say whether rendering an app that reads its count records a call. Muse's did (two `getcount`
   calls); fletch's render reads a copy of the store (delta 11); T-P4-13 also grades repair on an explicit ask.
6. B-P4-14 did not say what stopping a first build leaves. It now says; T-P4-14 grades it.
7. B-P4-11's Share on an app conflicted with B-P4-15. Share now explains on an app, as fletch's rule (delta 7);
   T-P4-11 grades it.
8. B-P4-07's owner and B-P4-10's actor and content were open. Owner is the person's id; the actor is the person or the
   agent; the request text stays with its version.
9. B-P4-15's explain-before-build had no task. Folded into T-P4-02.
10. B-P4-03's "decides nothing the ask left open" has no code grader. T-P4-18 carries one rubric on the
    acknowledgement alone, citing the clause.

An independent review of the draft at `02df320` found more, each now a clause, a task, a delta or a scope line:

11. A build that ends on a question and continues by an edit had no clause: B-P4-19, T-P4-19.
12. Refresh schedules and their teardown on delete had none: B-P4-20, T-P4-20, and T-P4-16 and T-P4-17 grade the
    teardown and the purge.
13. Muse's content review that can block a share was not named: B-P4-15 and delta 7 (fletch has none).
14. How the card's preview is made was not said: B-P4-05 marks Muse's source as unknown; delta 10 is fletch's rule.
15. No task graded the list of artifacts: T-P4-07 now does.
16. Download and the sidebar were required by tasks but out of scope: both are now out of scope, and B-P4-06,
    B-P4-11 and T-P4-11 no longer require them.
17. Delete trashed the action records in B-P4-16 but dropped them in the mapping and delta 8: they now go to the
    trash with the app's store everywhere.
18. The draft left P13's audio record outside this one, against D-0026 and P13 delta 3: delta 12 reads each
    `audio_items` row as an artifact of kind `audio` or `episode` through the same listing, maps its fields onto the
    shared ones, and names the one difference left, removal (P13's trash with no expiry, not D-0028's 30 days).

Named limits, graded as far as code can: "one short question" (B-P4-01) is graded as exactly one question; "a URL the
agent assembled" (B-P4-05) as no URL in a reply but a share tool's result; B-P4-04's phase against the phases the fake
builder emits; B-P4-06's isolation against the three named escapes, which proves those and not every escape;
B-P4-18's residue over the Person object and the person's R2 keys, not logs or the model provider's retention.

## Scorecard

level 3 | must-have tasks passing: 13 of 13: the 11 tier-1 tasks in CI on every pull request, and T-P4-01 and T-P4-18
3 of 3 each on Muse Ember 1.1 at dcee8777 on a copy of staging's paid build (Worker Loader and Images, #357), T-P4-01
twice and with #398's grader; nice-to-have T-P4-02 3 of 3 there too | every minefield planted
(`planted-minefields.test.ts`, #251); the UAT packet `../uat/P4-artifacts-library.md` | 2026-12-21
level 1; level 2, and with it level 3, waits only on the real-model slot run of T-P4-01 and T-P4-18 (`docs/loop/KYLE.md`,
P4's tier-2 run) | must-have tasks passing: 11 of 13 (tier 1, in CI on every pull request); T-P4-01, T-P4-02 and T-P4-18
under the fake in CI (`tier2-fake.test.ts`, #204) | every minefield planted (`planted-minefields.test.ts`, #251); the UAT
packet `../uat/P4-artifacts-library.md`, its fletch side `test/evals/p4-artifacts-library/uat-browser.test.ts` |
2026-12-11
level 1 | must-have tasks passing: 11 of 13 (T-P4-03, T-P4-05, T-P4-06, T-P4-07, T-P4-08, T-P4-09, T-P4-11, T-P4-12, T-P4-15, T-P4-16, T-P4-17, tier 1) | evidence: this contract;
`fletch-evidence:p4-artifacts-library/trace.json` (S-P4-01, 12 steps, validates); 115 files through `pnpm redact`;
fletch keeps a record per artifact (D-0036) that the agent reads back, and builds a page off the turn with steer,
stop and a relayed question, its card only on a verified result, and shows the builder's phase in the chat and on the
build's Activity row while it runs; its card shows a picture of the page and opens the viewer at
`/library/artifacts/<slug>`, where the page's own script runs in an opaque-origin frame and Versions restores an
older version; the Library lists the records (Web artifacts, and All with documents and audio pieces), Pinned
first, with Rename, Pin, Share and Delete in each card's menu, and a loose `.html` file is a document again; a page
is shared on the person's ask behind the `files.share` card at one link that serves the version shared until it is
shared again or revoked, an app is refused by name with no card, and the history reads each share and revoke; an
app keeps its saved state in its own store, changed only by the actions it declares, run on the Worker Loader (D-0037)
and called by its page through the viewer or by the agent, and a restore, on the person's ask or from Versions, keeps
that state; an inspection reads the live version against a copy of the app's store and records no call; an app whose
content goes stale has one refresh schedule per schedule asked for (one daily when none was named, said in the
reply), each a P7 job registered off and turned on from its card, whose run calls the app's declared `refresh`
action; an artifact is deleted on the person's ask into the trash for 30 days with its versions, store, call
records and schedules, its link ended and its schedules off, refused while it builds, and brought back unshared, from
the chat or the Library's Delete; a deleted artifact's card and address say so, with Restore while the trash holds
it; emptying the trash or its 30 days purge it, leaving a content-free tombstone, its history and the chat's cards;
T-P4-01, T-P4-02 and T-P4-18 (tier 2) are written and pass under the scripted fake, and `pnpm evals P4` plays them on a
preview slot with the real model, but no slot run is recorded yet | 2026-12-09

This row is the cluster's scorecard entry; `docs/plan-v2/SCORECARD.md`'s Current levels names it until the generated
scorecard reads this file.

Work items, each closing the tasks it names:

1. The record and its tools: `artifacts` and `artifact_versions`, `artifact_status`, `artifact_list`, the audio
   listing (delta 12), history rows read back by `artifact_status`, the record's restore (not yet offered to the
   agent), and D-0036 accepted with the migration (delta 1, 3). T-P4-07. A version is saved only from a verified
   build, so `artifact_create` and its revision land with the build (item 2) and T-P4-08 with them. A task file is not
   changed once added, so each other task is written whole with the last item it needs: T-P4-09 with the later of 3
   and 5, when `artifact_restore` joins the agent's tools; T-P4-10 with 6.
2. The background build: a build job off the turn, the sub-agent builder, the card on a verified result, the failure
   message, the phase on the Activity row, steer and stop, a build's question relayed and continued by an edit,
   `artifact_create` and `artifact_revise` (delta 2). T-P4-03, T-P4-04, T-P4-08, T-P4-14, T-P4-19.
3. The viewer and the card: `/library/artifacts/<slug>` in `COLLECTIONS`, the scripted opaque-origin frame, the
   Versions control, the preview snapshot, a card drawn from current state (delta 4, 6, 10). T-P4-05, T-P4-06.
   T-P4-09's viewer half is graded in T-P4-09's one file with item 5, and T-P4-17's card of a deleted record with
   item 7, whose trash it needs.
4. The Library lists records: a web section and All artifacts from the records, each `audio_items` row read as kind
   `audio` or `episode` through the same listing, Share in the card menu beside Rename, Pin and Delete; a loose `.html` file back to a
   file (delta 5, 12). T-P4-11.
5. Apps: `web_fullstack` on the Worker Loader, declared actions, the app's own store, call records, refresh schedules
   as P7 jobs, inspection against a copy, `HOST_CODE_UNAVAILABLE` without the binding (delta 9, 11). Two PRs: first
   the app, its declared actions and its store (D-0037), with `artifact_restore` joining the agent's tools, T-P4-12 and
   T-P4-09 (both halves); then inspection, T-P4-13; then refresh schedules, T-P4-20.
6. Sharing a page: `artifact_share` behind the `files.share` card, pinned to a version, static only, refused by name
   for an app (delta 7). T-P4-15, and T-P4-10 (its setup shares and revokes).
7. Delete to trash: the record, versions, store, call records and schedules into the trash together, shares ended
   and schedules stopped, refusal mid-build, everything gone when the trash is emptied (delta 8). Two PRs: first the
   delete, the trash and the restore through the agent, T-P4-16; then the Library's Delete, the deleted card and
   address, and emptying the trash with T-P4-17's purge sweep.
8. The task files and tier 2: the twenty files under `test/evals/p4-artifacts-library/`, then T-P4-01, T-P4-02 and
   T-P4-18 on a preview slot with the real model. The files, the slot's `p4` test-host op and reader land in one PR;
   the slot run is Kyle's while tier 2 runs from his Mac (D-0015), and its results file under
   `docs/plan-v2/evidence/results/` moves the scorecard.
