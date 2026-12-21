// The watcher's two jobs over its D1 database: run one check and write what it found, and read the verdict back.
// Everything that touches the network comes in through `env` or `deps`, so node --test drives it against SQLite.
import { CODE } from './code.mjs';
import { failuresOf, isHeartbeat, mainFromRefs, ROUTES_RECHECK_SECONDS, readFrontDoor, readHealth, retiresOf, routesJudged, verdict } from './logic.mjs';
import { refreshOn, refreshTwin } from './refresh.mjs';
import { KEEP_COMMITS, MAX_ATTEMPTS, MAX_PER_DAY, PENDING_SECONDS, replyOn } from './reply.mjs';
import { ORIGIN, signedInRun } from './uat.mjs';

const KEEP_DAYS = 14;
const FRESH_AFTER_SECONDS = 60;
const TAIL_ROWS_PER_CALL = 200;
const BATCH = 50;
/** How long one catalog search may take before the route lookup counts as failed. */
const ROUTES_LOOKUP_MS = 10_000;
const nowS = () => Math.floor(Date.now() / 1000);
const iso = (s) => (s === null || s === undefined ? null : new Date(s * 1000).toISOString());
const say = (event, fields) => console.log(JSON.stringify({ event, ...fields }));

/** main's head from GitHub with no token: the git ref advertisement first, the commits API second, null when both fail. */
export async function mainHead(env) {
  const repo = env.REPO;
  try {
    const r = await fetch(`https://github.com/${repo}.git/info/refs?service=git-upload-pack`, { headers: { 'user-agent': 'git/2.45.0' }, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const sha = mainFromRefs(await r.text());
      if (sha) return sha;
    } else await r.body?.cancel();
  } catch (e) {
    say('github.refs_failed', { error: String(e) });
  }
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/commits/main`, { headers: { accept: 'application/vnd.github.sha', 'user-agent': 'fletch-ops-watcher' }, signal: AbortSignal.timeout(8000) });
    const text = r.ok ? (await r.text()).trim() : '';
    if (!r.ok) await r.body?.cancel();
    if (/^[0-9a-f]{40}$/.test(text)) return text;
  } catch (e) {
    say('github.api_failed', { error: String(e) });
  }
  return null;
}

const CODE_LINE = /^export const CODE = '([0-9a-f]{64})';$/m;
/** The watcher fingerprint on main's `commit` (code.mjs), read from GitHub with no token; null when it cannot be read. */
export async function mainCode(env, commit) {
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${env.REPO}/${commit}/scripts/ops-watcher/code.mjs`, { headers: { 'user-agent': 'fletch-ops-watcher' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      await r.body?.cancel();
      return null;
    }
    return CODE_LINE.exec(await r.text())?.[1] ?? null;
  } catch (e) {
    say('github.code_failed', { error: String(e) });
    return null;
  }
}

async function staging(env, path, headers = {}) {
  // The service binding reaches the staging Worker directly; the host in this URL is never resolved.
  const r = await env.STAGING.fetch(`https://staging.invalid${path}`, { headers, redirect: 'manual', signal: AbortSignal.timeout(10000) });
  return { status: r.status, location: r.headers.get('location'), contentType: r.headers.get('content-type'), body: (await r.text()).slice(0, 20000) };
}

async function get(env, key) {
  const row = await env.DB.prepare('SELECT value FROM state WHERE key = ?').bind(key).first();
  return row ? row.value : null;
}
const put = (env, key, value) => env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, String(value));
const num = (v) => Number(v) || null;
/**
 * The watcher's model turns (reply.mjs), as one stored record, so every cap is claimed in one compare-and-swap:
 * `{ day, spent, tries, last, flight }`. `spent` counts the paid tries of the UTC `day`; `tries` holds each recent
 * commit's `{ n, ok }`, kept across commits, so a twin whose commit flips back and forth never restarts a count;
 * `last` is the last finished try (`{ commit, ok, code, model, provider, at, tried }`); `flight` is a try claimed and
 * not yet finished (`{ commit, tried }`). A flight older than PENDING_SECONDS ended without a result (a crash or a
 * lost write) and reads as a failed `last`, so it neither blocks the next try nor hides from the alerts. A stored
 * record with any field out of its range, or a day or time further ahead of the clock than AHEAD_SECONDS, is `broken`: nothing is claimed over it, so
 * no damaged record resets or lifts a count, and it is red on /status (REPLY_RECORD_BROKEN) with its last result kept
 * when that still reads, so a red never clears.
 */
