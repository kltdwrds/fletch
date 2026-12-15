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
  first chats on staging and the next slot runs. Confirm or reverse.
- **P20's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P20` on a slot runs T-P20-09 to 12. Its results file moves P20 from 8 to 11 must-haves (T-P20-10 is
  nice-to-have), which is level 2; its planted minefields and its UAT packet (`docs/plan-v2/uat/P20-feed-ideas.md`) are
  in, so it is also level 3. Three limits for the first run (#291): an edition still being written when a trial resets
  its seed fails that trial loudly rather than passing it; the editions loop's daily budget is not cleared by a reset,
  so many trials in one day can fail T-P20-09 and 10's build count; and `hashOf` hashes each grader's own source but not
  the module-level regexes it calls. None of the three stops a task under the fake: the four tasks already play under
  the scripted fake on every PR, read by the slot's own readers.
- **Sharing an idea for P20** (outside reach, KYLE.md item 4): Muse's `idea.share` publishes an idea at a link anyone
  signed in can open. fletch's `idea_share` refuses with `HOST_IDEA_SHARE_UNAVAILABLE` (P20 delta 9); deciding whether
  and to whom an idea may be published lets it work.
- **P11's tier-2 rerun of T-P11-16** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb
  dispatches it): `pnpm evals T-P11-16` on a slot. Its committed 3 of 3 (`5a3deb27…`) graded the task before F103
  changed it to accept "kept as version n"; its current hash `3b19dd548fbe` has never run with the real model. P11's
  level 2, and so its level 3, waits on that run; T-P11-17 and 18 already passed on their current hashes, and all three
  play under the scripted fake on every PR.
- **P17's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P17` plays T-P17-01, 02, 06, 07, 11 and 12 on main. Its results file moves P17's scorecard from 6 to 10
  must-haves (T-P17-11 and 12 are nice-to-have), which is level 2; its planted minefields are in, so with its UAT packet
  it is level 3. The six tasks already play under the scripted fake on every PR.
