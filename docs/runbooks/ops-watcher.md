# The ops watcher

`fletch-ops` is a small Worker beside the staging slot (`scripts/ops-watcher/`). Every five minutes it compares the
commit staging serves (`/health`) with main's head, reads the signed-out front door, and counts the failures that
staging's tail reports. It answers `GET /status` with the verdict as counts, commits and times only. The failures
themselves (script, path without its query, the first 300 characters of the message) stay in its D1 database for
14 days.

It holds no credential: it reaches staging through a service binding, reads main's head from GitHub's public ref
advertisement, and receives failures as staging's tail consumer. It cannot sign in, so it proves that a merge is
live and answering, not that the product works; the tier-2 runner does that (`docs/runbooks/evals.md`).

## When

- A merge to main should be live on staging and you want proof: `merges` in `/status` lists each head the watcher
  saw, when staging first served it, and the seconds between.
- An alert is listed: `staging_down`, `front_door` and `deploy_late` (main's head not live 20 minutes after the
  watcher saw it) turn `ok` false; `errors`, `tail_silent` and `github_unreachable` warn.
- The watcher itself needs deploying or changing.

## Steps

1. Read the verdict: `GET /status` on the watcher's host (`https://fletch-ops.qyvr.dev/status` for this
   repository's staging slot). An answer is cached for 30 seconds; `?fresh=1` runs a check first when the last one
   is older than a minute.
2. Read the failures behind an `errors` alert in the D1 database `fletch-ops`:
   `SELECT datetime(at, 'unixepoch'), script, kind, path, message FROM failures ORDER BY at DESC LIMIT 50`.
3. `deploy_late`: open the `deploy-staging` run for that commit. No run means the push trigger did not fire; a red
   run names its own step.
4. `tail_silent` (no tail event for 20 minutes, though the watcher's own health read should arrive every five): a
   deploy of the staging Worker replaced its settings. Set the watcher as its tail consumer again
   (the staging Worker's settings, `tail_consumers: [{ "service": "fletch-ops" }]`).
5. Deploy the watcher: create the D1 database `fletch-ops`, apply `scripts/ops-watcher/schema.sql`, put the
   database id in `scripts/ops-watcher/wrangler.jsonc`, deploy from that folder with wrangler, then set it as the
   staging Worker's tail consumer. Its rules are tested by `node --test scripts/ops-watcher.test.mjs`, which
   `pnpm test` runs.