const replyState = (v, now) => {
  const empty = { day: null, spent: 0, tries: {}, last: null, flight: null };
  if (v === null || v === undefined) return empty;
  let s = null;
  try {
    s = JSON.parse(v);
  } catch {
    s = null;
  }
  const last = plain(s) && goodLast(s.last, now) ? s.last : null;
  if (!goodReply(s, now)) return { ...empty, last, broken: true };
  if (s.flight && now - s.flight.tried > PENDING_SECONDS) {
    s = { ...s, flight: null, last: { commit: s.flight.commit, ok: false, code: 'REPLY_UNFINISHED', model: null, provider: null, at: null, tried: s.flight.tried } };
  }
  return s;
};
const utcDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
/**
 * How far a stored time or day may run ahead of this check's clock: a check started just before another's claim (a
 * reader's fresh check and the cron, around midnight UTC) reads a record written after its own start. Further ahead
 * is a damaged record: a flight dated in the future would never go stale and would refuse every claim unseen.
 */
const AHEAD_SECONDS = 900;
/** A stored time in epoch seconds: above 0 and at most this check's clock plus AHEAD_SECONDS, so iso() can read it. */
const time = (x, now) => typeof x === 'number' && x > 0 && x <= now + AHEAD_SECONDS;
/**
 * A commit as a key of `tries`: never all digits, which an object orders first, out of its turn. A real 40-hex commit
 * made of digits alone (odds about 1 in 10^8) is never tried and /status says nothing of it; the next refresh moves on.
 */
const sha = (x) => typeof x === 'string' && x.length > 0 && x.length <= 64 && !/^\d+$/.test(x);
const word = (x) => x === null || (typeof x === 'string' && x.length <= 80);
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** A stored `last` that can be shown and judged: a commit, a verdict, its codes and its times. */
const goodLast = (l, now) => l === null || (plain(l) && sha(l.commit) && typeof l.ok === 'boolean' && word(l.code) && word(l.model) && word(l.provider) && (l.at === null || time(l.at, now)) && time(l.tried, now));
/**
 * Every field of a stored record in range, so the caps read from it are the counts the watcher wrote: a whole-number
 * `spent` from 0, a `day` no later than the clock's, each try a whole `n` from 1 with a boolean `ok`, and a flight
 * with a commit and a time.
 */
function goodReply(s, now) {
  if (!plain(s) || !plain(s.tries) || !Number.isInteger(s.spent) || s.spent < 0) return false;
  // A string only: a list holding the date would pass the pattern as its text and then never equal the clock's day.
  if (s.day !== null && !(typeof s.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.day) && s.day <= utcDay(now + AHEAD_SECONDS))) return false;
  if (s.day === null && s.spent !== 0) return false;
  for (const [c, t] of Object.entries(s.tries)) if (!sha(c) || !plain(t) || !Number.isInteger(t.n) || t.n < 1 || typeof t.ok !== 'boolean') return false;
  if (s.flight !== null && !(plain(s.flight) && sha(s.flight.commit) && time(s.flight.tried, now))) return false;
  return goodLast(s.last, now);
}
/**
 * The record with one more try claimed on `commit` at `at`, or null when a cap or a try in flight forbids it: a
 * commit that passed or used MAX_ATTEMPTS, a day that spent MAX_PER_DAY, another try still in flight, or a broken
 * record (a clock behind the record's day included: a day going backwards must not start a fresh count).
 */
