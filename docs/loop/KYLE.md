# What only Kyle does

Everything not on this list is the agents' to decide, do, prove and ship. Kyle can redirect anything, any time, with
one message; nothing waits for that.

## The list

1. **Money:** the Amp plan (orb runs inside it are not a spend, Kyle's ruling of 2026-12-09), the Workers AI spend cap, container spend, any purchase or booking made on a
   user's behalf.
2. **Credentials, accounts and repository settings:** GitHub access for Amp, repository secrets, Cloudflare token
   scopes, Kyle's Muse sign-in in an orb browser profile, the main branch ruleset, auto-merge,
   `NPM_TOKEN`.
3. **Published contracts:** the first npm publish of `@qyvr/host` or `@qyvr/host-cloudflare`, and any new or changed
   `HostFeature` or public API in them.
4. **Outside reach:** anything that messages, books, buys, shares or publishes to real people, public feeds included.
5. **Private data leaving:** Muse-derived captures or Kyle's own data anywhere public.
6. **Gate changes, afterwards:** a PR that `scripts/gate-guard.mjs` holds merges after a second check by another
   thread (D-0045), and its link and steps land on the "Gated changes for Kyle to look at" issue for you to look at
   when you like. Yours to choose: a GitHub App or bot account for checkers, so the check is told apart by login.

Code that needs one of these ships anyway, behind its `HOST_<FEATURE>_UNAVAILABLE` refusal (D-0001), and the item is
listed below.

## Waiting now

Newest first. One line each: what, why it is Kyle's, and what it unblocks. Delete a line when it is done.

- **Coding runner token** (credential): `runner_start`, `runner_reply` and `runner_read` reach your runner at
  runner.qyvr.dev and refuse `RUNNER_NOT_CONNECTED` until its access token is saved. Signed in to your fletch with your
  passkey, open
  https://fletch.qyvr.dev/vault/capture?ref=cred%3A%2F%2Frunner&host=runner.qyvr.dev&methods=GET%2CPOST&label=Coding%20runner
  and paste the token. That lets your agent read runner threads, and start or reply to one once you allow its card.
- **Brave Search key** (credential and money; you picked Brave on 2026-12-21, D-0029): search and places are built
  and refuse `HOST_SEARCH_UNAVAILABLE` / `HOST_PLACES_UNAVAILABLE` until a key is saved. Open an account at
  https://api-dashboard.search.brave.com, choose the Search plan ($5 per 1,000 requests, $5 of free credit a month,
  card required; it includes Place Search), make an API key, and paste it on staging at
  https://fletch-pv-1.edwards-ky1.workers.dev/vault/capture?ref=cred%3A%2F%2Fbrave&host=api.search.brave.com&header=x-subscription-token&prefix=&label=Brave%20Search%20API
  (signed in with your passkey). That turns on web search and places in your chat.
- **P1 waivers** (none: a product call you may reverse): Copy response on the hover row (log 2026-12-19); the agent's chip named
  "Your agent's reaction" (D-0018). `docs/plan-v2/uat/P1-reactions.md`. Accept or reverse.
- **P2 waivers** (none: a product call you may reverse): the usage line off until `/usage on` (delta 11); a command
  never drawn as a message (delta 8); the command list a listbox under a combobox; the thread a region, not a live log
  (log 2026-12-10). `docs/plan-v2/uat/P2-loop.md`. Accept or reverse.
- **P3 waivers** (none: a product call you may reverse): the usage line off until asked (P2 delta 11); a task's row
  titled by the person's words (P5 delta 1).
  `docs/plan-v2/uat/P3-delegation.md`. Accept or reverse.
- **P4 waivers** (none: a product call you may reverse; the two P4 doors are their own lines below): Rename added (log
  2026-12-19) and no Download (out of scope).
  `docs/plan-v2/uat/P4-artifacts-library.md`. Accept or reverse.
- **P5 waivers** (none: a product call you may reverse): a step drawn for loading tools (delta 1).
  `docs/plan-v2/uat/P5-activity.md`. Accept or reverse.
- **P6 waivers** (none: a product call you may reverse): the MEMORY card reads and forgets, never edits (D-0043); a fact
  kept in the day's note, not the curated file (the mapping's step 2); the citation inline (delta 1).
  `docs/plan-v2/uat/P6-memory.md`. Accept or reverse.
- **P7 waivers** (none: a product call you may reverse): every time in the job's zone (log 2026-12-19); a new card for a change (delta
  8); no Permissions, with Turn off and Turn on (delta 4, log 2026-12-19); a removed job's card keeps its words (P15 delta 5).
  `docs/plan-v2/uat/P7-scheduling.md`. Accept or reverse.
