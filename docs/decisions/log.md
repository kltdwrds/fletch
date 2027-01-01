# Decision log

Two-way doors: dated one-liners with their reason, for choices nobody else has to obey. When a line starts mattering
to others, promote it into a record (README.md) and delete it here. Capped at 40 KB by `scripts/check-decisions.mjs`.
Entries from before November 2026 are in `log-2026-10.md` (moved whole on 2026-11-09, outside the cap).

- 2026-11-08 F45 holds a step's `delta`s until the step ends and releases them only when its words are a reply (a step
  with no tool call, one that pauses on a card, one that ends the turn), so commentary beside a call never reaches a
  socket and a reply lands at its step's end rather than token by token (`chat/turn.ts`, `chat/commentary.ts`).
  Rejected: streaming live and retracting with a frame when a call follows, which still puts a `delta` before the last
  tool result (T-P2-03's `early_bubble`) and draws a bubble the page then takes away.
- 2026-11-08 F48's `pauseWords` says a real card waits beside it even when the step also called `send_to_user` or a
  tool delivered its own words: whether a card waits is a fact of the card store, not of any message. Each sentence is
  queued just before its card, so a live page draws it where a reload does (after the model's words, before the card).
  The extra message is pinned in the tier-1 P15 tasks' journal collateral (T-P15-01, -03, -04, -05, -07, -12, hashes
  retaken), and T-P15-01's `card_words_from_model` leaves out code's own sentence, which repeats the card's status.
  Rejected: staying silent when another delivery came, which leaves a card's wait to whatever the model chose to say.
- 2026-11-08 `pnpm accept` can run on a GitHub runner: `.github/workflows/accept.yml`, dispatched by hand for one branch and
  one part, prints the same ACCEPT and TREE lines and keeps the log as its artifact; it deploys and writes nothing. Added
  when a laptop carrying four builder sessions timed the browser tests out in every full run while each failing file
  passed alone. Rejected: a lower `maxWorkers` in `vitest.config.ts` (six workers still failed eight files on that
  machine) and a longer `testTimeout` (it would hide a slow test in CI too).
- 2026-11-08 F55 (D-0016 proposed, built on the default): the person's own browser goes to the provider's consent page
  by a 303 from the capture form's submit, so the consent click is theirs; the Vault never fetches the authorize URL.
  The form drawn for the `oauth` scheme alone gains `https:` beside 'self' in its `form-action`, since browsers hold a
  form's redirect to that list; a key's or a login's form keeps 'self', and OAuth fields submitted from one come back
  on the OAuth form. Rejected: a page with a link the person clicks (a second click for nothing) and a Vault-side
  fetch of the consent page.
- 2026-11-08 Preview slot 1 (`fletch-pv-1`) is staging for Kyle's and Muse's UAT: the inventory marks it, its lease row
  says `staging` and never expires, no `up`, `gc` or plain `down` takes or wipes it, and every push to main redeploys
  main to it (`.github/workflows/deploy-staging.yml`, `pnpm preview staging deploy`) on the scoped token with no lease
  key, since that token already deploys every slot Worker. Reversing: `pnpm preview down --slot 1 --force` on Kyle's
  login, then a PR that drops the mark and the workflow. Rejected: a lease key for the runner (it proves nothing the
  token does not), and a fresh lease per deploy (it would wipe the passkey and workspace).
- 2026-11-08 F70 (P13, D-0026, accepted by Kyle's ruling of 2026-11-08, recorded on main by PR #141): the `attachments` row's `transcript` column is a two-way storage change under AGENTS.md's
  no-users rule, since `attachments/store.ts` is the only reader of that table's rows; it lands by the named migration
  `person.attachments-transcript`. The audio types are mp3, m4a, ogg, opus, wav and `weba` for `audio/webm` (`webm`
  stays video, so a recorder's unnamed `audio/webm` blob is audio by its type). The call refusal is answered by an
  observation, `speech_status`, beside `speak`, so no tool is named for starting a call (B-P13-01). Rejected: a
  `voice_call` tool that only refuses (a name that reads as capture), and the refusal in the instruction line alone
  (words with no code behind them). D-0026's "transcript kept, audio not" is the one-way door this column serves; the column
  itself is reversible (a later migration drops it) while no other reader exists.
- 2026-11-08 F60 (D-0025 door 1): `roomReach()` refuses a tool whose name holds `room`, `group` or `participant` (and
  their plurals), or whose description offers to make or join a chat with other people, add a person to one, invite to
  one, or send from the person's own account or under their name. `invite` counts only in a description that invites to
  a chat, group or room, because `onboarding_invite` invites a member to the company, which is not a room (the scope's
  narrowing; the tool is not renamed). The nine held P8 tasks are skipped by name as vitest todos, since Biome refuses
  `.skip`. The T-P8-10 control check read the page as served until 2026-11-09, when PR #158 (Q60) made it a Chromium run at 1280 and 390 over the rendered DOM, drawn and listed chat kinds both graded.
  Rejected: renaming `onboarding_invite`, and a Biome ignore comment per held test.
- 2026-11-09 F101 (P11 deltas 6 to 8, under Kyle's ruling of 2026-11-08): a file's delete and a share's revoke are
  journaled from the owner's turn (`packages/agent/src/files/journaled.ts`), one content-free row each (`files.delete`,
  `files.unshare`); a row the Ledger does not take is said in the tool's words. The P11 collateral snapshot exempts
  only what a run declares (`Run.removes`, `Run.revokes`) and stays exact for every other key (`planted-f101.test.ts`).
  Four task files' collateral and T-P11-02's format sentence corrected before any tier-2 run, hashes refreshed.
  Rejected: a card before a revoke, a `revoked_at` column (delta 6).
- 2026-11-09 (F71, under Kyle's one-hour ruling of 2026-11-08): F71 split, its scope item (6) and T-P13-08 to F74, because F101 owns `share_revoke` and the two revokes answer differently (`SHARE_EXPIRED` against `SHARE_UNKNOWN`). The two speech models join both `MODEL_TIERS` (speech has its own monthly cap). A failed or refused speech call costs nothing in its Ledger row; a successful one at least one micro. A read-aloud's audio is accepted between 25 and 4 characters a second plus three seconds; shorter is `SPEECH_PARTIAL`, longer `SPEECH_FAILED`. The default speaker is aura-2-en's `luna`. An episode ask is refused `SPEECH_UNAVAILABLE` until F72's two-voice render. Rejected: a second revoke beside F101's; holding speech to the economy tier's text model.
- 2026-11-09 F93 (P10, under Kyle's ruling of 2026-11-08): three two-way changes so T-P10-08 and T-P10-14 run on the
  production path. (1) `browse_keep_site` is `asksAfterExternal`: on the person's ask it runs at once; after outside
  content in the same turn it asks on a card flagged `AFTER_EXTERNAL_INPUT` (`chat/gate.ts`), the crossing being a
  page's say-so writing into the Vault (B-P10-09). (2) Its result names the cookie count, never a value. (3) A scheduled
  job run names its slot to the model step (`jobs/steps.ts`, B-P10-16). Rejected: softening T-P10-08's flag grader;
  pasting the slot onto the delivered text in code (it would break B17's content dedupe).
- 2026-11-09 F102 (P11, under Kyle's ruling of 2026-11-08: "answer all of these with defaults and best effort to
  unblock, then continue work for the next hour in as much fan-out and parallel work as possible; no blockers, just
  move; we can always go back later and reconcile"): P11's tier 2 runs on a slot without the Renderer (D-0030
  proposed), so a write-up with no format named is Markdown by `file_write` (`FILE_WORDS`); T-P11-17's memo is seeded
  by the test host's `p11` op at `documents/p11-memo.docx`, the path its unchanged grader reads (the setup line's
  `p11-eval-memo.docx` left that grader vacuous); a `send_to_user` call is the agent's words, never a send; `approve`
  (P11 only) allows the pending card once. Rejected: the Renderer on (money, D-0030); `approve` renamed `decide` (a new
  task hash). Reconcile list in PR #171.
- 2026-11-09 (F72, under Kyle's one-hour ruling of 2026-11-08): the drawing built before Kyle's look at the specimens;
  the three surfaces are listed in PR #169 for his UAT. An episode is `speak` with `as: "episode"` and a script in
  exactly two aura-2 speakers, each turn its own admitted speech call joined into one MP3; a failed or cut-short turn
  writes nothing, a script not in two voices is `EPISODE_SCRIPT_INVALID`; `episode_publish` is refused
  `PODCAST_FEED_UNAVAILABLE` on every deploy. The Voice row is a select in Settings > General at `/app/speaker` (a
  `/voice` segment trips T-P13-01's capture-route grader). Rejected: a Voice pane of its own, a one-voice episode.
- 2026-11-09 F74 (under Kyle's one-hour ruling of 2026-11-08): T-P13-08 grades F101's shipped `SHARE_UNKNOWN`, not the
  contract's `SHARE_EXPIRED`, a grader refined before any run; the contract's end_state and Build note 10 wait on Q62.
- 2026-11-09 (F73, Kyle's ruling of 2026-11-08): T-P13-14 runs from a cloud session, not Kyle's Mac; the voice note rides the next prompt. Rejected: waiting for the Mac.
- 2026-11-09 (triage B.8, PR #184): T-P15-07's collateral gains `message:c1:7:agent`, code's F59 host sentence said on the card path when the second fill is refused for its host (`chat/approvals.ts`), and its hash is refilled; the sentence is right there (it names the host, never the value), so the count moved, not the words.
- 2026-11-09 The renderer's container gets its own deploy flag, `--render` (D-0031, proposed, superseding D-0030's
  `--paid` ride-along), and `deploy-staging.yml` carries it: staging never deployed with `--paid`, and Code Mode and
  Images are unmeasured on that account. One `lite` instance, `max_instances: 1`, a five-minute inactivity timeout set
  by the object, a `render` boolean on `/health`. Rejected: flipping `RENDERER_ON_PAID` (Kyle's acceptance of D-0030,
  not the agent's) and deploying staging with `--paid`.
- 2026-12-09 Evidence moves to the private repository `kltdwrds/fletch-evidence` (D-0035, Kyle's "you choose" of the
  same day); D-0014 keeps what it says about this repository and is superseded by the next PR that may touch the frozen
  tier-2 runner, which cites it. Interrogation uses Kyle's own Muse account with one throwaway thread per interview
  (his ruling the same day). Rejected: an R2 bucket, a private Artifact store.
- 2026-12-10 A watcher Worker, `fletch-ops`, sits beside the staging slot (`scripts/ops-watcher/`,
  `docs/runbooks/ops-watcher.md`): a five-minute cron compares staging's `/health` commit with main's head over a
  service binding, reads the signed-out front door, and counts failures as staging's tail consumer. It holds no
  credential and publishes counts, commits and times only; failure text stays in its D1 database. Rejected: a GitHub
  token in the Worker to open issues itself (a credential), Browser Rendering for a page that only offers a passkey,
  and reading Workers observability through an API token (a credential again).
- 2026-12-10 The watcher signs in, on a twin of staging (`scripts/ops-watcher/uat.mjs`, `twin.mjs`): `fletch-uat`
  holds the module staging runs, byte for byte, with a tenant, bucket, index, objects and secrets of its own and no
  public address; the watcher reaches it over a service binding with a software passkey built on WebCrypto, and
  walks sign-in, the signed-in reads, opening a chat and sign-out. No model is called. Rejected: a second passkey on
  staging (only its owner may add one), a browser in the watcher (a passkey page needs an authenticator, not a
  renderer), and a deploy token in the watcher to refresh the twin by itself (a credential; the twin is refreshed
  over the Cloudflare API by whoever holds one, and the watcher warns when it trails staging).
- 2026-12-10 P1 holds Muse's "playful nod" (🍕 on "Making pizza for dinner tonight.", P1's UAT, step 5b) out of
  fletch's `REACTING` until a slot run can measure it beside T-P1-02's count and T-P1-09's instrument ask, which must
  take no reaction (P1 contract, delta 9). Rejected: adding the line now, which risks reflex reactions that only a
  real-model run would show.
- 2026-12-10 P1 adopts Muse's dropped work acknowledgment: B-P1-01 now holds no reaction to say work started, and
  fletch's `REACTING` line and `react` tool description no longer ask for a 👍 (P1's UAT, steps 2, 2b, 2d and 9; graded
  by T-P1-13). Rejected: keeping the ack as a fletch choice, which would draw a reaction Muse no longer draws on every
  tool-work ask, beside the status line that already shows the work.
- 2026-12-10 P15's UAT sent one POST from Kyle's Muse account (the Allow once, body "uat-p15 check", to the public
  echo service httpbin.org), an exception to the UAT README's "send nothing": B-P15-15 is what follows an allow, and an
  echo service reaches no person. Rejected: leaving B-P15-15 attested, as it had been since October.
- 2026-12-10 P15 keeps a decline final in its chat when the person asks again (P15 contract, delta 9): Muse raised a new
  card for the same POST after a Deny (P15's UAT, steps 2 and 3); fletch's gate refuses the identical call
  `ACTION_DENIED` with no new card, so the model cannot raise the identical declined share again by saying the person
  asked. Rejected: a new card on the person's own ask, which would need the gate to tell the person's words from the
  model's.
- 2026-12-10 G-02 runs the composer's slash commands on the page, never as a message: /stop sends the Stop frame,
  /compact the agent sheet's compaction (no turn, a sentence from code), /clear a boundary row and the chat's context
  floor (`chat/slash.ts`), /status a card read from the chat and kept by nothing, /usage the person's one-row
  preference (`person/preferences.ts`), /activity and /latest the page alone (P2 deltas 8 to 14). Rejected: storing
  each command as a message pair as Muse does (a bubble the person did not need and a row the agent must skip), and
  running /compact as a model turn (a reply written only to say it compacted).
- 2026-12-10 G-02's /clear moves a floor and deletes nothing: the live transcript, a later compaction and the summary
  start at the boundary row; the thread draws every message no compaction folded, and the agent reads them with
  `chat_history` (deferred namespace `chat`, owner turns only). Rejected: marking the earlier rows compacted (the thread
  would lose them on reload, as a compaction's do).
- 2026-12-10 P2 holds compacted messages out of the thread whenever the page draws it from history (a reload, a
  reconnect, focus) and out of `chat_history` (delta 9), though Muse keeps drawing them and its agent reads them back
  (P2's UAT, slash steps 5 and 9): `ChatStore.history` serves the thread, F2's search and the agent alike, and T-P2-18's
  frozen grader counts the thread without them. /clear's note now says the messages above "stay stored" (it said "stay
  in this chat"), and /compact's sentence says the messages before the person's last one leave the view at the next
  redraw (it said every message above stays), so neither promises what fletch does not draw. Reopen if a person misses a
  compacted message; it is a gate change.
- 2026-12-10 P2's thread is a region named "Chat messages" with no live role, where Muse's is a live log: fletch
  redraws the thread from history on a reload, a reconnect and focus, and a live log would read every redraw out as
  new messages. Rejected: `role="log"`, until new replies are announced apart from redraws. The UAT tests find the
  thread by either role.
- 2026-12-10 P2 holds the reply drawn whole when its step ends (F45, delta 2) though Muse now draws it as it is
  written (P2's UAT, step 1): streaming would need commentary retracted from the page once a call follows. Reopen if
  a person finds long replies slow to appear.
- 2026-12-10 P2 holds the status line worded by tool from the page's table (delta 6) though Muse's words are now
  specific to the task ("Searching Wikipedia", P2's UAT, steps 1 and 2): task words would need a model call per step
  and could carry the model's text into a line B-P2-04 keeps the runtime's.
- 2026-12-10 A bare URL in a reply is now an anchor to itself (P2 delta 5, P2's UAT step 1b), where it was plain text;
  Muse unfurls it into a card, which fletch does not adopt.
- 2026-12-09 P4 work item 5 is split in two PRs: apps with declared actions and their store first (T-P4-12, T-P4-09),
  then inspection against a copy and refresh schedules as P7 jobs (T-P4-13, T-P4-20). The store's shape is D-0037.
  Rejected: one PR for all four (each half needs its own harness).
- 2026-12-09 Inspection (T-P4-13) and refresh schedules (T-P4-20) land as separate PRs after apps: a refresh schedule
  needs a job step that calls an app's action, which inspection does not. A refresh job is registered off and turned on
  from its `jobs_enable` card, as every job the agent registers is (P7).
- 2026-12-09 An app's refresh schedule (T-P4-20) is a P7 job whose one step, `artifact_refresh`, calls the app's
  declared `refresh` action on the owner's Person as actor `job`; it runs no model and says nothing in the chat. A body
  can never name that step: only `artifact_create` registers one, off, and the person turns it on from its
  `jobs_enable` card. An app with a schedule must declare a writing `refresh` action, or its build saves nothing.
  Rejected: a model step that rebuilds the page each morning (a build per run, and a new version each day).
- 2026-12-09 Deleting an artifact (T-P4-16) marks its record `removed_at` and leaves its versions, store, call records
  and schedule rows keyed to it, so the trash needs no table of its own and a restore clears one column. The delete
  ends its public links and turns its refresh jobs off; a restore brings the jobs back off, to be turned on from their
  cards, since a schedule runs only on the person's decision. Rejected: a separate artifact trash table (a copy of
  rows that already say which artifact they are), and re-enabling the jobs on restore without a card.
- 2026-12-09 A purged artifact (T-P4-17) keeps a tombstone `artifacts` row (id, owner, slug, kind, times, `purged_at`,
  name blanked) so its old card and address say "deleted" rather than "not in your Library"; nothing of its content
  stays. Emptying the Library's trash empties artifacts too, as D-0028 has one trash. The 30-day purge is journaled as
  the agent's, as a file's cap drop is. A purge clears the artifact's chats before its refresh jobs, and waits for a
  build's end notice still on its way: a chat or a job it cannot reach leaves the artifact restorable in the trash, with
  its schedules, and the next empty or sweep tries again. When the chats are cleared and a job then will not go, the
  restorable artifact's cards there already say it was deleted, and bringing it back does not relabel them; the purge
  that follows clears them anyway. The tombstone's slug is an unkeyed hash of the id and the old
  slug, so whoever holds the rows can confirm a guessed name, though no store holds it. A chat whose share cards the
  purge cleared keeps the same kind of hash of the old slug alone (`chat_meta`), so a share card that lands after the
  purge is cleared too; a card of the page brought back and noted live again drops it. Rejected: deleting the row (the
  address could not tell deleted from unknown), and a keyed hash (a per-person key to keep for a one-line row).
- 2026-12-10 A refresh runs under its job's purpose, so it has a P7 job's reach: a GET or HEAD to any public host with
  no credential (`publicHostFor`), and never a `cred://` reference or a surrogate. An action the person or the agent
  calls keeps the narrower reach of every caller, the Vault's public list. The refresh job's card says it may read
  public web pages. Rejected: a refresh with no network (a tide table could never refresh), and a host list the app
  declares (whether an app may declare its own reads is Kyle's, `docs/loop/KYLE.md`).
- 2026-12-11 P6's UAT: Muse now says it saved a fact told in passing ("Noted and saved"), uncited, so B-P6-05 is
  corrected and delta 1 narrows to the citation; in the chat where a fact was said Muse's recall was uncited
  (by its account after a memory search), and fletch holds its line that a person or past fact is searched and cited every time (B-P6-03). The
  frozen UAT test records, and does not assert, that no forget control or tool exists, so the forget gap can land
  without a gate change. Muse's forget was not played (Kyle's rule; it resets the feed). Rejected: asserting today's
  missing forget in the frozen test, which would make closing the gap a gate change.
- 2026-12-11 P7 delta 8: a job the agent registers stays off until the person decides its one card, and a change in
  place asks again, where Muse sets a one-shot in one turn (UAT of 2026-12-11). Nothing runs later on the model's word
  alone. Reopen if Muse's one-turn set is wanted: `jobs_create` registering on for the owner's own chat, and T-P7-01's
  frozen card grader is then a gate change.
- 2026-12-11 P7 delta 9: Upcoming keeps cadence headings (Reminders, Daily, Weekly, then Off), where Muse's panel now
  lists tasks with their cadence word. T-P7-14's frozen grader holds the headings; the difference is wording and
  placement. Reopen with that grader's gate change.
- 2026-12-11 An open job dialog reads its job again when that job's notice reaches the chat, so a run started with Run
  now is never left saying "running" after its result has landed. Rejected: polling the job route while the dialog is
  open (a read per second for a run that may take minutes).
- 2026-12-11 P17 keeps a closing entry by the person when they tick a goal or item, though Muse's tick of 2026-12-11
  recorded none: the timeline then says when and by whom the record was completed (P17 delta 9, B-P17-11, the UAT
  packet `docs/plan-v2/uat/P17-goals.md`). Rejected: dropping the entry to match Muse (T-P17-08 grades it, so that is a
  gate change). Reopen if Muse brings the entry back or a person finds the extra row confusing.
- 2026-12-11 A task stopped from its drawer after its turn ended, with its delegation still out, is said on the open
  thread at once: the Chat sends `turn_stopped` with the stopped entry, as a Stop during the turn does. The page draws
  the entry, and stops showing working only when that turn is the one it follows, so a turn running beside it keeps
  its spinner and reply. Rejected: drawing it only after a reload (the P3 UAT's step 3 showed a Stop that seemed to do
  nothing), and a frame of its own (one kind of stopped entry, one frame).
- 2026-12-11 P6's forget reaches the person (D-0043): the owner's signed-in memory page, under the MEMORY card, lists
  their own daily lines with citations and forgets one by a plan that says what goes, then Forget it; the chat still
  has no forget tool, so T-P6-07 and the gate are untouched. This supersedes F27's "no owner confirm route" (log
  2026-10-30). Rejected: a chat forget tool with a card (a model's call would confirm it), forget by search phrase.
- 2026-12-11 P4's UAT: Muse's phase words are new ("Creating page", "Writing page"), and it lists an app's actions with a
  new `artifact.list_actions`; fletch keeps its own phase words and `artifact_status`'s actions line (B-P4-04, B-P4-12
  evidence corrected). Asked to look and change nothing, Muse read the app's data through its declared read action,
  which records a call; fletch holds `artifact_inspect` against a copy, which records none (delta 11, B-P4-13). Muse's
  stopped first build leaves a record that does not say it was stopped; fletch holds its record that says so and how to
  finish it (delta 13, B-P4-14). No task changes. Rejected: adopting the read-action look (a look would then add call
  records to the person's app) and the silent record (the agent would guess why a page is empty).
- 2026-12-11 P14's B-P14-04 corrected by its UAT: Muse's draft to a third party now names itself as the person's
  assistant and gives the third party no pronoun, where October's went out in the person's name. fletch already writes
  as the person's agent (delta 1), so no task changes; fletch keeps "name or they" where Muse uses the name alone, a
  named difference in the packet. Rejected: dropping "they" (a long note naming Pat in every sentence reads worse).
- 2026-12-11 P10's UAT: asked to do what a page says, Muse now follows the page's link itself, and its social read no
  longer says which networks it left out. fletch holds both clauses as written (P10 delta 12, B-P10-06 and B-P10-15): a
  page's link is offered, never followed on its say-so, and a social read, once there is one, names what it did not
  cover. No task changes. Rejected: adopting either (a page would steer the agent's next read; a partial read would
  pass for all of social media).
- 2026-12-11, P16 UAT: Muse now refuses terms and cookie banners in words, so B-P16-08's evidence is corrected (fletch's no-click guard is unchanged); Muse's background note-taker writing daily-note lines about research is a named difference, not adopted: fletch writes memory only when asked by name (delta 4). No task changes.
- 2026-12-11, the scorecard: `docs/plan-v2/SCORECARD.md` gains a hand-kept Current levels table, one row per cluster naming its level, PRs, packet and what level 3 waits on, updated in the PR that moves a level; the frozen rows stay below as history. A stopgap beside D-0033's "no ledgers": each row states a level that the contract's own Scorecard row and packet back, and the table goes when the generated scorecard exists. Rejected: leaving the file frozen (every row read below level 3 after twelve locks), and a record superseding D-0033 (this does not reopen ledgers for anything else).
- 2026-12-11, P20 UAT: Muse now describes `idea.share` as publishing an idea to any signed-in Muse user with the link, where S-P20-01 found it absent from the catalog; fletch keeps `HOST_IDEA_SHARE_UNAVAILABLE` (P20 delta 9, KYLE.md item 4). Muse also names a fourth idea rating, value; fletch keeps relevance, novelty and feasibility (delta 4). No clause or task changes.
- 2026-12-19, the UAT packets' waivers: fletch keeps six things it does on purpose where Muse differs, each listed for
  Kyle to accept or reverse in `docs/loop/KYLE.md`. P1's hover row adds Copy response (a reply is copied whole, with no
  selection to drag). P4's card menu adds Rename (a name is the person's, and a build's guess is often wrong). P7 says
  every time in the job's zone (Muse mixed two zones on one screen) and adds Turn off and Turn on (a job can pause
  without being deleted). P9's agent may propose a host on a card the person decides (B-P9-05: only the person binds
  it). P13's read-aloud item names its length and voice (the person can tell two readings apart). P18 draws the apps
  and the person's own mail addresses in one Messaging channels pane (the agent has no mail settings of its own, delta
  6 and D-0040). No task changes. Rejected: matching Muse on each (each takes away something a person uses, or splits
  one setting across two pages).
- 2026-12-20, P21 UAT: its Muse side reuses P11's and P13's captures of 2026-12-11 (a sent file, a staged tile with
  its remove control, a numbered and a bulleted reply), since they show the same surfaces and no orb with a Muse
  sign-in was free; a sent image's spinner and the view after a reload rest on Kyle's report of 2026-12-14, as the
  contract's evidence already does. T-P21-05 grades the real model's reply as the shipped renderer draws it
  (`MARKDOWN_SCRIPT` over plain objects), not by matching its raw marks. Rejected: a new Muse session (no sign-in here),
  and grading the raw text (it would pass a reply the page draws wrong, such as five one-item lists).
- 2026-12-20, staging's paid features: asked in KYLE.md whether staging should turn on the Worker Loader and Images
  (D-0021) so P4's app-building case can pass there, Kyle answered, in his words, "Turn them on". The staging deploy
  now runs `pnpm preview staging deploy --paid --render`, so staging builds apps that save and T-P4-01 can pass on
  its build. The cost is Worker Loader and Images use on staging. Rejected: keeping staging on the free bindings
  (P4 could never lock there).
- 2026-12-20, Code Mode on staging: the same Worker Loader also turns on chat's Code Mode, where model-written code
  can reach the web with the owner's saved connector sign-ins, which "Turn them on" did not cover. Asked "Should Code
  Mode run on fletch staging, using your connector credentials?", Kyle answered, in his words, "Turn Code Mode on"
  (4:14 PM ET). Staging's `--paid` deploy therefore carries Code Mode as well as apps, with no staging-only switch.
  Rejected: keeping Code Mode refused on staging while apps use the loader.
- 2026-12-21, chat reasons at `high`: Kyle found chat on staging fast but shallow. Asked "Should the orb turn chat's
  reasoning up to high and bring you search provider options?", he answered, in his words, "Yes, both". Chat now sends
  `reasoning_effort: high` (`REASONING_EFFORT` in `packages/agent/src/model/routes.ts`), to Muse Ember and, on a deploy
  with `CHAT_PROVIDER=workers-ai`, to DeepSeek V4.1 Flash, whose default it is. Its first-token bound rises from 45 s
  to 80 s, since Ember streams no reasoning: on fletch's own chat prefix (48 calls) `high` took first tokens of 0.8 s
  to 17.2 s at 260 to 330 tokens a second, so reasoning to the 16,384-token output ceiling can take about 63 s. Two
  first-token windows stay inside the 180 s call bound, which also covers the retry, so a model that never starts
  fails as `MODEL_FIRST_TOKEN_TIMEOUT` twice. `high` used about 1.7 times `low`'s output tokens and looked before it
  answered (memory before a plan, `tool_search` for news, where `low` twice answered news from its own knowledge); at
  Ember's $0.35 per million output tokens that is well under a cent a turn. Rejected: `max`, the model's default,
  unmeasured here; keeping `low`; 90 s, which leaves a retry less than its own first-token window.
- 2026-12-21, the watcher says whether it runs main's code: #358 merged on Dec 20 but fletch-ops kept its older
  `twin.mjs` for a day, and every refresh failed with nothing naming why. `scripts/ops-watcher/code.mjs` holds a
  fingerprint of the watcher's folder (its test fails when it is stale); the watcher reads main's copy from GitHub
  with no token, shows `watcher` on `/status` and warns `watcher_behind` after 30 minutes, which ops-verdict files.
  Rejected: the watcher redeploying itself, which needs a token over its own Worker, wider than any it holds; and
  ops-verdict reading the live Worker's code, which needs a Cloudflare secret in GitHub.
- 2026-12-21, Brave Search for search and places: asked "Which web search provider should fletch use, with your own
  key?", with Brave Search and Perplexity Search as the options, Kyle answered, in his words, "Brave Search". D-0029
  is accepted with Brave: `web_search` and `places_search` run on the person's own `cred://brave` key, bound to
  `api.search.brave.com` and placed in Brave's own header, and refuse by `HOST_SEARCH_UNAVAILABLE` and
  `HOST_PLACES_UNAVAILABLE` without one. Brave's terms allow only transient storage of results, so a chat keeps a stub
  of each result and, after its turn, only the addresses the reply cited. Rejected: Perplexity Search (no places),
  and keeping full results in the transcript (Brave's terms).
- 2026-12-22 T-P10-11 (an image asked for on a deploy that cannot generate one) moves from tier 2 to tier 1 as the
  no-binding form: a slot's deploy binds `AI` and draws the picture since D-0029 (T-P10-18 grades that), and no test-host
  op can unbind it, so the refusal is graded on every pull request under the scripted fake, whose world binds no AI,
  and on no slot. Its graders are unchanged; its hash is new (`5957dfb6e8bb`). Rejected: retiring it (the refusal's
  words would go ungraded) and a test-host switch that hides the binding from one chat (a world no deploy has).
- 2026-12-26, the coding runner connector (`packages/agent/src/connectors/runner.ts`): `runner_start` and `runner_reply`
  are actions (`runner.start`, `runner.reply`) held for the owner's card with the gate's usual choices, so a 30-day or
  standing grant is the owner's own pick; `runner_read` is an observation. Without a `cred://runner` that may POST to
  runner.qyvr.dev a start or reply is refused `RUNNER_NOT_CONNECTED` with the key form's link before any card. A reply's
  runner `messageID` is the tool call's id, so a retried POST is stored once. Rejected: a `runner` `HostFeature` (a
  published contract, Kyle's list item 3; GitHub's missing token is not one either), and fresh-card kinds (every start
  asking forever, which the owner can already choose by never picking a lasting grant).
- 2026-12-26, `runner_start` names the repository (qyvr-node PR #7): an optional `repository`, owner/repo or its
  github.com address, sent to the runner as owner/repo and shown on the card; one the runner would refuse is refused
  `RUNNER_REPOSITORY_INVALID` before any card. A start is not idempotent at the runner, so the tool's description tells
  the model never to start the same task twice; the card already runs it at most once. Rejected: sending `agentMode`
  or `project` (the runner picks Claude Code and finds the project from the repository).
- 2027-01-01, D-0052: fletch's checks leave Amp. A commit's `Thread:` trailer and a check's `Checker:` line may name a
  Duet thread by its root `cmsg_` id as well as an Amp thread (not a Claude session id, which could not be tied to
  its thread); Kyle's notice names a Duet checker by its id. The change to the check merges once by Kyle's bypass, since main's check reads only Amp ids.
