# The ops watcher

`fletch-ops` is a small Worker beside the staging slot (`scripts/ops-watcher/`). Every five minutes it compares the
commit staging serves (`/health`) with main's head, reads the signed-out front door, and counts the failures that
staging's tail reports. It answers `GET /status` with the verdict as counts, commits and times only. The failures
themselves (script, path without its query, the first 300 characters of the message) stay in its D1 database for
14 days.

It holds no credential of staging's: it reaches staging through a service binding, reads main's head from GitHub's
public ref advertisement, and receives failures as staging's tail consumer.

It also signs in. Staging holds its owner's passkey and nothing else may add one, so the watcher signs in to the
UAT twin instead: `fletch-uat`, a Worker holding the code staging ran when the twin was last refreshed (the same
uploaded module, byte for byte) and a tenant of its own, with its own bucket, index, objects and secrets, no
workers.dev address and no custom domain (every refresh proves the first; only a refresh by hand checks the second,
step 7). The watcher reaches it through a service binding and signs in with a software passkey (`scripts/ops-watcher/passkey.mjs`)
whose key is a secret of the watcher's. Every check it walks the signed-out refusal, sign-in, `/me`, the home page,
the ledger, sign-out and the refusal of the old session; once per commit it also opens a chat. It calls no model
unless the watcher's `UAT_MODEL_TURN` var is exactly `on` (step 9); the watcher's config sets it on Kyle's yes (D-0047).
This proves the signed-in product on the commit the twin serves, with fixture data: not staging's own data, not a
browser, and not staging's commit until the twin is refreshed (step 7). `signed_in.same_code_as_staging` in
`/status` says which it is, so a pass on an older commit is not read as a pass on main. The tier-2 runner covers
the model (`docs/runbooks/evals.md`); `model_reply` (step 9), once switched on, proves one real reply per commit.

## When

- A merge to main should be live on staging and you want proof: `merges` in `/status` lists each head the watcher
  saw, when staging first served it, and the seconds between.
- An alert is listed: `staging_down`, `front_door`, `signed_in` and `deploy_late` (main's head not live 20 minutes
  after the watcher saw it) turn `ok` false, as do `model_reply` on staging's commit while that check is on and
  `route_model` on staging's commit (step 10); `errors`, `tail_silent`, `twin_behind`, `twin_refresh` (step 7),
  `watcher_behind` (step 5), `github_unreachable` and `route_retiring` warn.
  `signed_in` is red only when the twin serves the commit staging serves. On another commit, or when the twin
  cannot say which commit it serves (it is gone, or a refresh stopped before its proof), the failure says nothing
  certain about staging and only warns; the clock behind `twin_behind` runs meanwhile.
- You want proof that a signed-in person still gets in: `signed_in` in `/status` gives the last run, the commit the
  twin served, whether that is the commit staging serves, and the step that failed.
- The watcher itself needs deploying or changing.

## Issues

The watcher holds no GitHub token, so `.github/workflows/ops-verdict.yml` files its verdict about every ten minutes, and
right after each deploy-staging run or dispatch. GitHub's scheduler has been running public cron workflows hours late
since late November 2026, so the workflow's `chain` job starts the next run itself at the next ten-minute mark; it
holds one runner around the clock, waiting. Its `read` job is apart from it, so a read that hangs ends on its own
five-minute limit and never stops the chain. A chain job that fails (its dispatch failed three times, or it ran past
its limit) or is cancelled files a `trunk-watch` issue (`ops-verdict fails at "Start the next read…"`), unless another
run of the workflow on main is still queued or running, which carries the chain on: that is how a waiting chain job
replaced by a newer run ends, and it files nothing. So each deploy leaves one run grey (cancelled) on the runs page:
the chain's waiting run had its chain job replaced by the deploy's run, which carries the chain on. Its read still
ran; check that job, not the run's colour. A grey run with no newer run after it is the one that matters, and that
one files the issue. The cron and the next deploy-staging run restart a stopped chain,
and so does `gh workflow run ops-verdict.yml --ref main`. **Off:** `gh variable set OPS_VERDICT --body off` (in any
case) stops the read and the chain from the next run on; `gh variable delete OPS_VERDICT` and a dispatch turn it back
on. Never cancel a run to stop the chain: a cancel files the issue, and with a deploy's run waiting it stops nothing. The script also runs by
hand: `GITHUB_REPOSITORY=kltdwrds/fletch node scripts/ops-verdict.mjs`,
or `--dry-run` to see what it would file). Each cause has one `trunk-watch` issue for its whole life
(`ops-watcher fails at "alert <code>"`): filed once the cause has been listed for ten minutes, commented once per
outage and again if its level changes (a `route_model` warning that turns red), closed when a verdict shows the cause is off, and reopened if it returns.