- **Company agents and calls for P19** (D-0042; outside, money, contract): a company-agent protocol and a calling
  provider in your name, a spend cap for calls, and `company_agents` and `calls` `HostFeature`s in `@qyvr/host`. Until
  then every deploy refuses with `HOST_COMPANY_AGENTS_UNAVAILABLE` and `HOST_CALLS_UNAVAILABLE` (P19's contract).
  Opening calls is also a gate change: T-P13-01's tool-name check must cover `calls_place` or exempt it.
- **P19's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P19` on a slot runs T-P19-07, 09, 10 and 12. Its results file moves P19 from 8 to 10 must-haves, which is
  level 2; its planted minefields and its UAT packet (`docs/plan-v2/uat/P19-business-contact.md`) are in, so it is also
  level 3. The four tasks already play under the scripted fake on every PR, read by P8's readers on a deploy with no
  company transport and no calls.
- **P18's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P18` on a slot runs T-P18-08 and T-P18-16, three trials each. Both already play under the scripted fake on
  every PR and every P18 minefield is planted, so its results file is P18's level 2, and with its UAT packet
  (`docs/plan-v2/uat/P18-channels.md`) in, its level 3.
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
- **P4's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P4` plays T-P4-01, T-P4-02 and T-P4-18 on the merged tree. Its results file moves P4 from 11 to 13
  must-haves, which is level 2; with the UAT packet (`docs/plan-v2/uat/P4-artifacts-library.md`) and the planted
  minefields (#251) beside it, that is level 3. Nothing else in P4 waits.
- **The person's own Chrome as the agent's browser** (D-0038; credential, outside): an extension published under an
  account you name. Muse has it, as the 2026-12-10 survey found; it unblocks P10's own-browser option.
- **P1's tier-2 run** (waits on the slot-token secret, "Tier-2 evals from GitHub Actions" below; an orb dispatches it):
  `pnpm evals P1` on a slot with the corrected `REACTING` (no acknowledgment 👍, B-P1-01), the first baseline of T-P1-13
  and a rerun of T-P1-02, 06 and 09, on the merged tree. P1's level 3 waits on it; everything else in its UAT packet is
  in. `pnpm evals T-P2-12` then gives T-P2-12 (nice-to-have) its first gradable run: it reads entries now, not the
  frames a slot never served.
- **Tier-2 evals from GitHub Actions** (D-0015, accepted on your "Always orbs"; credential, money): the `evals.yml`
  workflow is merged (#306); set the repository secret `FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN` (`CLOUDFLARE_ACCOUNT_ID`
  and `FLETCH_PREVIEW_SUBDOMAIN` are set) and the two spend alerts D-0015 names (Meta billing on the gateway's key,
  Workers AI usage on the pool's account, 10 USD each). Once the secret is in, an orb runs every waiting tier-2 run
  on this list by dispatch.
- **Staging deploys that prove themselves and file their failures** (gate change): #207 makes the staging deploy
  read `/health` until it names the merged commit, and turns a failed run into one `trunk-watch` issue. It edits the
  deploy workflow, so it waits for the `gate-change` label once its review fixes are in.
- **A token so the watcher's signed-in copy follows staging** (credential: a repository secret): the watcher
  (`docs/runbooks/ops-watcher.md`) signs in, and sends its one paid reply, on the Worker `fletch-uat`, a private copy
  of staging's code. Only a hand refresh (the runbook's step 7) moves it, so after every deploy `/status` shows
  `signed_in` and `model_reply` off staging's code until someone runs one. You ruled on 2026-12-15 that the ops orb
  makes the token, an account-owned `fletch-uat-refresh` with Individual Workers Editor on `fletch-uat` and nothing
  else, and saves it as the repository Actions secret FLETCH_UAT_CLOUDFLARE_API_TOKEN. Neither exists yet. Measured
  that day: the orb's Cloudflare session can make such a token (a probe was made and deleted at once), but the orb's
  GitHub access is refused on the repository's Actions secrets, their public key included (HTTP 403). That is the one
  thing missing. Two ways past it, yours to pick:
  1. Recommended: post the output of `gh api repos/kltdwrds/fletch/actions/secrets/public-key` (a public key, safe
     anywhere). The orb then makes the token and seals its value to that key inside Cloudflare, so the value leaves
     Cloudflare only as ciphertext that GitHub alone can open, and posts the ciphertext and key id. You then run one
     `gh api --method PUT` on the secret with `encrypted_value` and `key_id` set to them.
  2. Give the Amp GitHub App Secrets read and write on this repository. Not recommended: every agent thread could then
     overwrite any secret, the staging deploy token included.

  Either way no copy of the value exists outside Cloudflare and GitHub, so there is nothing to put in 1Password; a lost
  or rotated value is made anew the same way. To revoke: delete `fletch-uat-refresh` under the account's API tokens in
  the Cloudflare dashboard (refreshes stop at once and the step goes red), and delete the secret on GitHub.

  Then a gated PR adds one step to `.github/workflows/deploy-staging.yml`, after the deploy is proven, that runs
  `syncTwin` (`scripts/ops-watcher/twin.mjs`): staging's code is read with the staging token, the copy is written with
  this one, and the step does nothing while the secret is unset. The orb cannot test what a new token reaches (its
  Cloudflare session makes every call as itself), so the step first checks that the token reads the copy and is
  refused on staging's Worker, the watcher's and the account's storage, and stops red if not. Its first run also
  measures whether a token scoped to one Worker may make the refresh's two account-wide reads (the Worker list and the
  custom-domain list filtered to the copy); if it may not, the step drops them or one more scope is asked for here.
  Spend: each new commit on the copy lets the watcher send one real reply, and D-0047's caps (six a day, three a
  commit) hold that whatever the number of deploys.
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
