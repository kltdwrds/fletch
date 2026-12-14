# Retros: did the work reach staging, and what should the loop change

Every unit of work ends with a retro: what shipped, the proof that it works on staging that anyone can repeat (or
plainly none), what cost time, and what the loop should change. Merged is not proven. The first retro, below, covers
the trunk-watch thread from 2026-12-10 to 2026-12-14. The last section says how each later one is written.

## Trunk watch, Dec 10 to 14: two of eight PRs are proven where they run

Of this thread's eight PRs, three merged and two of those have proof anyone can repeat. Four are held for Kyle's
`gate-change` label, and three of those four exist to prove deploys, so no workflow proves a deploy yet. The ops
watcher does that from outside CI, and it was built by another thread.

| Unit | Shipped | Proof that it works, which anyone can repeat | What went wrong or cost time | What the loop should change |
|---|---|---|---|---|
| Issue #206, deploy-staging red since Nov 9 | Closed Dec 10, once the token had Containers Write | Staging's `/health` named cfefd1a at 05:07Z, read by the orchestrator: this thread had no route to staging | A month red before anyone filed it | Fixed since: the watcher's `deploy_late` alert |
| PR #216, staging keeps its tail consumer | Merged Dec 10 (a587d10) | The next push deploy kept the consumer with no hand fix; `/status` shows `tail.last_event_at` current on every check | The first push deploy after the watcher went live dropped its failure feed | A deploy config needs a test of what a deploy keeps, not only what it sets |
| PR #213, `pnpm smoke` | Merged Dec 11 (d54709f) | It runs on any checkout: 39 of 39 steps on Dec 14. 11 product PRs since have pasted its pass line | Four independent reviews, each finding a hang or a false pass in the stop path | Prove the exit-code and stop contract with a fake child before building the walk |
| PR #295, smoke exit codes | Open, CI green | Tests only. It touches no deploy | A review found a timeout read as "broken": the opposite of the PR's claim | Test the cause boundary from both sides, not only the case named |
| PR #224, dependency floors | Merged Dec 11 (cd3e739) | `pnpm audit` on main: 50 advisories to 0. Smoke passed on the new local runtime. Staging served cd3e739 green | **None for the upgraded MCP client on staging**: no check calls a connector there | A dependency PR names the staging path that exercises what it moved, or says none does |
| PR #207, deploy-staging proves `/health` | Open, gated since Dec 10 | None: it cannot run until labelled | Two review rounds while it waits | Smallest possible gated diff (below) |
| PR #209, tier 2 on CI | Open, gated, behind main | None. It also needs the slot token, which is Kyle's to add | Spend with no automatic cap; parked behind two of Kyle's actions | Park it in Kyle's list with the cost stated, and stop revising it |
| PR #222, ops verdict to issues | Open, gated | Its rules ran every 30 minutes from this thread, Dec 10 to 14, and never met an alert to file: **its filing path has never fired for real** | Two review rounds. The interim check replayed this whole thread for each green line | Plant a fake alert to prove the filing path end to end |
| Issue #268 and PR #267, planted-test timeouts | Fix open, gated, unlabelled since Dec 11 | Local runs under load only | The release on main failed four times on vitest's default limits (10 s a hook, 5 s a test). Deploys went through; publishing was skipped | A gate fix that keeps main's release red gets its label first |
| Issue #282, a P9 browser flake | Filed for the parity stream | None | A shard flaked on a 30 s wait | None: handled as designed |

**The watch itself had holes.** The schedule stalled for 3 hours on Dec 11. On Dec 13 this thread hit a usage limit,
and about 18 hours of checks went unanswered. Main did not move in either window, so nothing was missed, but only by
luck. Four messages from the orchestrator also waited over an hour for an answer, one of them nearly 19 hours. Since Dec 14 the check runs
hourly in a small thread of its own.

## The three changes that matter most

1. **A unit closes on a retro with its staging proof.** A repeatable reading at the merge commit, or "none" and why.
   This thread's merges were checked only as "staging is green", which proves the deploy did not break. It does not
   prove the change works.
2. **Keep the gated part small and ship the rest first.** Four PRs, three of them deploy proofs, waited on one label
   for days. Scripts and their tests merge ungated; the workflow lines that call them go in a few-line gated PR, and
   the orchestrator lists each one's age for Kyle.
3. **Watches run outside long agent threads.** They belong in a scheduled workflow (PR #222 once labelled), or in a
   small thread that does nothing else. An agent thread that pauses, or is busy, silently stops the watch.

## How a retro is written

When a unit ends (merged and checked on staging, closed, or parked for 48 hours), the thread that owns it posts one
comment on its PR, or on its issue if there is no PR, starting `Retro:` with five lines:

- **Shipped**: what changed, with the merge commit.
- **Proof on staging**: a command or address anyone can repeat, and the commit it showed. If the change does not reach
  staging, how it is proven instead; if there is no proof, "none" and why.
- **Not proven yet**: what no check exercises.
- **Cost**: review rounds, reruns, hours waited, and why.
- **Loop change**: a `FOOTGUNS.md` line, a check, or "none".

A merged PR still without one after 24 hours is listed in one trunk-watch issue, kept by `scripts/retro-owed.mjs`
on the hourly ops check: a comment names each PR that joins the list, a PR leaves it once its retro is posted, and
the issue closes when none is owed. The orchestrator reads the week's retro comments for Kyle's digest. A lesson that appears in two retros becomes a
check (step 7 in `README.md`).
