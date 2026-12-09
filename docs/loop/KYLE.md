# What only Kyle does

Everything not on this list is the agents' to decide, do, prove and ship. Kyle can redirect anything, any time, with
one message; nothing waits for that.

## The list

1. **Money:** the Amp spend limit, the Workers AI spend cap, container spend, any purchase or booking made on a
   user's behalf.
2. **Credentials, accounts and repository settings:** GitHub access for Amp, repository secrets, Cloudflare token
   scopes, the throwaway Muse account and its sign-in in an orb browser profile, the main branch ruleset, auto-merge,
   `NPM_TOKEN`.
3. **Published contracts:** the first npm publish of `@qyvr/host` or `@qyvr/host-cloudflare`, and any new or changed
   `HostFeature` or public API in them.
4. **Outside reach:** anything that messages, books, buys, shares or publishes to real people, public feeds included.
5. **Private data leaving:** Muse-derived captures or Kyle's own data anywhere public.
6. **Gate changes:** the `gate-change` label on a PR that `scripts/gate-guard.mjs` holds.

Code that needs one of these ships anyway, behind its `HOST_<FEATURE>_UNAVAILABLE` refusal (D-0001), and the item is
listed below.

## Waiting now

Newest first. One line each: what, why it is Kyle's, and what it unblocks. Delete a line when it is done.

- **Allow `pull_request_target` for gate-guard** (repository settings): since 2026-12-02 GitHub blocks that event on public
  repositories unless an Actions policy allows it, so `gate-guard` fails to start on every PR. In Settings > Actions >
  Policies, add a policy scoped to `.github/workflows/gate-guard.yml` that permits `pull_request_target`. Do this before
  making `gate-guard` a required check.
- **Main ruleset and auto-merge** (repository settings): require a PR, the `ci` and `gate-guard` checks, up-to-date
  branches, no direct or force pushes; turn on auto-merge. Unblocks merging without anyone watching.
- **Amp access** (account, money): GitHub access in Amp, ideally through an Amp service account rather than Kyle's
  identity, and a daily spend limit. Unblocks orbs that push branches.
- **Throwaway Muse account** (account): signed in to a Chrome profile in an orb. Unblocks interrogation in the cloud,
  starting with P4.
- **Private evidence store** (credential): a bucket or private repo the orbs can read and write. Unblocks Muse
  comparisons without the Mac.
- **Tier-2 evals in CI** (D-0015; credential, money): the slot token and a Workers AI spend cap as secrets in a
  GitHub Environment limited to protected branches.
- **Containers Write on the deploy token** (credential, money): staging has failed to deploy since 2026-11-09 without
  it, and the renderer's tier 2 waits on it (D-0031). It starts container spend on every staging deploy.
- **Product doors held behind refusals:** P8 rooms with outsiders (D-0025, four doors); P13 speech, door 1 a `speech`
  `HostFeature` and door 2 Workers AI spend (D-0026; door 3, a public feed, stays closed); P16 real purchases and
  bookings (D-0027, flag-only until then); image generation and the owner-connected search and places (D-0029, a
  `HostFeature` and per-call spend); the speech cap's overshoot fix (Q67 in the old ledger, a spend control).
- **Rulings recorded on your word:** D-0016, D-0017, D-0018, D-0025, D-0026 and D-0027 were set accepted by the
  orchestrator on your 2026-11-08 ruling and now say `decider: orchestrator`. Confirm or reverse each.
- **Muse account leftovers** (account): three test items in your own Muse account from October.
