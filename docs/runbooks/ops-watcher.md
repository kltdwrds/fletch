# The ops watcher

`fletch-ops` is a small Worker beside the staging slot (`scripts/ops-watcher/`). Every five minutes it compares the
commit staging serves (`/health`) with main's head, reads the signed-out front door, and counts the failures that
staging's tail reports. It answers `GET /status` with the verdict as counts, commits and times only. The failures
themselves (script, path without its query, the first 300 characters of the message) stay in its D1 database for
14 days.

It holds no credential of staging's: it reaches staging through a service binding, reads main's head from GitHub's
public ref advertisement, and receives failures as staging's tail consumer.

It also signs in. Staging holds its owner's passkey and nothing else may add one, so the watcher signs in to the
UAT twin instead: `fletch-uat`, a Worker holding the code staging runs (the same uploaded module, byte for byte) and
a tenant of its own, with its own bucket, index, objects and secrets, no route and no workers.dev address. The
watcher reaches it through a service binding and signs in with a software passkey (`scripts/ops-watcher/passkey.mjs`)
whose key is a secret of the watcher's. Every check it walks the signed-out refusal, sign-in, `/me`, the home page,
the ledger, sign-out and the refusal of the old session; once per commit it also opens a chat. It calls no model.
This proves the signed-in product on the code staging runs, with fixture data, not staging's own data and not a
browser; the tier-2 runner covers the model (`docs/runbooks/evals.md`).

## When

- A merge to main should be live on staging and you want proof: `merges` in `/status` lists each head the watcher
  saw, when staging first served it, and the seconds between.
- An alert is listed: `staging_down`, `front_door`, `signed_in` and `deploy_late` (main's head not live 20 minutes
  after the watcher saw it) turn `ok` false; `errors`, `tail_silent`, `twin_behind` and `github_unreachable` warn.
- You want proof that a signed-in person still gets in: `signed_in` in `/status` gives the last run, the commit the
  twin served, whether that is the commit staging serves, and the step that failed.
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
6. `signed_in`: the row names the step. `SELECT datetime(at, 'unixepoch'), commit_sha, failed, steps FROM uat ORDER
   BY at DESC LIMIT 5` lists each step's status and refusal code (never a response body). A failure on the commit
   staging serves is a product failure on main; `sign_in` failing right after the twin was made again means the
   twin lost its objects and the watcher's passkey with them, so make it anew (step 8).
7. `twin_behind` (the twin has served another commit than staging for two hours): refresh it. `syncTwin` in
   `scripts/ops-watcher/twin.mjs` reads staging's uploaded module and latest version over the Cloudflare API and
   uploads the same module as `fletch-uat`, keeping the twin's secrets and objects and adding any new object class.
   It takes the API as one function (`{ method, path, body }` under the account), so a Cloudflare connector session
   or a script with an API token runs it; it refuses, before any write, a binding kind or a secret it does not
   know. Nothing refreshes the twin by itself: no token lives in the watcher.
8. Make the twin anew: delete the Worker `fletch-uat` (its objects go with it), then run `syncTwin`. A first run
   creates the bucket and index when missing, mints the twin's `MASTER_KEY` and `SETUP_TOKEN`, and writes the
   watcher's two secrets (`UAT_SETUP`, `UAT_PASSKEY`); the next check registers the passkey with the setup token.
   No secret is returned or logged.