- **Filed:** `staging_down`, `front_door`, `deploy_late`, `tail_silent`, `github_unreachable`, `signed_in` when the
  run failed on the commit staging serves, and `errors` only once it has been listed for 75 minutes: one failure keeps
  it listed for an hour, so a single failed tool call stays a warning on the page. `watcher_down` is the script's own:
  the watcher gave no fresh verdict after three tries (no answer, not a 200, no verdict in it, or state `stale` or
  `unknown`). It is reported once per outage and closed by the next fresh verdict.
- **Filed too:** `route_model`, red when a lookup of staging's commit found a route's model gone, and a warning when
  no lookup of staging's commit in the last twelve hours judged the routes (staging moved on and the lookup fails, the
  lookups keep failing, or `/health` names no models). `route_retiring`, a warning, while a route's model on staging's
  commit has a retirement date ahead; the issue names the route, the model and the date. `twin_refresh`, a warning,
  when the watcher's own refresh of the twin to staging's commit failed (step 7). All three are left as they are while
  `staging_down` is listed. `watcher_behind`, a warning, when the watcher has not run main's watcher code for 30
  minutes (step 5).
- **Never closed while listed:** any code the watcher lists keeps its issue open, whether this copy of the script
  files it or not, so a copy that predates an alert never closes that alert's issue. Copies from before this rule
  did, so a run by hand takes `scripts/ops-verdict.mjs` and `scripts/trunk-watch-issue.mjs` from main.
- **Never filed:** `deploying` and `twin_behind`.
- **Left as it is, neither filed nor closed,** while the verdict cannot judge it: `front_door` and `deploy_late` while
  `staging_down` is listed, `deploy_late` while `github_unreachable` is, and `signed_in` whenever the signed-in run is
  not on staging's commit (the copy lags staging after every deploy until the watcher's refresh lands, step 7). With no fresh verdict,
  nothing but `watcher_down` is touched.

The issue quotes counts, commits and times, which is all `/status` holds; a field without the shape of one is quoted as
`unknown`. A run exits 1 when an issue call failed, after trying the rest.

## Steps

1. Read the verdict: `GET /status` on the watcher's host (`https://fletch-ops.qyvr.dev/status` for this
   repository's staging slot). An answer is cached for 30 seconds; `?fresh=1` runs a check first when the last one
   is older than a minute.
2. Read the failures behind an `errors` alert in the D1 database `fletch-ops`:
   `SELECT datetime(at, 'unixepoch'), script, kind, path, message FROM failures ORDER BY at DESC LIMIT 50`.
   A `log` row whose message holds `tool.failed` is a tool that threw with no stable code
   (`packages/agent/src/obs/fault.ts`): a fault in the tool or its store, not a refusal. The agent told the person
   something went wrong and the turn, the approval or the job run went on. The row names the tool and, for a store
   fault, SQLite's code; the message is never logged, so reproduce it against a store as old as staging's. It
   raises `errors`, a warning: the page stays green. A fault that the code catches and returns as its own coded
   refusal (the `*_UNAVAILABLE` codes) writes one `fault.caught` row instead, naming the site that caught it and the
   code (`packages/agent/src/obs/fault.ts`). A browse tool whose page failed to load or closed refuses with a code
   (`BROWSER_CDP_ERROR`, `BROWSER_CONNECT_FAILED`) and writes no row; a failed connection writes an info line,
   `browse.connect_failed`, so an outage of Browser Run can still be counted in the logs. A scheduled job's read
   whose arguments do not fit its tool is refused before it runs (`TOOL_ARGS_INVALID`) and writes no row. A row in
   the minute after a deploy or under load is likely not a fault in the tool: an object restarting or overloaded
   under a call.
3. `deploy_late`: open the `deploy-staging` run for that commit. No run means the push trigger did not fire; a red
   run names its own step.
