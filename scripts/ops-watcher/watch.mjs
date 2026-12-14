// The watcher's two jobs over its D1 database: run one check and write what it found, and read the verdict back.
// Everything that touches the network comes in through `env` or `deps`, so node --test drives it against SQLite.
import { failuresOf, isHeartbeat, mainFromRefs, readFrontDoor, readHealth, verdict } from './logic.mjs';
import { MAX_ATTEMPTS, PENDING_SECONDS, replyOn } from './reply.mjs';
import { signedInRun } from './uat.mjs';

const KEEP_DAYS = 14;
const FRESH_AFTER_SECONDS = 60;
const TAIL_ROWS_PER_CALL = 200;
const BATCH = 50;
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
 * The last model turn the watcher claimed (reply.mjs), as stored: `{ commit, attempts, ok, code, model, provider, at,
 * tried }`. `ok` is null while the try is in flight; one that stayed so past PENDING_SECONDS ended without a result
 * (a crash or a lost write) and reads as failed, so it neither blocks the next try nor hides from the alerts.
 */
const replyRecord = (v, now) => {
  try {
    const r = JSON.parse(v ?? 'null');
    if (!r || typeof r.commit !== 'string') return null;
    return r.ok === null && now - r.tried > PENDING_SECONDS ? { ...r, ok: false, code: 'REPLY_UNFINISHED' } : r;
  } catch {
    return null;
  }
};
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
  const signedIn = await signedInCheck(env, now, health, writes, deps);
  const errors = await env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 3600).first();
  const tailSince = num(await get(env, 'tail_last_at')) ?? startedAt;
  const v = verdict({ now, main, behindSince, health, frontDoor, errorsLastHour: errors?.n ?? 0, tailSince, githubReachable: fetched !== null, signedIn, reply: signedIn?.reply ?? null });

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

/**
 * The signed-in run on the UAT twin, when the watcher has one: its row, and since when the twin's code is not
 * staging's. The step that writes runs once per commit the twin serves, also when a later step of that run failed.
 * `stale` marks a run not known to be on the commit staging serves (another commit, or none it could read), which
 * says nothing certain about staging. Null with no twin bound.
 * With UAT_MODEL_TURN "on", the run also sends one real model turn on each commit the twin serves until one passes,
 * at most MAX_ATTEMPTS times a commit; `reply` is the last one's `{ ok, stale }`, null while the switch is off.
 */
async function signedInCheck(env, now, health, writes, deps) {
  if (!twinBound(env)) {
    writes.push(env.DB.prepare('DELETE FROM state WHERE key = ?').bind('twin_behind_since'));
    return null;
  }
  const passed = await get(env, 'uat_passed_commit');
  const on = replyOn(env);
  const stored = on ? await get(env, 'uat_reply') : null;
  let last = replyRecord(stored, now);
  // A try is claimed before it is spent: the record names it, counted, before the turn is sent, and only the check
  // whose swap lands may send. A try in flight (ok null) blocks the next on its commit until it ends or goes stale.
  let claimed = null;
  const claim = async (commit) => {
    // signedInRun asks only with a commit the twin named (uat.mjs).
    if (!on || (last && last.commit === commit && (last.ok !== false || last.attempts >= MAX_ATTEMPTS))) return false;
    const next = { commit, attempts: last?.commit === commit ? last.attempts + 1 : 1, ok: null, code: null, model: null, provider: null, at: null, tried: now };
    const raw = JSON.stringify(next);
    if (!(await swapReply(env, stored, raw))) return false;
    claimed = { raw, next };
    return true;
  };
  const run = await (deps.signedInRun ?? signedInRun)(env, { deep: (commit) => !!commit && commit !== passed, reply: claim }).catch(() => ({ ok: false, commit: null, failed: 'error', steps: [], reply: null }));
  if (run.deep && run.commit) writes.push(put(env, 'uat_passed_commit', run.commit));
  if (claimed) {
    // Claimed but never sent (the walk stopped before the chat) still used the try: nothing is left in flight.
    const r = run.reply ?? { ok: false, code: 'REPLY_NOT_SENT' };
    last = { ...claimed.next, ok: r.ok === true, code: r.code ?? null, model: r.model ?? null, provider: r.provider ?? null, at: r.at ?? null };
    // Written at once, over this check's own claim only; a lost write leaves the claim, which goes stale as failed.
    await swapReply(env, claimed.raw, JSON.stringify(last)).catch(() => false);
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
  return { ok: run.ok, stale: !same, behindSince, reply: on && last && last.ok !== null ? { ok: last.ok, stale: last.commit !== health.deploy } : null };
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

/** The verdict as `/status` publishes it: counts, commits and times, and nothing a failure said. */
export async function status(env, deps = {}) {
  const now = deps.now ?? nowS();
  const [last, alerts, deploys, hour, day, kinds, tailLastAt, mainSeenAt, uat, replied] = await Promise.all([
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
    twinBound(env) && replyOn(env) ? get(env, 'uat_reply').then((v) => replyRecord(v, now)) : null,
  ]);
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
    model_reply: !twinBound(env) ? null : !replyOn(env) ? { on: false } : replied ? { on: true, ok: replied.ok, commit: replied.commit, same_code_as_staging: replied.commit === last.staging, model: replied.model, provider: replied.provider, answered_at: iso(replied.at), tried_at: iso(replied.tried), attempts: replied.attempts, code: replied.code } : { on: true, ok: null },
    merges: deploys.results.map((d) => ({ commit: d.sha, seen_at: iso(d.seen_at), live_at: iso(d.live_at), seconds_to_live: d.lag_s })),
  };
}
