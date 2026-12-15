---
id: D-0049
title: The ops watcher refreshes its signed-in copy itself, on a token of its own that edits the copy and reads staging's Worker, held only as its Worker secret
status: accepted
door: two-way
decided: 2026-12-15
decider: orchestrator
kyle: credential
confirmation: scripts/ops-watcher.test.mjs
revisit-when: the refresh needs a scope beyond Editor on `fletch-uat` and read on `fletch-pv-1`, the watcher gains any other write, or the token's value is found anywhere but the watcher's secrets
---
Ruling: the ops watcher (`fletch-ops`) refreshes the twin `fletch-uat` to the commit staging serves, on a scheduled
check that finds the twin on another commit (`scripts/ops-watcher/refresh.mjs`, wired in `watch.mjs`'s `twinRefresh`),
with an account-owned token `fletch-uat-refresh` that holds Individual Workers Editor on `fletch-uat` and read-only on
`fletch-pv-1`, nothing more, stored only as the watcher's Worker secrets `UAT_REFRESH_TOKEN` and `UAT_REFRESH_ACCOUNT`
— because then the signed-in check and the real reply run on staging's own commit after every deploy with no hand
refresh, and the token's value never leaves Cloudflare — if wrong, delete the token in the Cloudflare dashboard (the
refresh stops at once and `twin_refresh` warns) and delete the two secrets.

## Acceptance

Kyle said yes in two steps, relayed by the orchestrator: on 2026-12-15 at 14:36Z, "Have the orb do it", for a token
that writes the copy; at 15:21Z, "Add the read", for read-only on staging's Worker, held only as the watcher's secret.
Nothing wider is covered. This record carries that yes into the repository.

## What holds it

- **The token's reach is checked before every refresh, for what a read can show.** `reach` in `refresh.mjs` requires
  the token to read what a refresh reads before its first write, the copy, the account's Worker list and staging's
  deployments and code (else `TWIN_TOKEN_SHORT`), and to be refused, with a 401 or
  403, on the watcher's own Worker, the account's R2 and D1, and the account's token list. A read of any of those is
  `TWIN_TOKEN_WIDE`; any other answer (a 5xx, a 429, a 404, no answer) is `TWIN_TOKEN_UNCHECKED`. Each stops the
  refresh before any write. A test opens each of the four paths on its own, and gives each every answer that is not a
  refusal.
- **Read-only on staging is held by how the token is minted, not by the watcher.** No probe tells read from write on
  `fletch-pv-1` without risking a write to staging, and the watcher cannot read its own token's policy without a wider
  scope. So a token with Editor on staging would pass `reach`. The ops orb mints the token with exactly the two
  policies above, reads the stored policy back, and deletes the token if it is anything else, before it writes either
  secret.
- **A refresh only refreshes.** `syncTwin` runs with `refreshOnly`, which refuses a twin that is not there before any
  write, so the watcher never mints the copy's keys or writes its own secrets. Making the copy stays the runbook's
  step 8, by hand.
- **The value is never echoed.** The watcher keeps and shows only codes, commits, times and a line in its own words, cut
  once more of both secrets' values; a test plants both and looks for them on `/status`, in every table and in every
  log line.
- **Spend is D-0047's.** A refresh calls no model. Each new commit on the copy lets the reply check send its turn, and
  D-0047's caps (3 a commit, 6 a UTC day) hold that however many deploys land.

## Not held here

The first refresh on the token (2026-12-15, 16:15Z) measured the two account-level reads. The Worker list, read for
the copy's migration tag, answered the token. The custom-domain list filtered to the copy answered 403
(`TWIN_REFRESH_FAILED`), before any write. Cloudflare's API reference gives the account's Worker domains, and attaching
one, to account-wide Workers permissions only, not to any per-Worker permission. The refusal of the read was seen
live; that the token cannot attach a domain is read from that reference and was not tried.

So the watcher's own refresh no longer reads the custom-domain list (`refreshOnly` in `syncTwin`), and the token stays
as Kyle approved it. What that leaves:

- **Still proven on every refresh:** the copy's workers.dev address is turned off and read back, and the code the copy
  serves is the code staging serves.
- **No longer checked:** that the copy has no custom domain. Before this, staging's commit went onto the copy only
  after that proof. Now only a refresh by hand (runbook step 7) refuses a copy with a custom domain, and with the
  watcher refreshing by itself that run is rare. So a custom domain added to the copy by someone with the account's
  Workers would go unnoticed by anything scheduled, while the watcher keeps loading staging's latest code into the copy
  and `/status` stays green. The copy holds a tenant of its own and no user's data. A token that could make the check
  would read every Worker on the account, which is wider than Kyle's yes; that trade is his (`docs/loop/KYLE.md`).

If the Worker list, or any other read a refresh makes before its first write, is ever refused to the token, the
check before each refresh says so (`TWIN_TOKEN_SHORT`, naming the read), writes nothing and warns; the fix is to drop
that read or to ask Kyle for one more scope, never to widen the token without his yes. The writes ran live on
2026-12-15: the 18:05:56Z refresh brought the copy to staging's commit, and the next check signed in and got its reply
there. If Cloudflare ever refuses an upload, the refresh stops there with the call named, and the same rule holds.
