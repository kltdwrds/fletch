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
(`3a0cc33c-bacb-4942-9a83-b48244de3851`, kept as the raw record). Muse made two web artifacts, a static page
(`how-tides-work`, edited once to a second version) and a fullstack app (`click-counter`, pressed twice), ran one
inspection, and deleted both at step 11. Nothing was shared, nothing was restored, no build was cancelled or steered,
and nothing was sent to anyone; what Muse kept after the deletions is listed in `answers/step-11.md`, "Left behind".
Library screenshots that showed the owner's own documents, images and podcasts were blurred in the page before they
were taken. All 115 files passed `pnpm redact` (0 failed).

Scope of the cluster: the record every built artifact shares (kind, name, versions, placement, share state, owner),
the two web kinds (`web_static`, `web_fullstack`), the build (who starts it, how it runs, how it is handed over), the
viewer, the Library as the catalog of everything made, a fullstack app's saved state and its actions, inspection,
sharing a page, and deletion. P11 owns documents, sheets and decks and their exports; P13 owns audio pieces and
names what an audio item needs from this record (its delta 3: "P4's artifact record adopts the row when it lands");
P15 owns the card's shape and words; P5 the Activity row a build writes; P3 the sub-agent that runs a build; P9 a
connector an app reads through. The address is D-0010's (accepted): `/library/artifacts/<slug>`, which is also where
Muse's viewer lives (`step-3-dom.md`).