4. `tail_silent` (no tail event for 20 minutes, though the watcher's own health read should arrive every five): the
   staging Worker lost its tail consumer, or the watcher stopped taking events. Every staging deploy names the
   watcher (`STAGING_TAIL_CONSUMERS` in `scripts/preview-plan.mjs`, never on a branch slot), so a deploy keeps it;
   set it by hand only when something else replaced the staging Worker's settings
   (`tail_consumers: [{ "service": "fletch-ops" }]`).
5. Deploy the watcher: create the D1 database `fletch-ops`, apply `scripts/ops-watcher/schema.sql` (again before
   every later deploy too: it only adds what is missing), put the database id in
   `scripts/ops-watcher/wrangler.jsonc`, deploy from that folder with wrangler (the config binds Workers AI as `AI`
   for step 10's catalog read; without it `routes` is null), then set it as the staging Worker's
   tail consumer (the next staging deploy sets it too). It must stay on the account: a staging deploy names it, and
   Cloudflare refuses an upload naming a Worker the account lacks, so the deploy fails with `PREVIEW_STAGING_TAIL`
   and the slot keeps serving the main it had. Its rules are tested by `node --test scripts/ops-watcher.test.mjs`, which
   `pnpm test` runs. Deploy it again after every merge that changes `scripts/ops-watcher/`: the watcher reads main's
   `scripts/ops-watcher/code.mjs` from GitHub and compares it with its own, so `watcher.same_code_as_main` in
   `/status` turns false at the first check after such a merge and `watcher_behind` warns 30 minutes later, until the
   watcher runs main's code. A change to the folder needs a new `CODE` in `code.mjs`; the test names it.
6. `signed_in`: the row names the step. `SELECT datetime(at, 'unixepoch'), commit_sha, failed, steps FROM uat ORDER
   BY at DESC LIMIT 5` lists each step's status and refusal code (never a response body). A failure on the commit
   staging serves is a product failure on main. A failure right after the twin was made or changed by hand is the
   twin's own: `register_options` with `LOGIN_SETUP_REQUIRED` means the twin's setup token is not the one the
   watcher holds, and `sign_in` with `LOGIN_PASSKEY_UNKNOWN` means the twin has another passkey than the watcher's.
   Either way make the twin anew (step 8). A twin that lost its objects but kept its secrets registers again by
   itself; the run then lists `register` and `register_sign_out` among its steps and opens a chat.
7. The watcher refreshes the twin itself (D-0049, `scripts/ops-watcher/refresh.mjs`): a scheduled check that finds
   the twin on another commit than staging serves runs `syncTwin` with `refreshOnly` on its own token, the secrets
   `UAT_REFRESH_TOKEN` and `UAT_REFRESH_ACCOUNT` (`fletch-uat-refresh`: Individual Workers Editor on `fletch-uat` and
   read on `fletch-pv-1`). It tries once per staging commit, and again after 30 minutes while the twin is still off
   it; a reader's `?fresh=1` never refreshes, and two checks never refresh at once. Before each refresh it holds the
   token to its reach: `TWIN_TOKEN_SHORT` when it cannot read the twin, the account's Worker list, or staging's deployments or code, `TWIN_TOKEN_WIDE`
   when it can read the watcher's own Worker, R2, D1 or the account's tokens, `TWIN_TOKEN_UNCHECKED` when one of
   those four answers anything but a 401 or 403 (a 5xx, a 429, a 404, no answer: try again later, or read what the
   path answers the token), `TWIN_GONE` when there is no twin
   (make it by hand, step 8); any other failure is `TWIN_REFRESH_FAILED` with the call that failed or `syncTwin`'s
   own message below, and a try that never ended reads as `TWIN_REFRESH_UNFINISHED` after 30 minutes. Each raises
   `twin_refresh`, a warning that ops-verdict files. A check that tries nothing (a reader's, one that finds staging
   down, or one on a commit no scheduled check has tried yet) keeps the last try's result, so the warning keeps its
   start time until a try lands or the twin is found on staging's commit. `/status` shows the last try under `twin_refresh` (`{ on: false }`
   without the secrets): the commit it aimed at, when, whether it landed, and its code. The new commit then gets its
   real reply on the next check, inside D-0047's caps. Without the secrets nothing refreshes and the steps below are
   the way. Read-only on `fletch-pv-1` is not checked here (no read tells it from write without risking a write to
   staging): it is held by how the token is minted, with its stored policy read back before the secrets are written.
   The watcher's refresh does not look for a custom domain on the twin: Cloudflare refused its token the account's
   Worker domains (seen live on 2026-12-15; its API reference gives that list, and attaching a domain, to account-wide
   Workers permissions only). It still turns the workers.dev address off and reads that back. Only the refresh by hand
   below checks for a custom domain, and with the watcher refreshing by itself that run is rare: a custom domain put
   on the twin by someone with the account's Workers would not be noticed by anything scheduled, and the watcher would
   keep loading staging's code into it with `/status` green. To look: the Worker's Domains & Routes in the dashboard.
   To stop it: delete `fletch-uat-refresh` under the account's API tokens in the Cloudflare dashboard, then
   `wrangler secret delete UAT_REFRESH_TOKEN` for the watcher. To roll it, mint a new one with the same two
   permissions and write both secrets in the same Cloudflare session, so the value is never seen.

   `twin_behind` (the twin has served another commit than staging for two hours), or a refresh by hand: `syncTwin` in
   `scripts/ops-watcher/twin.mjs` reads the version that serves staging and its uploaded module over the Cloudflare
   API and uploads the same module as `fletch-uat`, keeping the twin's secrets and objects and adding a namespace
   for any object class staging newly binds. It takes the API as one function, `api({ method, path, body, raw })`:
   `path` is under `/accounts/{id}`, the answer is the API's `result` (with `raw`, the whole answer as text, which
   the script content needs), `body` is JSON or a `FormData`, and an HTTP error throws with its `status` and Cloudflare's error `codes`. A
   Cloudflare connector session or a script with an API token runs it. It refuses, before any write, a binding kind
   or a secret it does not know, a module that is not text, a staging that serves more than one version, and a
   custom domain on the twin. It uploads twice. The first upload answers `unproven` for its commit; then it reads
   back that the twin has no workers.dev address and no custom domain and that the version the twin serves has the
   code etag of the version staging serves; only then does a second upload give the twin staging's commit, and the
   code is proved once more. A run that throws before that second upload leaves a twin with no commit: `/status`
   shows `same_code_as_staging` false and a failed run only warns. A run that throws at or after the second upload
   may leave the twin naming staging's commit; its modules are the ones that passed the first proof. Either way run
   it again; if it throws the same way, the message says which proof failed (a deploy of staging in the middle of a
   run is the usual cause of "not the code staging serves"). Cloudflare's list of what the twin serves can trail an
   upload by a few seconds, and for a twin just made it can be empty or missing. So each upload gives its version a
   tag of its own, and its proof waits about twenty seconds for the version that wears it; no other version is
   taken for the copy. "first upload did not show as its serving version" means no version wearing that upload's
   tag was seen serving in that time, and the twin has no commit. The likely causes, most likely first: the list
   trailed for longer than the wait; another upload to the twin landed in between; Cloudflare stopped giving the
   tag back on a version read (the tag is read from the version's `annotations`, which three live runs returned at
   the first read). "second upload did not show" is the same for the label's upload, and the twin may already name
   staging's commit over modules that passed the first proof. "after its first upload ... not the code staging
   serves" leaves no commit; after its second, the twin names one. "fletch-uat is not serving exactly one version"
   means the upload shares the twin's traffic with another version, which only a deploy from elsewhere does; the
   other version may hold an older commit, so run it again once that deploy is done. A list that reads as missing,
   or a version that reads as missing or that Cloudflare says is not ready (its error code 100146), is read again;
   any other error from Cloudflare stops the run at once. With every read late, one run waits about forty seconds.
   It does not look for a
   zone route to the twin: only someone with the account's zones could add one. The etag proof was checked live for
   one module under different bindings; a staging with several modules has not been through it.