function claimed(s, commit, at) {
  const t = s.tries[commit];
  if (!sha(commit) || s.broken || s.flight || (t && (t.ok || t.n >= MAX_ATTEMPTS))) return null;
  const day = utcDay(at);
  // A clock behind the record's day, within AHEAD_SECONDS, waits: it must not start a fresh count.
  if (s.day && day < s.day) return null;
  const spent = s.day === day ? s.spent : 0;
  if (spent >= MAX_PER_DAY) return null;
  // The commit tried now moves to the newest place before the oldest are dropped, so its own count is never the one
  // cut; the newest KEEP_COMMITS stay, and one forgotten may be tried again, under the day's cap.
  const rest = Object.entries(s.tries).filter(([c]) => c !== commit);
  const tries = Object.fromEntries([...rest, [commit, { n: (t?.n ?? 0) + 1, ok: false }]].slice(-KEEP_COMMITS));
  return { ...s, day, spent: spent + 1, tries, flight: { commit, tried: at } };
}
/** Writes `next` as the reply record only if the stored one is still `prev` (null: none yet): the lock for a try. */
async function swapReply(env, prev, next) {
  const r = prev === null
    ? await env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').bind('uat_reply', next).run()
    : await env.DB.prepare('UPDATE state SET value = ? WHERE key = ? AND value = ?').bind(next, 'uat_reply', prev).run();
  return r.meta.changes === 1;
}

/** One check: read main and staging, judge, and write the row, the alerts and the merge timings. */
export async function check(env, trigger, deps = {}) {
  const now = deps.now ?? nowS();
  const [fetched, healthRaw, root, login] = await Promise.all([
    (deps.mainHead ?? mainHead)(env),
    staging(env, '/health').catch((e) => ({ status: 0, body: String(e) })),
    staging(env, '/', { accept: 'text/html' }).catch(() => ({ status: 0 })),
    staging(env, '/login', { accept: 'text/html' }).catch(() => ({ status: 0 })),
  ]);
  const health = readHealth(healthRaw.status, healthRaw.body);
  const frontDoor = readFrontDoor(root, login);

  const known = await get(env, 'main');
  const main = fetched ?? known;
  const startedAt = num(await get(env, 'started_at')) ?? now;
  let behindSince = num(await get(env, 'behind_since'));
  const writes = [env.DB.prepare('INSERT OR IGNORE INTO state (key, value) VALUES (?, ?)').bind('started_at', String(now))];
  if (fetched && fetched !== known) {
    writes.push(put(env, 'main', fetched), put(env, 'main_seen_at', now));
    writes.push(env.DB.prepare('INSERT OR IGNORE INTO deploys (sha, seen_at) VALUES (?, ?)').bind(fetched, now));
  }
  if (health.deploy) {
    // The first check that finds a merge live closes its row, also when a later merge is already main's head.
    writes.push(env.DB.prepare('UPDATE deploys SET live_at = ?, lag_s = ? - seen_at WHERE sha = ? AND live_at IS NULL').bind(now, now, health.deploy));
  }
  if (health.ok && main) {
    // The clock starts when staging is first found behind and stops only when it serves main's head again.
    if (health.deploy === main) {
      behindSince = null;
      writes.push(env.DB.prepare('DELETE FROM state WHERE key = ?').bind('behind_since'));
    } else if (behindSince === null) {
      behindSince = now;
      writes.push(put(env, 'behind_since', now));
    }
  }
  const refresh = await twinRefresh(env, now, health, deps, trigger);
  const signedIn = await signedInCheck(env, now, health, writes, deps, trigger);
  const routes = await routeModels(env, now, health, writes);
  const code = await watcherCode(env, now, main, writes, deps);
  const errors = await env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 3600).first();
  const tailSince = num(await get(env, 'tail_last_at')) ?? startedAt;
  const v = verdict({ now, main, behindSince, health, frontDoor, errorsLastHour: errors?.n ?? 0, tailSince, githubReachable: fetched !== null, signedIn, reply: signedIn?.reply ?? null, routes, refresh, code });

  writes.push(
    env.DB.prepare('INSERT INTO checks (at, trigger, main, staging, health_ok, front_door_ok, state, alerts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(now, trigger, main, health.deploy, health.ok ? 1 : 0, frontDoor.ok ? 1 : 0, v.state, v.alerts.map((a) => a.code).join(',')),
  );
  // An alert keeps the time it first fired until a check finds it gone; a deploy that turns late keeps its start.
  const active = new Set(v.alerts.map((a) => a.code));
  for (const code of active) writes.push(env.DB.prepare('INSERT OR IGNORE INTO alerts (code, since) VALUES (?, ?)').bind(code, code === 'deploy_late' ? (behindSince ?? now) : now));
  writes.push(env.DB.prepare(`DELETE FROM alerts WHERE code NOT IN (${[...active].map(() => '?').join(',') || "''"})`).bind(...active));
  if (trigger === 'cron' && new Date(now * 1000).getUTCMinutes() < 5) {
    const cutoff = now - KEEP_DAYS * 86400;
    writes.push(env.DB.prepare('DELETE FROM checks WHERE at < ?').bind(cutoff), env.DB.prepare('DELETE FROM failures WHERE at < ?').bind(cutoff));
    // A watcher with no twin may run on a database made before the `uat` table.
    if (twinBound(env)) writes.push(env.DB.prepare('DELETE FROM uat WHERE at < ?').bind(cutoff));
  }
  await env.DB.batch(writes);
  say('check', { trigger, state: v.state, alerts: [...active], main, staging: health.deploy });
  return v;
}