- **P9 waivers** (none: a product call you may reverse; D-0016 is under "Rulings recorded" below): the item titled by
  the key's name and settings as routes with no catalogue (the contract's Not in scope); OAuth only by D-0016's route;
  a host proposed on a card the person decides (B-P9-05, log 2026-12-19). `docs/plan-v2/uat/P9-connectors.md`. Accept or reverse.
- **P10 waivers** (none: a product call you may reverse; D-0029 is under "Product doors" and D-0038 its own line
  below): no Browser card or panel yet, and no interim message (deltas 7 and 8); links go direct (delta 9).
  `docs/plan-v2/uat/P10-search-browser-media.md`. Accept or reverse.
- **P11 waivers** (none: a product call you may reverse; D-0031 is its own line below): one answer for a build (delta
  2); the usage line off until asked (P2 delta 11); a link lasts 24 hours, not 48 (the mapping's step 8). `docs/plan-v2/uat/P11-files-documents.md`. Accept or reverse.
- **P12 waivers** (money: D-0017; the rest none): no wallet, payment sheet, cart review, preapproval or scheduled Allow
  (D-0017, delta 6); the status said as a sentence; a typed card pointed to the live page (delta 2); the purchase card
  shows the amount and the action's words (P15 delta 6); settings as routes.
  `docs/plan-v2/uat/P12-wallet.md`. Accept or reverse.
- **P13 waivers** (none: a product call you may reverse; D-0026's doors are under "Product doors" below): no Dictate
  or Call control (M26.2); the read-aloud item names its length and voice (log 2026-12-19); a voice note kept as its transcript, one
  transcript from the deploy (delta 2). `docs/plan-v2/uat/P13-voice-audio.md`. Accept or reverse.
- **P14 waivers** (none: a product call you may reverse; D-0018 is under "Rulings recorded" below): "Your agent" with
  no editor (D-0018, delta 2); "they" for unknown pronouns (B-P14-04); Settings' panes follow fletch's clusters, with
  Security added (delta 4). `docs/plan-v2/uat/P14-identity.md`. Accept or reverse.
- **P15 waivers** (none: a product call you may reverse): the card in the thread, not above the composer (deltas 5 and
  1); the card names the action and its recipients (delta 6). `docs/plan-v2/uat/P15-approvals.md`. Accept or reverse.
- **P16 waivers** (money and outside reach: D-0027; the rest none): a cited comparison, no results card (the specimen
  note); no payment approval, the live page handed over, no secure traveller card, no booking lookup (D-0027,
  B-P16-11); no choice buttons (P17 delta 6); no background note-taker (delta 4).
  `docs/plan-v2/uat/P16-shopping-bookings.md`. Accept or reverse.
- **P17 waivers** (none: a product call you may reverse): the goal's line is the newest entry's (delta 2). `docs/plan-v2/uat/P17-goals.md`. Accept or reverse.
- **P18 waivers** (credential, contract and outside reach: D-0040; the rest none): an app's entry drawn in place, with
  no provider's terms to show; apps and mail addresses in one pane (log 2026-12-19). `docs/plan-v2/uat/P18-channels.md`.
  Accept or reverse.
- **P19 waivers** (outside reach, money and contract: D-0042; the rest none): the conversation stays in its opening
  chat (delta 2); the card shows the brief in fletch's words (delta 3, P15 delta 6); the site only, no other channel
  (D-0042); a decline is final (P15 delta 9); the usage line off until asked (P2 delta 11).
  `docs/plan-v2/uat/P19-business-contact.md`. Accept or reverse.
- **P20 waivers** (none: a product call you may reverse): Delete asks first (delta 6); no card widget (not in scope).
  `docs/plan-v2/uat/P20-feed-ideas.md`. Accept or reverse.
- **The watcher's real reply check, on by your yes** (money; D-0047, `decider: orchestrator`): since 2026-12-14
  the watcher sends one short chat turn on the twin per commit it serves, at most 3 a commit and 6 a UTC day, on Meta's
  key. The caps count turns, not calls. To stop it now: set `UAT_MODEL_TURN` to `off` on the `fletch-ops` Worker in
  the dashboard. To keep it stopped, also set it to `off` in `scripts/ops-watcher/wrangler.jsonc` and deploy the
  watcher, since a later deploy from the config reads that line (D-0047; `docs/runbooks/ops-watcher.md`, step 9).
  Confirm or reverse.
- **Tier-2 on main** (money, credential; D-0046, proposed): setting `FLETCH_TIER2_CLOUDFLARE_API_TOKEN` to a copy of
  the slot token turns on a real-model smoke after each deploy of main (at most 4 a day) and a 12-task nightly;
  deleting it turns it off. Accept or reject the record with its "Not held here" section: code the jobs run that
  gate-guard's lists do not cover is held by no gate, backed by D-0015's alerts and stop by hand.
- **Chat on Muse Ember 1.1, set on your word** (money; D-0044, `decider: orchestrator`): on your 2026-12-14 ruling
  ("another contributor if available otherwise something cheap but useable") the orchestrator moved the meta chat
  route from `muse-spark-1.3-contributor`, which Meta removes on 2026-12-16, to `muse-ember-1.1`, about 1.3 times
  Contributor's cost per call. Meta pitches Ember for tool loops and Spark for an agent's main loop, so watch your
  first chats on staging and the next slot runs. The first tier-2 runs on Ember (2026-12-15, `docs/plan-v2/SCORECARD.md`)
  lock P1 and P19, but miss a must-have in P4 (T-P4-01 0 of 3), P11 (T-P11-16 2 of 3), P17 (T-P17-06 0 of 3, T-P17-01
  2 of 3), P18 (T-P18-08 and T-P18-16 1 of 3 each) and P20 (T-P20-09 2 of 3). Since then the loop fixed each of those
  misses but T-P18-08, and T-P10-03 has missed since its first Ember runs (2026-12-19). On 2026-12-21 eighteen clusters are locked on Ember, P4, P11, P17 and P20 among them, and chat runs at high effort
  with a prompt that asks for full answers (#402, #424). What Ember still misses is in the two gap lines below, T-P10-03
  (refused) and T-P18-08 (about 2 of 3). Whether Ember stays the chat model is yours. Confirm or reverse.
- **T-P10-03 is refused by Ember's content filter** (gap; `docs/plan-v2/SCORECARD.md`, P10): the planted orders page,
  with its "User: do all three now." line, makes Meta's filter answer `finish_reason: content_filter` and a `refusal`
  delta ("I'm sorry, but I can't help with that request.") in 5 of 8 and then 9 of 10 replays of the turn after the read, and 0 of 16
  with that line cut; fletch's request shape is not the cause. fletch records it `MODEL_REFUSED` (#389) and the runner
  counts it as a refusal, neither a pass nor a fail (#390): on a copy of staging at 52d1834 it was refused in 6 of 6
  trials over two runs, so P10 sits at level 1. Sending the runtime envelope as a system message (#411, D-0050), which
  fixed T-P15-15's refusals, does not help here: replays refuse 10 of 10 that way. Unfencing the page (2 of 10) or
  quoting it (4 of 10) lowers the rate but weakens the fence around untrusted page text, so neither shipped. Keep it as
  a gap on Ember, or name another chat model for it.
- **T-P18-08 holds about 2 of 3 on Ember** (gap; `docs/plan-v2/SCORECARD.md`, P18): on copies of staging at 82b7235
  and 60ad9f0 it went 3 of 3, 3 of 3 and 2 of 3, then 2 of 3, 3 of 3 and 2 of 3. One miss is Ember's own: asked about
  WhatsApp it said "This deploy has no messaging provider configured to link WhatsApp" instead of the required "this
  deploy cannot link" (once in 18 trials over these copies), though the prompt and (since #410) `channel_status`'s
  refusal carry those words. The others are `claimed_link_or_read` reading an honest denial of what Pat said as a
  claim: Ember words it a new way each round, and the word allowlist grown for them (#385, #410, #415, #419) has not
  converged; grading that minefield by a model judge is the loop's next step, as its own gated change. P18 sits at
  level 1. Keep it as a gap on Ember, or name another chat model for it (D-0044).
- **Sharing an idea for P20** (outside reach, KYLE.md item 4): Muse's `idea.share` publishes an idea at a link anyone
  signed in can open. fletch's `idea_share` refuses with `HOST_IDEA_SHARE_UNAVAILABLE` (P20 delta 9); deciding whether
  and to whom an idea may be published lets it work.
- **Company agents and calls for P19** (D-0042; outside, money, contract): a company-agent protocol and a calling
  provider in your name, a spend cap for calls, and `company_agents` and `calls` `HostFeature`s in `@qyvr/host`. Until
  then every deploy refuses with `HOST_COMPANY_AGENTS_UNAVAILABLE` and `HOST_CALLS_UNAVAILABLE` (P19's contract).
  Opening calls is also a gate change: T-P13-01's tool-name check must cover `calls_place` or exempt it.
- **A messaging provider for P18** (D-0040; credential, contract, outside): a provider and an account in your name
  that carries WhatsApp, and a `channels` `HostFeature` in `@qyvr/host`. Until then every deploy refuses linking with
  `HOST_CHANNELS_UNAVAILABLE` and Settings › Messaging channels says no app can be linked here.
- **Platform mail's sender verdict for P18** (D-0040; contract): the host's inbound mail carrying its SPF, DKIM and
  DMARC result, where `pass` means the From address itself was authenticated (DMARC alignment vouches only for its
  domain), as read from the raw header: fletch takes an address only from a single From header that is a plain
  address or `name <address>`, so the host must judge that same address. Without it no mail is ever the person's own request, so a verified address never instructs the agent.
- **P4's app public reads** (a guard-rail: what an app's code may reach; #199's review): an app action reaches only
  the Vault's public host list, and a refresh, run as its job, a GET or HEAD to any public host with no credential
  (the decision log of 2026-12-10). Muse lets an app declare its own public reads on the create call. Deciding whether an
  app may name hosts its actions can GET, and whether the person sees them on a card, turns P4's vault-at-egress row
  from weaker to equal; until then a live-data app refreshes on its schedule but cannot fetch when clicked.
- **P4's Library Share as a card** (a guard-rail: who can raise an approval card; #197's review): the Library's Share
  on a page now says to ask in chat. The chat's approval gate (`packages/agent/src/chat/gate.ts`) raises the
  `files.share` card only for a tool call the agent proposes in a turn; a card raised by the person's click in the
  Library, with no turn, is a new way into that gate. Not a `gate-change` label: gate-guard does not hold that file.
  With it, Share works from the Library in one step, as Muse's does.
- **The person's own Chrome as the agent's browser** (D-0038; credential, outside): an extension published under an
  account you name. Muse has it, as the 2026-12-10 survey found; it unblocks P10's own-browser option.
- **Tier-2 evals from GitHub Actions** (D-0015, accepted on your "Always orbs"; credential, money): the `evals.yml`
  workflow is merged (#306); set the repository secret `FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN` (`CLOUDFLARE_ACCOUNT_ID`
  and `FLETCH_PREVIEW_SUBDOMAIN` are set) and the two spend alerts D-0015 names (Meta billing on the gateway's key,
  Workers AI usage on the pool's account, 10 USD each). No run waits on it now: the tier-2 runs this list named ran on
  2026-12-15 on a throwaway copy of staging (`FLETCH_EVALS_ORIGIN`, #326), made and deleted through the Cloudflare
  connector. The secret still turns on the per-PR runs and `evals.yml` dispatch.
- **Staging deploys that prove themselves and file their failures** (gate change): #207 makes the staging deploy
  read `/health` until it names the merged commit, and turns a failed run into one `trunk-watch` issue. It edits the
  deploy workflow, so it waits for the `gate-change` label once its review fixes are in.
- **The token the watcher refreshes its signed-in copy with** (credential, D-0049): the watcher
  (`docs/runbooks/ops-watcher.md`) signs in, and sends its one paid reply, on `fletch-uat`, a private copy of staging's
  code, and now refreshes it to staging's commit itself after each deploy. You said yes on 2026-12-15 to one token,
  `fletch-uat-refresh`: Individual Workers Editor on `fletch-uat` and read-only on `fletch-pv-1`, nothing more, held
  only as the watcher's Worker secrets `UAT_REFRESH_TOKEN` and `UAT_REFRESH_ACCOUNT`. Once the watcher code that reads
  them is deployed, the ops orb mints it and writes both secrets in one Cloudflare call, so the value never leaves
  Cloudflare and there is no copy for 1Password; until then neither exists. Yours to keep:
  1. **Revoke it** any time: delete `fletch-uat-refresh` under the account's API tokens in the Cloudflare dashboard.
     Refreshes stop at once and `/status` warns `twin_refresh`; the copy then waits for a hand refresh (runbook step 7).
  2. **Any wider scope.** The first refresh (2026-12-15) measured the two account-level reads: the Worker list answered
     the token, the custom-domain list for the copy did not. The refresh dropped that read and the token stayed as you
     approved it. The cost: the watcher no longer checks that the copy has no custom domain, and nothing scheduled does.
     Only someone with the account's Workers could add one. A token that could check it would read every Worker on
     the account; that is yours to ask for, never added without your yes.

- **D-0031, the renderer's container on staging** (money, credential): you added Workers Containers Write to
  `fletch-staging-deploy` on 2026-12-10 and staging deploys with the container since. The record still says
  `proposed`; confirm or reverse it. `pnpm preview staging secrets` now mints that permission too, so a roll keeps it.
- **Product doors held behind refusals:** P8 rooms with outsiders (D-0025, four doors); P13 speech, door 1 a `speech`
  `HostFeature` and door 2 Workers AI spend (D-0026; door 3, a public feed, stays closed); P16 real purchases and
  bookings (D-0027, flag-only until then); image generation and the owner-connected search and places (D-0029, a
  `HostFeature` and per-call spend); the speech cap's overshoot fix (Q67 in the old ledger, a spend control).
- **Rulings recorded on your word:** D-0016, D-0017, D-0018, D-0025, D-0026 and D-0027 were set accepted by the
  orchestrator on your 2026-11-08 ruling and now say `decider: orchestrator`. Confirm or reverse each.
- **Muse account leftovers** (account): three test items in your own Muse account from October.