8. Make the twin anew: delete the Worker `fletch-uat` (its objects go with it), then run `syncTwin`. A first run
   creates the bucket and index when missing, mints the twin's `MASTER_KEY` and `SETUP_TOKEN`, and writes the
   watcher's two secrets (`UAT_SETUP`, `UAT_PASSKEY`); the next check registers the passkey with the setup token.
   No secret is returned or logged. While the twin is gone `signed_in` warns. If a first run throws after its
   upload, delete the Worker before running it again, so the keys it minted are not left on a twin nobody proved.
9. `model_reply`: one real chat turn on the twin (`scripts/ops-watcher/reply.mjs`). It is off unless the watcher's
   var `UAT_MODEL_TURN` is exactly `on`; any other value, or none, sends nothing and opens no chat socket, and
   `/status` shows `model_reply: { on: false }`. Turning it on spends on the chat provider's key (Muse Ember through
   Meta), so it is Kyle's yes (D-0047), written as `"UAT_MODEL_TURN": "on"` in the `vars` of
   `scripts/ops-watcher/wrangler.jsonc`, so a deploy from that config keeps it on. **To turn it off:** change that one
   line to `"UAT_MODEL_TURN": "off"` and deploy the watcher (step 5); no other file changes. To stop at once as well,
   set it to `off` on the deployed Worker in the dashboard (that lasts only until the next deploy from the config).
   A test fails if the var leaves the config or a cap moves from D-0047's numbers; raising a cap needs a record that
   supersedes D-0047, and what holds that is the PR's review (D-0047, What holds it).
   While on, each scheduled check sends one short message in the chat it opens on a commit the twin serves, until one
   passes; a reader's `?fresh=1` check never sends one. The caps: three tries a commit, counted across every commit
   the twin has served lately (a twin whose commit flips back and forth starts no count again), and six tries a UTC
   day whatever the commits, so at most six short paid turns a day. The record keeps the twenty commits tried most
   recently; one dropped from it may be tried again, under the day's cap. A commit made of digits alone is never
   tried, and `/status` says nothing of it (about 1 in 10^8 commits). The twin's commit changes only when it is
   refreshed (step 7), so the usual cost is one turn per refresh. Each try is recorded, counted against both caps,
   before its turn is sent, and only one check can claim it, so neither a crash nor overlapping checks pass a cap.
   A stored record with any field out of range (it does not parse, a negative or fractional count, a try count below
   one, a time that is not a positive number of seconds, a day or time more than 15 minutes ahead of the clock, a
   day that is not a plain date string, a commit that is empty, digits alone or past 64 characters) claims nothing, is red on `/status` as
   `REPLY_RECORD_BROKEN` and keeps showing its last result when that part still reads. To repair it, read the row
   (`SELECT value FROM state WHERE key = 'uat_reply'`) and write it back whole, in this shape:
   `{"day":"2026-12-14","spent":1,"tries":{"<commit>":{"n":1,"ok":true}},"last":null,"flight":null}`, with `day` a
   UTC date no later than today, `spent` today's tries from 0, each try's `n` from 1, and `last` either null or the
   last result as it was. Deleting the row instead (`DELETE FROM state WHERE key = 'uat_reply'`) also resumes the
   check, but it forgets today's count and every commit's tries, so up to six more turns can go out that day.
   A turn passes only when it ends `turn_done` with reply text and the twin's ledger holds an ok `chat` call for it
   with output tokens. `/status` gives the last finished turn (the model and provider that answered, shown only when
   a plain name such as `muse-ember-1.1`, else null; when, the commit,
   its tries and a refusal code; never a word of the reply), a try in flight (`in_flight`) and today's count
   (`tries_today`). A failure on staging's commit is red, on another commit a warning. `REPLY_TIMEOUT` (no end in
   90 s) and `REPLY_SOCKET_*` point at the twin or the socket; `REPLY_NOT_IN_LEDGER` means text came back but no ok
   model call was recorded; a model code such as `MODEL_CALL_FAILED` comes from the turn itself, so read the twin's
   ledger for it. `REPLY_UNFINISHED` is a try with no result fifteen minutes after its claim, `REPLY_TWIN_CHANGED` a twin
   refreshed during the turn, `REPLY_HEALTH_UNREAD` a twin whose `/health` could not be read after it, and
   `REPLY_NOT_SENT` a walk that stopped before it could send.