const twinBound = (env) => !!env.UAT && !!env.UAT_PASSKEY;

/** The last reading of main's watcher fingerprint, `{ main, code }`, or null when there is none or it does not read. */
function codeRead(v) {
  try {
    const s = JSON.parse(v ?? 'null');
    return plain(s) && typeof s.main === 'string' && typeof s.code === 'string' ? s : null;
  } catch {
    return null;
  }
}

/**
 * Whether this watcher runs main's watcher code: its own CODE against main's copy of code.mjs, read once per main
 * head and again on the next check while it cannot be read. The clock (`code_behind_since`) starts at the first
 * reading that differs and stops at one that agrees; a check that cannot read main's leaves it as it is, so the
 * warning is neither dropped nor restarted by a failed read. Returns `{ behindSince }`.
 */
async function watcherCode(env, now, main, writes, deps) {
  let read = codeRead(await get(env, 'code_main'));
  if (main && read?.main !== main) {
    const code = await (deps.mainCode ?? mainCode)(env, main);
    if (code) {
      read = { main, code };
      writes.push(put(env, 'code_main', JSON.stringify(read)));
    } else read = null;
  }
  let behindSince = num(await get(env, 'code_behind_since'));
  if (read && read.code === CODE) {
    behindSince = null;
    writes.push(env.DB.prepare('DELETE FROM state WHERE key = ?').bind('code_behind_since'));
  } else if (read && behindSince === null) {
    behindSince = now;
    writes.push(put(env, 'code_behind_since', now));
  }
  return { behindSince };
}

/** How long a refresh of one staging commit is left before it is tried again: a failed one, or one that never ended. */
export const REFRESH_RETRY_SECONDS = 1800;

/**
 * The stored refresh record, `{ target, at, ok, commit, code, error }` (a claim in flight also `before: false` when the
 * try before it failed), or null when there is none or it does not read.
 */
function refreshState(v) {
  try {
    const s = JSON.parse(v ?? 'null');
    return plain(s) && typeof s.target === 'string' && Number.isFinite(s.at) ? s : null;
  } catch {
    return null;
  }
}