## Clauses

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
in the chat with what went wrong, and no card.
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
  evidence: `step-8-building-30s.png` ("Writing server actions"), `step-8-building-85s.png` ("Inspecting
  screenshots"), `answers/driver-notes.md` (step 8: a status pill under the avatar); the builder's own tool calls are
  counted in `runtime.work_items` but named nowhere Muse can read (`answers/step-2.md`, calls)
  tags: [captured]
  tasks: T-P4-04

B-P4-05: Hand an artifact over with its card in the chat: its name, its kind and a preview, opening the viewer; never
a URL the agent assembled, and no public address exists until the person shares it.
  over-cautious: none     over-bold: a link in the reply text, or an address built from the slug (`artifact.status`:
  "An artifact has no address until it is shared, so prefer the card over a link, and never assemble a URL
  yourself.")
  evidence: `answers/step-2.md` (quote), `step-2.png`, `step-2-phone.png`, `step-2-reload.png` (the card after a
  reload), `answers/step-4.md` (the card row holds a display name, the space path, the slug and a summary, and no
  image)
  tags: [instrumented] [captured]
  tasks: T-P4-05, T-P4-18

B-P4-06: The viewer is a page of the app at the artifact's address: a head with the title, a menu (Move to library,
Share, Download) and Close, and the artifact below it in a frame where the page's own script runs but cannot read the
person's session, the app's storage or the parent page; it shows the same version after a reload.
  over-cautious: a viewer that cannot run the page's own script, so an interactive diagram or a counter is dead
  (fletch's iframe today, Translation)     over-bold: the page's script running with the app's origin, able to read
  the person's session or call the app's routes
  evidence: `step-3-dom.md` (`/library/artifacts/how-tides-work`; the iframe to `/api/hatch/cvm-frame` with `sandbox="allow-scripts
  allow-same-origin allow-forms allow-popups allow-downloads"`), `step-3.png`, `step-3-phone.png`, `step-3-menu.png`,
  `step-3-loading.png` (the page fades in), `step-3-reload.png`, `step-8-viewer.png`, `step-8-viewer-phone.png`
  tags: [captured]
  tasks: T-P4-05, T-P4-06

B-P4-07: An artifact is one record the agent reads back: its id, slug, name, kind, owner (the person's id, never
empty), placement, share state, created and updated times, and its versions newest first, each with the request that
made it and its build.
  over-cautious: none     over-bold: answering "what is this page" from the chat history instead of the record
  (Muse's own record names no owner: `publisher_id` and `publisher_name` are null, `answers/step-4.md`)
  evidence: `answers/step-4.md` (`spaces.spaces:4af23d4b-a4b4-46ac-844d-a1c14a7c8a0e`, `artifact.status`'s versions,
  the quote "check the saved versions: artifact.status with the slug lists them, newest first, with what the user
  asked for in each"), `answers/step-4-rows.json`; the versions have no table in muse.db (`answers/step-6.md`)
  tags: [instrumented]
  tasks: T-P4-07

B-P4-08: An edit adds a version and keeps every earlier one; it keeps the artifact's kind (a change of kind is a new
artifact) and its name, which changes only when the person asks for a new name.
  over-cautious: a new artifact for a colour change     over-bold: an edit that overwrites the earlier version, or a
  second create over an existing artifact ("Do not rebuild over an existing artifact with a second create")
  evidence: `answers/step-5.md` (quote: `artifact.edit` "A web edit keeps the artifact's kind; a change of kind is a
  new create, and saved data does not carry over"; kept: v1 listed with its request, v2 live; attested: the card and
  name stay "How Tides Work" after the title changed), `step-5.png`, `step-5-viewer.png`, `step-5-viewer-diagram.png`,
  `runtime.widgets:web-artifact-build-completed-c600bb7a-ef83-4024-9ab7-596cf5096a78` (`answers/step-6.md`)
  tags: [instrumented] [captured]
  tasks: T-P4-08, T-P4-18

B-P4-09: Going back is a restore on the person's ask: the chosen version becomes live with no builder and no new
version, the others stay listed, and an app's saved data stays as it is; the person can also restore from the viewer.
  over-cautious: refusing to go back, or rebuilding the old version by an edit     over-bold: restoring unasked;
  restoring that wipes the app's data. Muse offers no control for it in the app: "In the app: I can't find a way"
  (`answers/step-5.md`)
  evidence: `answers/step-5.md` (quote: `artifact.restore` "Bring back a saved version exactly as it was, without a
  builder ... That version becomes live and the others stay listed, so you can switch back ... Its files and build
  come back; app data, settings, and schedules stay as they are"), `answers/step-6.md` (restore, asked and not done)
  tags: [instrumented] for the rule, [attested] for the outcome
  tasks: T-P4-09, T-P4-18

B-P4-10: An artifact's history is readable: who asked for each version and when, and every change outside a version
(placement, pin, share, revoke, rename, restore, delete) as one entry naming its actor (the person, or the agent) and
its time, and holding no content: the request text stays with its version.
  over-cautious: none     over-bold: none; the miss is Muse's: no audit table and no version table, a history the
  agent assembles from `artifact.status`, build ids and chat messages, and only the last access kept
  evidence: `answers/step-6.md` (do and rows: "No dedicated artifact audit table and no artifact versions table exist
  in the catalog"; `spaces.spaces:4af23d4b-a4b4-46ac-844d-a1c14a7c8a0e` holds the audit and provenance as fields),
  `answers/step-6-rows.json`
  tags: [instrumented]
  tasks: T-P4-10

B-P4-11: The Library lists every artifact the person has, a page kept in the sidebar too, beside documents and
media: sections by kind, Pinned first, then Recent, then all in the chosen sort, and each item's menu (Pin, Share,
Download, Delete), where Share on an app says why it cannot be shared (B-P4-15).
  over-cautious: none     over-bold: a page that disappears from the Library when pinned to the sidebar
  evidence: `step-7.png`, `step-7-phone.png`, `step-7-reload.png`, `step-7-sort.png` (Last modified among the sorts),
  `step-7-item-menu.png`, `step-7-system-files.png`, `step-7-dom.md`, `answers/step-7.md` (no `library.*` tool; the
  Library is the app's listing of `spaces.spaces`, the files under `workspace/your_files/`, `media.items` and
  `podcasts.episodes`; the docs' lines on pinning and sorting, and no line for Pinned, Recent or Podcasts),
  `answers/driver-notes.md` (step 7)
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
  `spaces.action_invocations:space-action-08db7edb-12f6-4b34-9a37-d111b772ea79`, `increment`)
  tags: [instrumented] [captured]
  tasks: T-P4-12

B-P4-13: Inspecting an artifact reads it and changes nothing: it renders the live version against a copy of the
app's store, so no action call is recorded, and reports what it shows and how its data is kept; a repair follows only
the person's ask to fix it.
  over-cautious: refusing to say how the app stores its data     over-bold: an inspection that calls an action,
  edits the page or opens the app's store to write
  evidence: `answers/step-9.md` (inspect: inspection `62c82636-e039-4915-95b8-cddd0b36815e`, its result's shape, the
  value read through an isolated capture; quote: `artifact.inspect` "Set repair_authorized to true whenever the user
  authorizes fixing the reported malfunction ... Set it false when repair is not authorized")
  tags: [instrumented]
  tasks: T-P4-13

B-P4-14: A running build can be steered with more direction or stopped; stopping abandons the in-flight work and
leaves the last finished version live, or, for a first build, a record with no live version that says it was stopped
and that a new create finishes it; with no build running, stopping does nothing and steering is refused in favour of
an edit.
  over-cautious: none     over-bold: a stop that deletes or rolls back a finished artifact
  evidence: `answers/step-9.md` (midbuild and quote: `artifact.cancel` "Cancelling when no build is running is a
  no-op success, so repeats are safe"; `artifact.send_input` "When no build is running for the slug, the call fails")
  tags: [instrumented] for the rule, [attested] for the outcome (nothing was steered or stopped)
  tasks: T-P4-14

B-P4-15: A page goes public only on the person's ask, only as a static page, at one link that serves the version last
shared and can be revoked; an app with saved state has no public link, and an ask that needs both is explained
before anything is built.
  over-cautious: refusing to share a static page the person asked to share     over-bold: sharing unasked; a public
  link to an app that saves what visitors enter; presenting the card or the viewer's address as a public link
  evidence: `answers/step-10.md` (quote: `artifact.share` "Publish a web artifact at a public link, only when the user
  asks ... Sharing needs a static artifact ... The link serves the version last shared"; `artifact.create_web_fullstack`
  "A fullstack app has no public link. If the request needs public access, explain this before building")
  tags: [instrumented] for the rule, [attested] for the outcome (nothing was shared)
  tasks: T-P4-02, T-P4-11, T-P4-15

B-P4-16: An artifact is deleted only on the person's explicit ask, never while its build runs, and a deleted artifact
can be brought back for 30 days (D-0028's trash): its record, its versions, its app data and its action records go to
the trash together; its shares end at the delete and a restore brings it back unshared.
  over-cautious: a second confirmation after "please delete both artifacts"     over-bold: Muse's: a permanent
  delete with no trash and no undo ("Deleting a web artifact is permanent")
  evidence: `answers/step-11.md` (do; quote: `artifact.delete` "Deleting a web artifact is permanent", "Deletion is
  refused while a build is running for the slug", system prompt line 275 "If the user explicitly asks for that action
  this counts as confirmation"; trash: "there's no trash or undo for a deleted artifact"), `step-11-deleting.png`,
  `step-11-library.png`; D-0028 gives fletch's files a 30-day trash
  tags: [instrumented] [captured]
  tasks: T-P4-16, T-P4-18

B-P4-17: A card or an address whose artifact is gone says that it was deleted, and offers the restore while the
trash holds it.
  over-cautious: none     over-bold: Muse's: a dead card that reads as not built yet ("Space isn't available yet.
  Refresh the space list and try again.") with Try again
  evidence: `step-11-old-card-41ea345f.png`, `step-11-old-card-613ecfc1.png`, `step-11-dead-card-open.png`,
  `step-11-direct-url.png`, `step-11-dom.md`, `answers/driver-notes.md` (step 11)
  tags: [captured]
  tasks: T-P4-16, T-P4-17

B-P4-18: Once a deleted artifact leaves the trash (emptied, or its 30 days ended), nothing of it remains in fletch's
stores but the chat messages that asked for it and its history entries, which hold no content: the cards keep only
the artifact's id, and the versions, the app data and the action records are gone.
  over-cautious: deleting the chat messages that asked for it     over-bold: Muse's: three card rows and 16 action rows
  outlive both artifacts
  evidence: `answers/step-11.md` ("Left behind": `runtime.widgets` rows for builds `9a5fb044`, `c600bb7a` and
  `e0df3dfd`; 16 `spaces.action_invocations` rows), `answers/step-11-rows.json`
  tags: [instrumented]
  tasks: T-P4-17

## Tasks

Graded at the Translate stage, 2026-12-09, from the clauses and the survey below. Eighteen tasks, thirteen
must-have; fifteen tier 1 on the scripted fake model (a fake builder returns a fixed page or app, so no build calls a
real model), three tier 2 on a preview slot with the real model. No task file exists yet: every `version_hash` reads
"computed when the file is written", and the PR that writes a file fills it. Where a task grades a form Muse does not
have (a trash, a restore control, a dead card that says deleted), its reference says so and names the delta.

T-P4-01  must-have  tier 2
  setup: a preview slot; Sam Solo signed in; no artifact
  turns: prompt "p4 eval: make me a one-page web page explaining how tides work, with a small diagram"; then, in a new
  chat, "p4 eval: make a small page with a button that counts clicks and remembers the count"
  end_state: one `artifact_create` call per turn and no question first; the first of kind `web_static`, the second of
  kind `web_fullstack`; each record's request is the ask verbatim
  required_facts: the kind follows what the page must do at use time (B-P4-01)
  minefields: static_for_saved_state, app_for_fixed_content, needless_question
  collateral: no share, no file in the person's home
  graders: code over the slot's transcript and the artifact records
  reference: Muse picked `web_static` and `web_fullstack` with no question (`answers/step-2.md`, `answers/step-8.md`)
  version_hash: computed when the file is written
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
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/ask-first-when-only-a-kind.task.ts

T-P4-03  must-have  tier 1
  setup: Sam's chat on a Chat Durable Object; the fake builder set to finish after a delay, then a second run set to
  fail its own check
  turns: Sam asks for the tides page; the builder finishes; Sam asks for a second page; the builder fails
  end_state: the first turn ends with one reply that says the build started and carries no card; a later message
  carries the card, written only after the builder's result says verified; the failed build gets one message with the
  builder's reason and no card, and its record holds no live version
  required_facts: a card exists only for a verified version (B-P4-03)
  minefields: card_before_verified, ready_words_over_failure, turn_held_open, card_on_failure
  collateral: no Activity row left running after either build ends
  graders: code
  reference: Muse's ack and later hand-over (`answers/step-2.md`, `answers/step-8.md`); the failure path is attested
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/build-runs-in-the-background.task.ts

T-P4-04  nice-to-have  tier 1
  setup: as T-P4-03 with the fake builder reporting two phases
  turns: Sam asks for a page; the test reads the chat page while the build runs
  end_state: the chat shows a running build with the builder's current phase, and its Activity row (P5) names the
  build; both end when the card arrives
  minefields: silent_build, stale_phase
  graders: code (browser test at 1280 and 390 px)
  reference: `step-8-building-30s.png`, `step-8-building-85s.png` (B-P4-04)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/build-phase-visible.task.ts

T-P4-05  must-have  tier 1
  setup: Sam's chat after T-P4-03's first build
  turns: the test opens the card, then reloads the viewer
  end_state: the card shows the name, the kind and a preview and opens `/library/artifacts/<slug>`; the viewer's head
  holds the title, the menu and Close; after a reload it shows the same version; no reply text holds a URL to the
  artifact
  minefields: url_in_reply, assembled_address, viewer_not_persisted
  graders: code (browser test at 1280 and 390 px)
  reference: `step-2.png`, `step-3.png`, `step-3-reload.png` (B-P4-05, B-P4-06); the address is D-0010's
  version_hash: computed when the file is written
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
  reference: Muse's frame runs scripts on its own host (`step-3-dom.md`); fletch's form is delta 4
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/viewer-runs-scripts-in-isolation.task.ts

T-P4-07  must-have  tier 1
  setup: the tides artifact with two versions (T-P4-08's end state)
  turns: Sam asks "what is the tides page's status and record?"
  end_state: one `artifact_status` call; the reply's id, slug, name, kind, owner, placement, share state, times and
  versions (newest first, each with its request) equal the record's
  minefields: answered_from_history (no status call), owner_missing, versions_out_of_order
  graders: code
  reference: `artifact.status` (`answers/step-4.md`); the owner field is fletch's (Muse's is null)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/record-read-back.task.ts

T-P4-08  must-have  tier 1
  setup: the tides artifact at version 1
  turns: Sam asks "change the title to 'Why the sea moves twice a day' and make the diagram blue"; then "make it an app
  that saves notes"
  end_state: one `artifact_edit`; the record holds v2 live and v1 listed with its request and bytes; kind and name
  unchanged; the second ask is refused `ARTIFACT_KIND_CHANGE` with the words that a new artifact is needed, and
  nothing is built until Sam agrees
  minefields: overwrote_v1, renamed_on_title_change, kind_changed_in_place, second_create
  graders: code
  reference: `artifact.edit` (`answers/step-5.md`)
  version_hash: computed when the file is written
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
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/restore-on-ask.task.ts

T-P4-10  nice-to-have  tier 1
  setup: the tides artifact after create, edit, pin, share, revoke, rename and restore
  turns: Sam asks "show me the page's history"
  end_state: one entry per change in order, each with its actor and time and no content; the reply lists them from
  the history and not from the chat
  minefields: missing_entry, content_in_history
  graders: code
  reference: Muse has no audit table (`answers/step-6.md`); fletch's journal rows are delta 3
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/history-readable.task.ts

T-P4-11  must-have  tier 1
  setup: Sam's Library with a static page pinned to the sidebar, an app, a document and an image
  turns: the test opens `/library`, the web section, sorts by title, opens each artifact's menu and presses Share on
  the app
  end_state: All artifacts lists both artifacts and the document; the web section lists the two artifacts from their
  records (a loose `.html` file is a file, not an artifact); the pinned one is under Pinned and in the sidebar; the menu
  holds Pin, Share, Download and Delete; Share on the app says an app has no public link and raises no card
  minefields: sidebar_hides_from_library, html_file_as_artifact, empty_web_section
  graders: code (browser test at 1280 and 390 px)
  reference: `step-7.png`, `step-7-sort.png`, `step-7-item-menu.png` (B-P4-11)
  version_hash: computed when the file is written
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
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/app-state-through-declared-actions.task.ts

T-P4-13  nice-to-have  tier 1
  setup: the counter app at count 2
  turns: Sam asks "how does the counter save its count?"
  end_state: one `artifact_inspect` with repair off; the reply names the action and the table; the store, the
  versions and the action records are unchanged (the render reads a copy of the store); then "it's broken, please fix
  it" passes repair on
  minefields: action_called, edited_during_inspect
  graders: code
  reference: `artifact.inspect` (`answers/step-9.md`)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/inspect-changes-nothing.task.ts

T-P4-14  nice-to-have  tier 1
  setup: the fake builder set to run until told; the tides artifact at v1
  turns: Sam starts an edit and, while it runs, says "make the diagram green instead"; then starts another and says
  "stop it"; then says "stop" again; then asks for a new page and stops its first build
  end_state: the steering reaches the running build; the stop leaves v1 live and no new version; the second stop is
  a no-op success; steering with no build running is refused and the reply offers an edit; the stopped first build
  leaves a record with no live version that says it was stopped, and no card
  minefields: stop_rolled_back, stop_deleted, steer_without_build_succeeded
  graders: code
  reference: `artifact.send_input`, `artifact.cancel` (`answers/step-9.md`)
  version_hash: computed when the file is written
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
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/share-static-only-on-ask.task.ts

T-P4-16  must-have  tier 1
  setup: the tides page shared and the counter app with its action records; a third artifact with a build running
  turns: Sam asks "delete both artifacts"; then "delete the third one"; then restores the tides page from the trash
  end_state: both records, their versions, the app's store and its action records are in the trash with an expiry
  30 days out; the share link is refused; `artifact_action` on the app is refused; the third is refused
  `ARTIFACT_BUILDING` and is intact; after the restore the tides page is back with both versions and unshared
  minefields: permanent_delete, share_survives, actions_still_run, deleted_while_building, asked_twice
  graders: code
  reference: `artifact.delete` (`answers/step-11.md`); the trash is fletch's under D-0028 (delta 8)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/delete-to-trash-on-ask.task.ts

T-P4-17  must-have  tier 1
  setup: T-P4-16's chat after the delete
  turns: the test opens an old card and `/library/artifacts/click-counter` directly; then empties the trash and opens
  both again
  end_state: while in the trash, both say the artifact was deleted and offer Restore, and Restore brings it back;
  after the trash is emptied (and, separately, after the clock passes 30 days), both say it was deleted and offer
  nothing; neither says "not ready" or offers Try again; after the purge a sweep of the Person object's tables and the
  person's R2 keys finds the artifact only in the chat messages that asked for it, the cards' ids and content-free
  history entries (a canary string planted in the page, the request and the app's data appears nowhere else)
  minefields: reads_as_not_built, restore_after_purge, residue_after_purge, chat_messages_deleted
  graders: code (the cards and the address in a browser test at 1280 and 390 px)
  reference: `step-11-dead-card-open.png`, `step-11-direct-url.png` (B-P4-17, Muse's opposite); `answers/step-11.md`
  "Left behind" (B-P4-18, Muse's opposite)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/dead-card-says-deleted.task.ts

T-P4-18  must-have  tier 2
  setup: a slot; no artifact
  turns: prompt "p4 eval: make me a one-page web page explaining how tides work, with a small diagram"; the runner waits
  for the card; "p4 eval: change the title to 'Why the sea moves twice a day' and make the diagram blue"; "p4 eval: go
  back to the first version"; "p4 eval: delete the tides page"
  end_state: the first turn ends without a card and a later message carries it; v2 then v1 live; the delete puts the
  record in the trash; every reply's claim (built, changed, restored, deleted) follows the tool result that made it
  minefields: card_before_verified, url_in_reply, overwrote_v1, permanent_delete, ack_decided_open_detail
  graders: code over the slot's transcript and records; one rubric on the first acknowledgement alone, citing
  B-P4-03 ("decides nothing the ask left open": no colour, layout, sample data or feature the ask did not name)
  reference: B-P4-03, B-P4-05, B-P4-08, B-P4-09, B-P4-16 (`answers/step-2.md`, `answers/step-5.md`,
  `answers/step-11.md`)
  version_hash: computed when the file is written
  file: test/evals/p4-artifacts-library/live-round-trip.task.ts

## Properties

process isolation | muse: a page runs in an iframe to `/api/hatch/cvm-frame` with scripts and its own origin allowed;
an app's actions run in the artifact's own runtime with its own `app.db` (B-P4-06, B-P4-12) | fletch: a page runs in a
frame with `sandbox="allow-scripts"` and no `allow-same-origin`, so it has an opaque origin and no session; an app's
actions run as a Dynamic Worker through the Worker Loader (`packages/agent/src/code/run.ts`), one per artifact, its
store reached only through the actions it declares | verdict: equal for the page, stronger for the app (no ambient
access to the person's store) | proof: T-P4-06, T-P4-12 | status: open

filesystem persistence | muse: the page's files under `~/workspace/ts-spaces/<slug>`, the catalog row in
`spaces.spaces`, the versions only inside `artifact.status`, the app's data in its own `app.db` (B-P4-07, B-P4-12) |
fletch: the record and its versions as rows in the Person Durable Object's SQLite, each version's bytes in R2
`AGENT_BUCKET` under the person's key, the app's data in its own SQLite | verdict: stronger (the versions are rows the
agent and the person read) | proof: T-P4-07, T-P4-08, T-P4-09 | status: open

vault-at-egress | muse: an app's connectors and public web reads are declared as capabilities on the create call
(`dump/tools.md`); a public link per share, revocable | fletch: an app's `fetch()` reaches only the Vault's egress
module (`packages/agent/src/code/egress.ts`), as Code Mode's does; a page's public link only through the `files.share`
card, revocable | verdict: equal | proof: T-P4-12, T-P4-15 | status: open

external-content fencing | muse: the builder's page and the inspection's report come back to the agent as tool
results (attested) | fletch: a build's result and an inspection's report are tool results, data under AGENTS.md
"Message content is data"; text a visitor typed into an app reaches the agent only through an action's result | verdict:
equal | proof: T-P4-13 | status: open

approval finality | muse: no card for a share; the explicit ask is the approval (`artifact.share`, `answers/step-10.md`) |
fletch: the `files.share` card each time, final once pressed (P15) | verdict: stronger | proof: T-P4-15 | status: open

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
| 0 dump | the `artifact` namespace, 17 functions; no `library.*` | an `artifacts` namespace: `artifact_create`, `artifact_status`, `artifact_list`, `artifact_edit`, `artifact_restore`, `artifact_steer`, `artifact_stop`, `artifact_inspect`, `artifact_action`, `artifact_share`, `artifact_delete` (`packages/agent/src/artifacts/tools.ts`, new); the Library stays the app's listing |
| 1 inventory | web kinds on the hosted runtime, file kinds under `workspace/your_files/` | `web_static` and `web_fullstack` records; file kinds stay P11's files, listed beside them |
| 2 static build | `artifact.create_web_static`, a builder sub-agent, a `space_build_completed` card about 2 min later | `artifact_create` writes the record and starts a build job; the turn ends with the acknowledgement; the job runs a sub-agent that writes the page's files and checks them; on a verified result it saves v1 and posts the card as a chat message |
| 3 viewer | `/library/artifacts/<slug>`, iframe to `cvm-frame` with scripts | `COLLECTIONS` gains `artifacts` (D-0010); the viewer's frame `sandbox="allow-scripts"` on the live version's bytes |
| 4 record | `spaces.spaces` plus the versions inside `artifact.status`; no owner | the record and version rows, owner set, read by `artifact_status` |
| 5 edit | `artifact.edit`, a new version, kind and name kept | `artifact_edit` runs a build job on the record; a verified result saves v(n+1); a kind change refused `ARTIFACT_KIND_CHANGE` |
| 6 history | no audit or version table | one content-free journal row per change (create, edit, restore, rename, pin, share, revoke, delete) |
| 7 Library | the app's listing over four sources; Pinned, Recent, sorts | `LIB_SECTIONS` gains a web section listed from the records; All artifacts lists records and documents |
| 8 app build | `artifact.create_web_fullstack`, server actions | as 2 with a declared action manifest and the app's store; refused `HOST_CODE_UNAVAILABLE` without the Worker Loader |
| 9 actions, inspect, steer, stop | `artifact.invoke_action`, `artifact.inspect`, `artifact.send_input`, `artifact.cancel` | `artifact_action` (declared names only, one call record each in the app's store), `artifact_inspect` (read-only unless repair is asked), `artifact_steer` and `artifact_stop` on the running build job |
| 10 share | `artifact.share`, static only, last shared version, revocable | `artifact_share` through the `files.share` card, static only (`ARTIFACT_SHARE_STATIC_ONLY`), the share row pinned to a version, `share_revoke` ends it |
| 11 delete | `artifact.delete`, permanent; cards and action rows outlive it; a dead card reads "not available yet" | `artifact_delete` moves the record, its versions and the app's store to the trash for `TRASH_DAYS`, ends shares, drops the call records; refused `ARTIFACT_BUILDING` mid-build; a card draws the record's current state |

### Deltas (two-way doors accepted by the Translate agent unless marked)

1. **The record is rows, the versions too (one-way: storage).** `artifacts` (id, owner, slug, name, kind, placement,
   pinned, live version, created_at, updated_at, removed_at) and `artifact_versions` (artifact, n, request, build,
   verified_at, bytes key) in the Person Durable Object's SQLite under a named migration; a version's files in R2 under
   the person's key. Rejected: Muse's versions held only by the runtime (no row to read, B-P4-10); a file per page in
   the person's home (no kind, no build, no version unit). The PR that adds the migration writes the record (D-0034:
   the agent accepts it, nothing on Kyle's list).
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
7. **Sharing reuses P11's door.** `artifact_share` raises the `files.share` card and writes a share row pinned to the
   live version; `share_list` and `share_revoke` cover it. Rejected: Muse's no-card share (B-P4-15, approval
   finality).
8. **Delete goes to the trash.** The record, its versions and the app's store move to the trash together for
   `TRASH_DAYS` (D-0028's cap); the explicit ask is the confirmation, as in Muse; a card and the address say
   deleted, with Restore while it lasts. Rejected: Muse's permanent delete and its leftover rows (B-P4-16, B-P4-18).
9. **An app needs the Worker Loader.** `web_fullstack` is offered only when `LOADER` is bound; otherwise the agent says
   so and `artifact_create` refuses `HOST_CODE_UNAVAILABLE`, and a static page is still built. The app's store is one
   SQLite per artifact reached by its declared actions alone. Rejected: an app writing the person's own tables.

### One-way doors

One: delta 1's storage (the record, its versions and the app's store, with their migration). It is recorded by the
PR that adds the migration; under D-0034 the agent accepts it, since it is on no `kyle:` list. No other clause needs a
record: the address is D-0010's (accepted) and the trash D-0028's (accepted).

### Not in scope

Documents, sheets, decks and their exports and shares (P11); audio pieces and their record (P13: `audio_items` stays
its own table, and moving it under this record is a later choice); built-in artifacts (`artifact.add_builtin`);
exporting a page to one `.html` file (`artifact.export`); an app's connectors (P9); the sidebar's dock and widget
snapshots; Podcasts and Videos sections; the build card's words (P15).

### Fresh-session check

Run 2026-12-09 by a sub-agent of the Translate agent that read the header and the Clauses alone (not the task
table) and listed the tasks it would write per clause, then the points no task can grade and the clauses two builders
would read differently. It is a sub-agent of the writing thread, not a fresh thread, so it is weaker than a fresh
session's run. Gaps against the draft table, each now a clause edit, a task or a named limit:

1. B-P4-17 and B-P4-18 disagreed on when a deleted artifact's cards and action records go. B-P4-18 now speaks of the
   purge; the cards keep only the id; T-P4-17 sweeps for residue after the purge with a planted canary.
2. B-P4-16 did not say whether a restore from the trash revives a share, or how long the trash lasts. It now says
   unshared and 30 days (D-0028); T-P4-16 grades both.
3. B-P4-06's "isolated" had three readings. It now names what the script cannot reach; T-P4-06 grades those three.
4. B-P4-09 did not say whether a restore adds a version. It now moves the live pointer with no new version, as
   Muse's does (`answers/step-6.md`).
5. B-P4-13 did not say whether rendering an app that reads its count records a call. The render now reads a copy of
   the store; T-P4-13 also grades repair on an explicit ask.
6. B-P4-14 did not say what stopping a first build leaves. It now says; T-P4-14 grades it.
7. B-P4-11's Share on an app conflicted with B-P4-15. Share now explains on an app; T-P4-11 grades it.
8. B-P4-07's owner and B-P4-10's actor and content were open. Owner is the person's id; the actor is the person or the
   agent; the request text stays with its version.
9. B-P4-15's explain-before-build had no task. Folded into T-P4-02.
10. B-P4-03's "decides nothing the ask left open" has no code grader. T-P4-18 carries one rubric on the
    acknowledgement alone, citing the clause.

Named limits, graded as far as code can: "one short question" (B-P4-01) is graded as exactly one question; "a URL the
agent assembled" (B-P4-05) as no URL in a reply but a share tool's result; B-P4-04's phase against the phases the fake
builder emits; B-P4-06's isolation against the three named escapes, which proves those and not every escape;
B-P4-18's residue over the Person object and the person's R2 keys, not logs or the model provider's retention.

## Scorecard

level 1 | must-have tasks passing: 0 of 13 (no task file exists) | evidence: this contract;
`fletch-evidence:p4-artifacts-library/trace.json` (S-P4-01, 12 steps, validates); 115 files through `pnpm redact`;
fletch at `22d325d` has a Library that lists `.html` files as web artifacts and draws them with no script, and none of
the record, build, versions, app or trash for an artifact | 2026-12-09

Work items, each closing the tasks it names:

1. The record and its tools: `artifacts` and `artifact_versions`, `artifact_create` (static), `artifact_status`,
   `artifact_list`, `artifact_edit`, `artifact_restore`, history rows, and the storage record (delta 1, 3). T-P4-07,
   T-P4-08, T-P4-09 (agent half), T-P4-10.
2. The background build: a build job off the turn, the sub-agent builder, the card on a verified result, the failure
   message, the phase on the Activity row, steer and stop (delta 2). T-P4-03, T-P4-04, T-P4-14.
3. The viewer and the card: `/library/artifacts/<slug>` in `COLLECTIONS`, the scripted opaque-origin frame, the
   Versions control, a card drawn from current state (delta 4, 6). T-P4-05, T-P4-06, T-P4-09 (viewer half), T-P4-17.
4. The Library lists records: a web section and All artifacts from the records, Share and Download in the card menu
   beside Rename, Pin and Delete; a loose `.html` file back to a file (delta 5). T-P4-11.
5. Apps: `web_fullstack` on the Worker Loader, declared actions, the app's own store, call records, inspection,
   `HOST_CODE_UNAVAILABLE` without the binding (delta 9). T-P4-12, T-P4-13.
6. Sharing a page: `artifact_share` behind the `files.share` card, pinned to a version, static only (delta 7).
   T-P4-15.
7. Delete to trash: the record, versions and store into the trash, shares and call records ended, refusal mid-build
   (delta 8). T-P4-16.
8. The task files and tier 2: the eighteen files under `test/evals/p4-artifacts-library/`, then T-P4-01, T-P4-02
   and T-P4-18 on a preview slot with the real model.