10. `route_model`: whether each route's model is still served, at no cost. Staging's `/health` names the model every
    route calls under its vars (`models`, from `packages/agent/src/model/routes.ts`). The watcher looks each Workers AI
    model there up in Workers AI's model catalog through its `AI` binding (`models()`, a catalog read that runs no
    model), once for each commit staging serves and again every six hours. A model the catalog no longer lists, or one
    whose `planned_deprecation_date` (a property Workers AI publishes ahead of time and keeps on a retired model, which
    the catalog may still list) is today or earlier in UTC, is one Cloudflare retired, which fails every call on its
    route: `route_model` is red. The date is judged on the watcher's clock, so the day it comes turns red even while
    lookups fail. A date ahead raises `route_retiring`, a warning: move the route before that day. `/status` shows
    `routes`: each route's model, `listed` (true, false when gone or past its date, null for a model on another
    provider, such as chat on Meta, which `model_reply` proves instead) and `retires` (the date, `unknown` when the
    catalog gives one in another shape, or null), the commit and when (`checked_at`).
    A lookup that fails keeps the last result, is tried again at the next check, and shows as `last_failed_at`.
    `checked` is true only for a lookup of staging's commit from the last twelve hours; without one `ok` is null and
    `route_model` warns, so lookups that keep failing, or a staging whose `/health` has no `models`, show within half a
    day and are never shown as fine. A model found gone on staging's commit stays red however old that lookup is: a
    retired model does not come back. `ok` is true only when a recent lookup listed every Workers AI model; with no
    route on Workers AI it is null and nothing is raised. Listed is not answering: a model can be listed and still
    fail, which only a paid call or the twin's own failures show.
