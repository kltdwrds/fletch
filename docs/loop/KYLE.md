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
  first chats on staging and the next slot runs. The first tier-2 runs on Ember (2026-12-15, `docs/plan-v2/SCORECARD.md`)
  lock P1 and P19, but miss a must-have in P4 (T-P4-01 0 of 3), P11 (T-P11-16 2 of 3), P17 (T-P17-06 0 of 3, T-P17-01
  2 of 3), P18 (T-P18-08 and T-P18-16 1 of 3 each) and P20 (T-P20-09 2 of 3), so those five stay at level 1. The
  loop takes each miss as its own work; whether Ember stays the chat model is yours. Confirm or reverse.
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