/** The commit the twin names on its `/health`, or null when it cannot say. */
async function twinCommit(env) {
  try {
    const r = await env.UAT.fetch(`${ORIGIN}/health`, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const deploy = (await r.json())?.deploy;
    return typeof deploy === 'string' && /^[0-9a-f]{40}$/.test(deploy) ? deploy : null;
  } catch {
    return null;
  }
}

/**
 * The twin follows staging (refresh.mjs, D-0049). A scheduled check that finds the twin on another commit than the one
 * staging serves refreshes it, once per staging commit and again after REFRESH_RETRY_SECONDS while it has not landed;
 * a reader's fresh check never does. The try is claimed in the record before it runs, so two checks never refresh at
 * once. Returns `{ failing }` (the last try failed, or never ended, and the twin is not on staging's commit: the
 * `twin_refresh` warning), or null with no twin bound or no token. A check that tries nothing (a reader's, one that
 * finds staging down, or one on a commit not tried yet) keeps the last try's result, so the warning and its start
 * time stand until a try lands or the twin is found on staging's commit.
 */
async function twinRefresh(env, now, health, deps, trigger) {
  if (!twinBound(env) || !refreshOn(env)) return null;
  const raw = await get(env, 'twin_refresh');
  let s = refreshState(raw);
  // A claim (`ok: null`) is no result: it carries the last one (`before`), so a check during the try reads that.
  const failed = (r) => !!r && (r.ok === false || (r.ok === null && (r.before === false || now - r.at >= REFRESH_RETRY_SECONDS)));
  const target = health.ok ? health.deploy : null;
  if (!target) return { failing: failed(s) };
  const twin = await (deps.twinCommit ?? twinCommit)(env);
  if (twin === target) return { failing: false };
  const tried = s?.target === target;
  const waiting = tried && now - s.at < REFRESH_RETRY_SECONDS;
  if (trigger === 'cron' && !waiting) {
    const claim = JSON.stringify({ target, at: now, ok: null, commit: null, code: null, error: null, ...(failed(s) ? { before: false } : {}) });
    const won = raw === null
      ? (await env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').bind('twin_refresh', claim).run()).meta.changes === 1
      : (await env.DB.prepare('UPDATE state SET value = ? WHERE key = ? AND value = ?').bind(claim, 'twin_refresh', raw).run()).meta.changes === 1;
    if (won) {
      const r = await (deps.refreshTwin ?? refreshTwin)(env, { wait: deps.wait });
      // Only codes, commits and a line in refresh.mjs's own words are kept, cut once more of the secrets' values.
      const cut = (x) => (typeof x === 'string' ? [env.UAT_REFRESH_TOKEN, env.UAT_REFRESH_ACCOUNT].reduce((t, v) => t.split(v).join('…'), x).slice(0, 200) : null);
      s = { target, at: now, ok: r?.ok === true, commit: typeof r?.commit === 'string' && /^[0-9a-f]{40}$/.test(r.commit) ? r.commit : null, code: cut(r?.code), error: cut(r?.error) };
      await env.DB.prepare('UPDATE state SET value = ? WHERE key = ? AND value = ?').bind(JSON.stringify(s), 'twin_refresh', claim).run();
      say('twin.refresh', { target, ok: s.ok, code: s.code });
      return { failing: !s.ok };
    }
  }
  return { failing: failed(s) };
}

/** The status page's view of the refresh: the last try, never a secret. */
function refreshView(env, raw, now) {
  if (!refreshOn(env)) return { on: false };
  const s = refreshState(raw);
  if (!s) return { on: true, last: null };
  const unfinished = s.ok === null && now - s.at >= REFRESH_RETRY_SECONDS;
  return { on: true, last: { target: s.target, tried_at: iso(s.at), ok: unfinished ? false : s.ok, commit: s.commit, code: unfinished ? 'TWIN_REFRESH_UNFINISHED' : s.code, error: s.error } };
}

/**
 * The signed-in run on the UAT twin, when the watcher has one: its row, and since when the twin's code is not
 * staging's. The step that writes runs once per commit the twin serves, also when a later step of that run failed.
 * `stale` marks a run not known to be on the commit staging serves (another commit, or none it could read), which
 * says nothing certain about staging. Null with no twin bound.
 * With UAT_MODEL_TURN "on", a scheduled check also sends one real model turn on each commit the twin serves until one
 * passes, within the caps of `claimed`; a reader's fresh check never spends one. `reply` is the last finished turn's
 * `{ ok, stale }`, also while another is in flight, and null while the switch is off or none has finished.
 */
async function signedInCheck(env, now, health, writes, deps, trigger) {
  if (!twinBound(env)) {
    writes.push(env.DB.prepare('DELETE FROM state WHERE key = ?').bind('twin_behind_since'));
    return null;
  }
  const passed = await get(env, 'uat_passed_commit');
  const on = replyOn(env);
  const stored = on ? await get(env, 'uat_reply') : null;
  let state = replyState(stored, now);
  // A try is claimed before it is spent: the record counts it, for its commit and its day, before the turn is sent,
  // and only the check whose swap lands may send. The clock is read at the claim, not at the check's start.
  let mine = null;
  const claim = async (commit) => {
    if (!on || trigger !== 'cron') return false;
    const at = deps.now ?? nowS();
    const next = claimed(replyState(stored, at), commit, at);
    if (!next) return false;
    const raw = JSON.stringify(next);
    if (!(await swapReply(env, stored, raw))) return false;
    mine = { raw, next };
    return true;
  };
  const run = await (deps.signedInRun ?? signedInRun)(env, { deep: (commit) => !!commit && commit !== passed, reply: claim }).catch(() => ({ ok: false, commit: null, failed: 'error', steps: [], reply: null }));
  if (run.deep && run.commit) writes.push(put(env, 'uat_passed_commit', run.commit));
  if (mine) {
    // Claimed but never sent (the walk stopped before the chat) still used the try: nothing is left in flight.
    const r = run.reply ?? { ok: false, code: 'REPLY_NOT_SENT' };
    const { commit, tried } = mine.next.flight;
    // The answer's time comes from the twin's ledger: kept only when it reads as a time now, so the record written
    // here is never one the next read calls broken.
    const at = time(r.at, deps.now ?? nowS()) ? r.at : null;
    const last = { commit, ok: r.ok === true, code: r.code ?? null, model: r.model ?? null, provider: r.provider ?? null, at, tried };
    state = { ...mine.next, flight: null, last, tries: { ...mine.next.tries, [commit]: { n: mine.next.tries[commit].n, ok: last.ok } } };
    // Written at once, over this check's own claim only; a lost write leaves the claim, which goes stale as failed.
    await swapReply(env, mine.raw, JSON.stringify(state)).catch(() => false);
  }
  writes.push(env.DB.prepare('INSERT OR REPLACE INTO uat (at, commit_sha, ok, failed, steps) VALUES (?, ?, ?, ?, ?)').bind(now, run.commit, run.ok ? 1 : 0, run.failed, JSON.stringify(run.steps)));
  let behindSince = num(await get(env, 'twin_behind_since'));
  // Only a twin known to serve staging's commit speaks for staging; an unknown commit on either side does not.
  const same = !!run.commit && run.commit === health.deploy;
  if (same) {
    behindSince = null;
    writes.push(env.DB.prepare('DELETE FROM state WHERE key = ?').bind('twin_behind_since'));
  } else if (health.deploy && behindSince === null) {
    behindSince = now;
    writes.push(put(env, 'twin_behind_since', now));
  }
  const last = on ? state.last : null;
  // A record that does not read is red whatever its last result: the check can spend nothing until it is repaired.
  const reply = on && state.broken ? { ok: false, stale: false } : last ? { ok: last.ok, stale: last.commit !== health.deploy } : null;
  return { ok: run.ok, stale: !same, behindSince, reply };
}

/**
 * Whether each route's model is still served, at no cost: every Workers AI model staging's `/health` names
 * (`models`) is looked up in Workers AI's model catalog through the watcher's `AI` binding (`models()`, a catalog
 * read that runs no model), once per commit staging serves and again after ROUTES_RECHECK_SECONDS. A model the
 * catalog no longer lists, or whose `planned_deprecation_date` has come, is one Cloudflare retired, which fails every
 * call on its route; a date ahead is recorded (`retires`) and warned about (routesJudged). A model on another
 * provider (Muse Ember on Meta) is not judged here: `model_reply` proves chat. A lookup that fails keeps the last
 * result and records when it failed (`failed_at`), and is tried again on the next check; a result not of staging's
 * commit, or older than ROUTES_STALE_SECONDS, is no check (routesJudged). The result,
 * `{ commit, at, models: { route: { model, listed, retires } }, failed_at }`, is one state row. Returns routesJudged's
 * reading for the verdict, or null with no `AI` binding.
 */
async function routeModels(env, now, health, writes) {
  if (!env.AI) return null;
  let stored = null;
  try {
    stored = JSON.parse((await get(env, 'route_models')) ?? 'null');
  } catch {
    stored = null;
  }
  const due = health.models && health.deploy && (!stored || stored.commit !== health.deploy || now - stored.at >= ROUTES_RECHECK_SECONDS);
  if (due) {
    try {
      const listed = new Map();
      for (const model of new Set(Object.values(health.models))) {
        if (!model.startsWith('@cf/')) continue;
        // Asked before the timer starts, so a binding that throws at once leaves no timer behind. An answer that is not
        // a list fails at `some`, as a failed lookup.
        const asked = env.AI.models({ search: model, per_page: 100 });
        let timer;
        const late = new Promise((_, no) => {
          timer = setTimeout(() => no(new Error('the catalog gave no answer in 10 s')), ROUTES_LOOKUP_MS);
        });
        const found = await Promise.race([asked, late]).finally(() => clearTimeout(timer));
        const hit = found.find((m) => m?.name === model);
        listed.set(model, { listed: !!hit, retires: hit ? retiresOf(hit) : null });
      }
      const models = Object.fromEntries(Object.entries(health.models).map(([route, model]) => [route, { model, ...(listed.get(model) ?? { listed: null, retires: null }) }]));
      stored = { commit: health.deploy, at: now, models, failed_at: stored?.failed_at ?? null };
    } catch (e) {
      say('routes.lookup_failed', { error: String(e).slice(0, 200) });
      stored = { commit: stored?.commit ?? null, at: stored?.at ?? null, models: stored?.models ?? null, failed_at: now };
    }
    writes.push(put(env, 'route_models', JSON.stringify(stored)));
  }
  return routesJudged(stored, health.deploy, now);
}

/** The status page's view of the model turns: the last finished one, the try in flight, and today's spend. */
function modelReply(s, staging, now) {
  const r = s.last;
  if (s.broken) {
    const kept = r ? { commit: r.commit, same_code_as_staging: r.commit === staging, model: r.model, provider: r.provider, answered_at: iso(r.at), tried_at: iso(r.tried), last_ok: r.ok } : {};
    return { on: true, ok: false, code: 'REPLY_RECORD_BROKEN', ...kept, in_flight: null, tries_today: null };
  }
  const head = r ? { ok: r.ok, commit: r.commit, same_code_as_staging: r.commit === staging, model: r.model, provider: r.provider, answered_at: iso(r.at), tried_at: iso(r.tried), attempts: s.tries[r.commit]?.n ?? null, code: r.code } : { ok: null };
  return { on: true, ...head, in_flight: s.flight ? { commit: s.flight.commit, since: iso(s.flight.tried) } : null, tries_today: s.day === utcDay(now) ? s.spent : 0 };
}

/** A check on a reader's ask, at most one a minute however many readers ask at once: the row update is the lock. */
export async function checkIfStale(env, deps = {}) {
  const now = deps.now ?? nowS();
  const last = await env.DB.prepare('SELECT at FROM checks ORDER BY at DESC LIMIT 1').first();
  if (last && now - last.at <= FRESH_AFTER_SECONDS) return false;
  const lock = await env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE CAST(state.value AS INTEGER) < ?').bind('fresh_at', String(now), now - FRESH_AFTER_SECONDS).run();
  if (lock.meta.changes !== 1) return false;
  try {
    await check(env, 'request', deps);
    return true;
  } catch (e) {
    say('check.failed', { error: String(e) });
    return false;
  }
}

/** What staging's tail reported, as rows: failures only, capped per call, and the heartbeat's time. */
export async function recordTail(env, items, deps = {}) {
  const now = deps.now ?? nowS();
  const rows = items.flatMap(failuresOf).slice(0, TAIL_ROWS_PER_CALL);
  const writes = rows.map((f) => env.DB.prepare('INSERT INTO failures (at, script, entrypoint, kind, outcome, status, path, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(now, f.script, f.entrypoint, f.kind, f.outcome, f.status, f.path, f.message));
  if (rows.length > 0 || items.some(isHeartbeat)) writes.push(put(env, 'tail_last_at', now));
  for (let i = 0; i < writes.length; i += BATCH) await env.DB.batch(writes.slice(i, i + BATCH));
  return rows.length;
}

/**
 * The route lookup as `/status` shows it, judged by routesJudged: `ok` false when a lookup of staging's commit found a
 * route's model gone, true only for a lookup of it younger than ROUTES_STALE_SECONDS (`checked`) that listed every
 * Workers AI model, and null otherwise. Each route's `listed` is true, false (retired, by the catalog or by its
 * retirement date), or null (another provider, not judged), and `retires` its planned retirement date or null.
 * `last_failed_at` is the last lookup that failed.
 */
function routesView(raw, staging, now) {
  let r = null;
  try {
    r = JSON.parse(raw ?? 'null');
  } catch {
    r = null;
  }
  const { checked, ok, models } = routesJudged(r, staging, now);
  const at = (t) => (Number.isFinite(t) ? iso(t) : null);
  const commit = typeof r?.commit === 'string' ? r.commit : null;
  return { ok, checked, checked_at: at(r?.at), commit, same_code_as_staging: !!commit && commit === staging, last_failed_at: at(r?.failed_at), models };
}

/** The verdict as `/status` publishes it: counts, commits and times, and nothing a failure said. */
export async function status(env, deps = {}) {
  const now = deps.now ?? nowS();
  const [last, alerts, deploys, hour, day, kinds, tailLastAt, mainSeenAt, uat, replied, routeRow, refreshRow, codeRow, codeBehind] = await Promise.all([
    env.DB.prepare('SELECT * FROM checks ORDER BY at DESC LIMIT 1').first(),
    env.DB.prepare('SELECT code, since FROM alerts ORDER BY since').all(),
    env.DB.prepare('SELECT sha, seen_at, live_at, lag_s FROM deploys ORDER BY seen_at DESC LIMIT 10').all(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 3600).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 86400).first(),
    env.DB.prepare('SELECT kind, COUNT(*) AS n FROM failures WHERE at > ? GROUP BY kind').bind(now - 86400).all(),
    get(env, 'tail_last_at'),
    get(env, 'main_seen_at'),
    // No twin, no signed-in verdict: an old row would read as today's, and an old database has no such table.
    twinBound(env) ? env.DB.prepare('SELECT at, commit_sha, ok, failed, steps FROM uat ORDER BY at DESC LIMIT 1').first().catch(() => null) : null,
    twinBound(env) && replyOn(env) ? get(env, 'uat_reply').then((v) => replyState(v, now)) : null,
    env.AI ? get(env, 'route_models') : null,
    twinBound(env) && refreshOn(env) ? get(env, 'twin_refresh') : null,
    get(env, 'code_main'),
    get(env, 'code_behind_since'),
  ]);
  const code = codeRead(codeRow);
  if (!last) return { ok: false, state: 'unknown', note: 'no check has run yet' };
  const codes = last.alerts ? last.alerts.split(',') : [];
  const red = last.state === 'red';
  return {
    ok: !red && now - last.at < 900,
    state: now - last.at < 900 ? last.state : 'stale',
    checked_at: iso(last.at),
    main: { commit: last.main, first_seen_at: iso(num(mainSeenAt)) },
    staging: { commit: last.staging, healthy: last.health_ok === 1, front_door: last.front_door_ok === 1, serves_main: !!last.main && last.main === last.staging },
    alerts: alerts.results.filter((a) => codes.includes(a.code)).map((a) => ({ code: a.code, since: iso(a.since) })),
    failures: { last_hour: hour?.n ?? 0, last_24h: day?.n ?? 0, by_kind_24h: Object.fromEntries(kinds.results.map((k) => [k.kind, k.n])) },
    tail: { last_event_at: iso(num(tailLastAt)) },
    signed_in: uat ? { ok: uat.ok === 1, checked_at: iso(uat.at), commit: uat.commit_sha, same_code_as_staging: !!uat.commit_sha && uat.commit_sha === last.staging, failed_step: uat.failed, steps_passed: JSON.parse(uat.steps).filter((s) => s.ok).length } : null,
    // Which model answered the last real turn on the twin, and when; `on: false` while UAT_MODEL_TURN is off.
    model_reply: !twinBound(env) ? null : !replyOn(env) ? { on: false } : modelReply(replied, last.staging, now),
    // Whether each route's model is still in Workers AI's catalog, on which commit and when; null with no `AI` binding.
    routes: !env.AI ? null : routesView(routeRow, last.staging, now),
    // The watcher's own refresh of the twin (D-0049): the last try, its commit and code; null with no twin.
    twin_refresh: !twinBound(env) ? null : refreshView(env, refreshRow, now),
    // Whether the watcher runs main's own watcher code (code.mjs): null while main's head has not been read; the
    // commit that reading was of; and since when it has run other code (`watcher_behind` after half an hour).
    watcher: { same_code_as_main: code && code.main === last.main ? code.code === CODE : null, main_read: code?.main ?? null, behind_since: iso(num(codeBehind)) },
    merges: deploys.results.map((d) => ({ commit: d.sha, seen_at: iso(d.seen_at), live_at: iso(d.live_at), seconds_to_live: d.lag_s })),
  };
}
