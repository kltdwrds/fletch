// fletch-ops: watches fletch's staging deploy from Cloudflare's side. Every five minutes it compares the commit
// staging serves with main's head, reads the signed-out front door, and counts the failures staging's own tail
// reports. `/status` publishes the verdict as counts, commits and times only: no hostnames and no log text.
// The failures themselves stay in the D1 database, which only the account can read.
import { failuresOf, isHeartbeat, mainFromRefs, readFrontDoor, readHealth, verdict } from './logic.mjs';

const KEEP_DAYS = 14;
const FRESH_AFTER_SECONDS = 60;
const nowS = () => Math.floor(Date.now() / 1000);
const iso = (s) => (s === null || s === undefined ? null : new Date(s * 1000).toISOString());
const say = (event, fields) => console.log(JSON.stringify({ event, ...fields }));

async function mainHead(env) {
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

async function check(env, trigger) {
  const now = nowS();
  const [fetched, healthRaw, root, login] = await Promise.all([
    mainHead(env),
    staging(env, '/health').catch((e) => ({ status: 0, body: String(e) })),
    staging(env, '/', { accept: 'text/html' }).catch(() => ({ status: 0 })),
    staging(env, '/login', { accept: 'text/html' }).catch(() => ({ status: 0 })),
  ]);
  const health = readHealth(healthRaw.status, healthRaw.body);
  const frontDoor = readFrontDoor(root, login);

  const known = await get(env, 'main');
  const main = fetched ?? known;
  let mainSeenAt = Number(await get(env, 'main_seen_at')) || null;
  const writes = [];
  if (fetched && fetched !== known) {
    mainSeenAt = now;
    writes.push(put(env, 'main', fetched), put(env, 'main_seen_at', now));
    writes.push(env.DB.prepare('INSERT OR IGNORE INTO deploys (sha, seen_at) VALUES (?, ?)').bind(fetched, now));
  }
  if (main && health.deploy === main) {
    // The first check that finds main's head live closes that merge's row with how long it took.
    writes.push(env.DB.prepare('UPDATE deploys SET live_at = ?, lag_s = ? - seen_at WHERE sha = ? AND live_at IS NULL').bind(now, now, main));
  }
  const errors = await env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 3600).first();
  const tailLastAt = Number(await get(env, 'tail_last_at')) || null;
  const v = verdict({ now, main, mainSeenAt, health, frontDoor, errorsLastHour: errors?.n ?? 0, tailLastAt, githubReachable: fetched !== null });

  writes.push(
    env.DB.prepare('INSERT INTO checks (at, trigger, main, staging, health_ok, front_door_ok, state, alerts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(now, trigger, main, health.deploy, health.ok ? 1 : 0, frontDoor.ok ? 1 : 0, v.state, v.alerts.map((a) => a.code).join(',')),
  );
  // An alert keeps the time it first fired until a check finds it gone.
  const active = new Set(v.alerts.map((a) => a.code));
  for (const code of active) writes.push(env.DB.prepare('INSERT OR IGNORE INTO alerts (code, since) VALUES (?, ?)').bind(code, now));
  writes.push(env.DB.prepare(`DELETE FROM alerts WHERE code NOT IN (${[...active].map(() => '?').join(',') || "''"})`).bind(...active));
  if (new Date(now * 1000).getUTCMinutes() < 5) {
    const cutoff = now - KEEP_DAYS * 86400;
    writes.push(env.DB.prepare('DELETE FROM checks WHERE at < ?').bind(cutoff), env.DB.prepare('DELETE FROM failures WHERE at < ?').bind(cutoff));
  }
  await env.DB.batch(writes);
  say('check', { trigger, state: v.state, alerts: [...active], main, staging: health.deploy });
  return v;
}

async function status(env) {
  const now = nowS();
  const [last, alerts, deploys, hour, day, kinds, tailLastAt, mainSeenAt] = await Promise.all([
    env.DB.prepare('SELECT * FROM checks ORDER BY at DESC LIMIT 1').first(),
    env.DB.prepare('SELECT code, since FROM alerts ORDER BY since').all(),
    env.DB.prepare('SELECT sha, seen_at, live_at, lag_s FROM deploys ORDER BY seen_at DESC LIMIT 10').all(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 3600).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE at > ?').bind(now - 86400).first(),
    env.DB.prepare('SELECT kind, COUNT(*) AS n FROM failures WHERE at > ? GROUP BY kind').bind(now - 86400).all(),
    get(env, 'tail_last_at'),
    get(env, 'main_seen_at'),
  ]);
  if (!last) return { ok: false, state: 'unknown', note: 'no check has run yet' };
  const codes = last.alerts ? last.alerts.split(',') : [];
  const red = last.state === 'red';
  return {
    ok: !red && now - last.at < 900,
    state: now - last.at < 900 ? last.state : 'stale',
    checked_at: iso(last.at),
    main: { commit: last.main, first_seen_at: iso(Number(mainSeenAt) || null) },
    staging: { commit: last.staging, healthy: last.health_ok === 1, front_door: last.front_door_ok === 1, serves_main: !!last.main && last.main === last.staging },
    alerts: alerts.results.filter((a) => codes.includes(a.code)).map((a) => ({ code: a.code, since: iso(a.since) })),
    failures: { last_hour: hour?.n ?? 0, last_24h: day?.n ?? 0, by_kind_24h: Object.fromEntries(kinds.results.map((k) => [k.kind, k.n])) },
    tail: { last_event_at: iso(Number(tailLastAt) || null) },
    merges: deploys.results.map((d) => ({ commit: d.sha, seen_at: iso(d.seen_at), live_at: iso(d.live_at), seconds_to_live: d.lag_s })),
  };
}

export default {
  async scheduled(_controller, env) {
    await check(env, 'cron');
  },

  async tail(items, env) {
    const now = nowS();
    const writes = [];
    for (const item of items) {
      for (const f of failuresOf(item)) {
        writes.push(env.DB.prepare('INSERT INTO failures (at, script, entrypoint, kind, outcome, status, path, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(now, f.script, f.entrypoint, f.kind, f.outcome, f.status, f.path, f.message));
      }
    }
    // A burst of failures is capped per batch; the heartbeat always fits.
    const batch = writes.slice(0, 49);
    if (writes.length > 0 || items.some(isHeartbeat)) batch.push(put(env, 'tail_last_at', now));
    if (batch.length > 0) await env.DB.batch(batch);
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return Response.json({ code: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    if (url.pathname === '/' || url.pathname === '/status') {
      if (url.searchParams.get('fresh') === '1') {
        const last = await env.DB.prepare('SELECT at FROM checks ORDER BY at DESC LIMIT 1').first();
        if (!last || nowS() - last.at > FRESH_AFTER_SECONDS) await check(env, 'request');
      }
      return Response.json(await status(env), { headers: { 'cache-control': 'no-store' } });
    }
    return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
  },
};
