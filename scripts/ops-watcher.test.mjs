import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { CODE } from './ops-watcher/code.mjs';
import { failuresOf, isHeartbeat, LAG_RED_SECONDS, mainFromRefs, ROUTES_RECHECK_SECONDS, readFrontDoor, readHealth, retiresOf, TAIL_SILENT_SECONDS, TWIN_BEHIND_SECONDS, verdict, WATCHER_BEHIND_SECONDS } from './ops-watcher/logic.mjs';
import { check, checkIfStale, mainCode, REFRESH_RETRY_SECONDS, recordTail, status } from './ops-watcher/watch.mjs';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const healthy = (deploy) => readHealth(200, JSON.stringify({ ok: true, deploy, render: true, objects: ['Person'] }));
const door = { ok: true };
const base = { now: 10_000, main: A, behindSince: null, health: healthy(A), frontDoor: door, errorsLastHour: 0, tailSince: 9_990, githubReachable: true };

describe('fletch-ops watcher rules', () => {
  it('reads main from a ref advertisement and nothing from noise', () => {
    const adv = `001e# service=git-upload-pack\n0000015f${B} HEAD\0multi_ack symref=HEAD:refs/heads/main\n003d${A} refs/heads/main\n0044${B} refs/heads/maintenance\n0000`;
    assert.equal(mainFromRefs(adv), A);
    assert.equal(mainFromRefs('<html>rate limited</html>'), null);
  });

  it('reads a health answer, and survives one that is not JSON', () => {
    assert.deepEqual(healthy(A), { ok: true, status: 200, deploy: A, render: true, objects: 1, models: null });
    const models = { chat: 'muse-ember-1.1', job: '@cf/zai-org/glm-5.3-flash' };
    assert.deepEqual(readHealth(200, JSON.stringify({ ok: true, deploy: A, models })).models, models);
    for (const bad of [[], {}, { chat: 5 }, { 'Bad Route': 'm' }, { chat: 'has space' }, 'x']) {
      assert.equal(readHealth(200, JSON.stringify({ ok: true, deploy: A, models: bad })).models, null, JSON.stringify(bad));
    }
    // A catalog hit's retirement date: the property's day, 'unknown' in another shape, null without one.
    const hit = (value) => ({ name: 'm', properties: [{ property_id: 'other', value: '1999-01-01' }, { property_id: 'planned_deprecation_date', value }] });
    assert.deepEqual(
      [hit('2026-11-20'), hit('2026-11-20T00:00:00Z'), hit(20261120), hit('Nov 20'), { name: 'm' }, { name: 'm', properties: { planned_deprecation_date: '2026-11-20' } }].map(retiresOf),
      ['2026-11-20', '2026-11-20', 'unknown', 'unknown', null, null],
    );
    // At most 20 routes, so one check makes at most 20 catalog searches.
    const routes = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`r${i}`, `@cf/m/${i}`]));
    assert.deepEqual(readHealth(200, JSON.stringify({ ok: true, deploy: A, models: routes(20) })).models, routes(20));
    assert.equal(readHealth(200, JSON.stringify({ ok: true, deploy: A, models: routes(21) })).models, null);
    assert.equal(readHealth(200, '<html>').ok, false);
    assert.equal(readHealth(500, JSON.stringify({ ok: true, deploy: A })).ok, false);
    assert.equal(readHealth(200, JSON.stringify({ ok: true, deploy: 'main' })).deploy, null);
  });

  it('wants the front door to redirect to a sign-in page', () => {
    const login = { status: 200, contentType: 'text/html; charset=utf-8', body: '<h1>Sign in to fletch</h1>' };
    assert.equal(readFrontDoor({ status: 302, location: '/login' }, login).ok, true);
    assert.equal(readFrontDoor({ status: 200, location: null }, login).ok, false);
    assert.equal(readFrontDoor({ status: 302, location: '/login' }, { status: 500 }).ok, false);
  });

  it('is green when staging serves main', () => {
    assert.deepEqual(verdict(base), { ok: true, state: 'green', alerts: [] });
  });

  it('calls a new merge deploying, then late once the window has passed', () => {
    const behind = { ...base, health: healthy(B), behindSince: 9_000 };
    assert.equal(verdict(behind).state, 'deploying');
    assert.equal(verdict(behind).ok, true);
    const late = verdict({ ...behind, now: 9_000 + LAG_RED_SECONDS + 1 });
    assert.deepEqual([late.ok, late.state, late.alerts[0].code], [false, 'red', 'deploy_late']);
  });

  it('is red when staging is down or its front door is broken', () => {
    assert.equal(verdict({ ...base, health: readHealth(0, 'timeout') }).alerts[0].code, 'staging_down');
    assert.equal(verdict({ ...base, frontDoor: { ok: false } }).alerts[0].code, 'front_door');
  });

  it('warns without going red on failures, a silent tail and an unreachable GitHub', () => {
    const v = verdict({ ...base, errorsLastHour: 2, tailSince: base.now - TAIL_SILENT_SECONDS - 1, githubReachable: false });
    assert.equal(v.ok, true);
    assert.deepEqual(v.alerts.map((a) => a.code), ['errors', 'tail_silent', 'github_unreachable']);
  });

  it('does not judge the lag while main cannot be read, since the stored head may be the stale side', () => {
    const v = verdict({ ...base, health: healthy(B), behindSince: 1, githubReachable: false });
    assert.deepEqual([v.ok, v.alerts.map((a) => a.code)], [true, ['github_unreachable']]);
  });

  it('turns a tail item into one row per failure and keeps the query string out', () => {
    const clean = { scriptName: 'fletch-pv-1', outcome: 'ok', exceptions: [], logs: [{ level: 'log', message: ['hi'] }], event: { request: { url: 'https://h/health?x=1' }, response: { status: 200 } } };
    assert.deepEqual(failuresOf(clean), []);
    assert.equal(isHeartbeat(clean), true);
    const bad = { scriptName: 'fletch-pv-1', outcome: 'exception', exceptions: [{ name: 'TypeError', message: 'boom' }], logs: [{ level: 'error', message: [{ event: 'identity.unavailable' }] }], event: { request: { url: 'https://h/api/chat?token=secret' }, response: { status: 500 } } };
    const rows = failuresOf(bad);
    assert.deepEqual(rows.map((r) => r.kind), ['outcome', 'exception', 'log', 'http5xx']);
    assert.ok(rows.every((r) => r.path === '/api/chat'));
    assert.equal(rows[1].message, 'TypeError: boom');
    assert.equal(isHeartbeat(bad), false);
    assert.deepEqual(failuresOf({ outcome: 'ok', event: { scheduledTime: 1 } }), []);
  });
});

/** A D1 database's surface over SQLite in memory: enough for the watcher's prepare, bind, first, all, run and batch. */
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./ops-watcher/schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    first: async () => db.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...params).changes) } }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())), raw: db };
}

/** A watcher's env over a staging that serves `world.live` and a GitHub whose main is `world.main`. */
function world(start) {
  // `mainCode` is main's watcher fingerprint as GitHub would give it: this checkout's own unless a test sets one, null
  // when it cannot be read.
  const w = { ...start, calls: 0, codeReads: 0 };
  const STAGING = {
    fetch: async (url) => {
      const path = new URL(url).pathname;
      if (path === '/health') return w.live ? Response.json({ ok: true, deploy: w.live, render: true, objects: [], ...(w.models ? { models: w.models } : {}) }) : new Response('down', { status: 503 });
      if (path === '/') return new Response(null, { status: 302, headers: { location: '/login' } });
      return new Response('<h1>Sign in</h1>', { headers: { 'content-type': 'text/html' } });
    },
  };
  w.env = { DB: fakeD1(), STAGING, REPO: 'o/r' };
  w.at = (now) => ({
    now,
    mainHead: async () => {
      w.calls += 1;
      return w.main;
    },
    mainCode: async () => {
      w.codeReads += 1;
      return w.mainCode === undefined ? CODE : w.mainCode;
    },
  });
  w.merges = async (now) => Object.fromEntries((await status(w.env, { now })).merges.map((m) => [m.commit, m.seconds_to_live]));
  return w;
}

describe('fletch-ops watcher over its database', () => {
  const C = 'c'.repeat(40);
  const T = 1_000_000;

  it('times each merge, also one that a later merge overtook before it went live', async () => {
    const w = world({ main: A, live: A });
    assert.equal((await check(w.env, 'cron', w.at(T))).state, 'green');
    w.main = B;
    assert.equal((await check(w.env, 'cron', w.at(T + 300))).state, 'deploying');
    w.main = C;
    await check(w.env, 'cron', w.at(T + 600));
    w.live = B;
    assert.equal((await check(w.env, 'cron', w.at(T + 900))).state, 'deploying');
    w.live = C;
    assert.equal((await check(w.env, 'cron', w.at(T + 1200))).state, 'green');
    assert.deepEqual(await w.merges(T + 1200), { [A]: 0, [B]: 600, [C]: 600 });
  });

  it('calls staging late when merges keep coming and it never catches up', async () => {
    const w = world({ main: A, live: A });
    await check(w.env, 'cron', w.at(T));
    const beat = { outcome: 'ok', event: { request: { url: 'https://h/health' }, response: { status: 200 } } };
    let v;
    for (let i = 1; i <= 6; i++) {
      w.main = String(i).repeat(40);
      await recordTail(w.env, [beat], { now: T + i * 300 });
      v = await check(w.env, 'cron', w.at(T + i * 300));
    }
    assert.deepEqual([v.ok, v.alerts.map((a) => a.code)], [false, ['deploy_late']]);
    const s = await status(w.env, { now: T + 1800 });
    assert.equal(s.alerts[0].since, new Date((T + 300) * 1000).toISOString());
    w.live = w.main;
    assert.equal((await check(w.env, 'cron', w.at(T + 2000))).state, 'green');
    assert.deepEqual((await status(w.env, { now: T + 2000 })).alerts, []);
  });

  it('warns when the tail never reports at all, and stops once it does', async () => {
    const w = world({ main: A, live: A });
    await check(w.env, 'cron', w.at(T));
    const quiet = await check(w.env, 'cron', w.at(T + TAIL_SILENT_SECONDS + 1));
    assert.deepEqual(quiet.alerts.map((a) => a.code), ['tail_silent']);
    await recordTail(w.env, [{ outcome: 'ok', event: { request: { url: 'https://h/health' }, response: { status: 200 } } }], { now: T + 1300 });
    assert.deepEqual((await check(w.env, 'cron', w.at(T + 1500))).alerts, []);
  });

  it('counts what the tail reports and publishes counts only', async () => {
    const w = world({ main: A, live: A });
    const bad = { scriptName: 's', outcome: 'exception', exceptions: [{ name: 'E', message: 'secret words' }], event: { request: { url: 'https://h/api/x?t=1' }, response: { status: 500 } } };
    assert.equal(await recordTail(w.env, Array(120).fill(bad), { now: T }), 200);
    const v = await check(w.env, 'cron', w.at(T + 10));
    assert.deepEqual(v.alerts.map((a) => a.code), ['errors']);
    const s = await status(w.env, { now: T + 10 });
    assert.deepEqual(s.failures, { last_hour: 200, last_24h: 200, by_kind_24h: { exception: 67, http5xx: 66, outcome: 67 } });
    assert.doesNotMatch(JSON.stringify(s), /secret words|api\/x|"s"/);
    assert.equal((await status(w.env, { now: T + 10 + 900 })).state, 'stale');
  });

  it('runs one check however many readers ask for a fresh one at once', async () => {
    const w = world({ main: A, live: A });
    const ran = await Promise.all([1, 2, 3, 4].map(() => checkIfStale(w.env, w.at(T))));
    assert.deepEqual([ran.filter(Boolean).length, w.calls], [1, 1]);
    assert.equal(await checkIfStale(w.env, w.at(T + 30)), false);
    assert.equal(await checkIfStale(w.env, w.at(T + 61)), true);
  });

  it('is red while staging is down and keeps the clock it had', async () => {
    const w = world({ main: A, live: null });
    const v = await check(w.env, 'cron', w.at(T));
    assert.deepEqual([v.ok, v.alerts.map((a) => a.code)], [false, ['staging_down']]);
    assert.equal((await status(w.env, { now: T })).staging.healthy, false);
  });

  it('signs in to the twin on every check, goes red when that fails, and says when the twin trails staging', async () => {
    const w = world({ main: A, live: A });
    assert.equal((await status(w.env, { now: T })).signed_in ?? null, null);
    await check(w.env, 'cron', w.at(T));
    assert.equal((await status(w.env, { now: T })).signed_in, null);

    const twin = { commit: A, ok: true, deepRuns: 0 };
    w.env.UAT = {};
    w.env.UAT_PASSKEY = 'key';
    const at = (now) => ({
      ...w.at(now),
      signedInRun: async (_env, { deep }) => {
        const went = deep(twin.commit);
        if (went) twin.deepRuns += 1;
        return twin.ok ? { ok: true, commit: twin.commit, failed: null, deep: went, steps: [{ name: 'sign_in', ok: true }] } : { ok: false, commit: twin.commit, failed: 'sign_in', steps: [{ name: 'sign_in', ok: false }] };
      },
    });
    assert.equal((await check(w.env, 'cron', at(T + 300))).state, 'green');
    await check(w.env, 'cron', at(T + 600));
    assert.equal(twin.deepRuns, 1);
    assert.deepEqual((await status(w.env, { now: T + 600 })).signed_in, { ok: true, checked_at: new Date((T + 600) * 1000).toISOString(), commit: A, same_code_as_staging: true, failed_step: null, steps_passed: 1 });

    twin.ok = false;
    const red = await check(w.env, 'cron', at(T + 900));
    assert.deepEqual([red.state, red.alerts.map((a) => a.code)], ['red', ['signed_in']]);
    assert.equal((await status(w.env, { now: T + 900 })).signed_in.failed_step, 'sign_in');
    twin.ok = true;

    // Staging moves on to B; the twin still holds A until someone refreshes it.
    w.main = B;
    w.live = B;
    assert.equal((await check(w.env, 'cron', at(T + 1200))).state, 'green');
    // A failure on code staging no longer serves may already be fixed there: it warns and does not turn the verdict red.
    twin.ok = false;
    const stale = await check(w.env, 'cron', at(T + 1210));
    assert.deepEqual([stale.ok, stale.state, stale.alerts.map((a) => a.code)], [true, 'green', ['tail_silent', 'signed_in']]);
    twin.ok = true;
    const late = await check(w.env, 'cron', at(T + 1200 + TWIN_BEHIND_SECONDS + 1));
    assert.deepEqual([late.ok, late.alerts.map((a) => a.code)], [true, ['tail_silent', 'twin_behind']]);
    assert.equal((await status(w.env, { now: T + 1200 + TWIN_BEHIND_SECONDS + 1 })).signed_in.same_code_as_staging, false);
    twin.commit = B;
    const fresh = await check(w.env, 'cron', at(T + 1500 + TWIN_BEHIND_SECONDS));
    assert.deepEqual(fresh.alerts.map((a) => a.code), ['tail_silent']);
    assert.equal(twin.deepRuns, 2);

    // A twin that cannot say which commit it serves (gone, or not yet proven) speaks for nobody: a failure only
    // warns, the status page does not call it staging's code, and the clock on the twin runs.
    twin.commit = null;
    twin.ok = false;
    const unknown = await check(w.env, 'cron', at(T + 1800 + TWIN_BEHIND_SECONDS));
    assert.deepEqual([unknown.ok, unknown.state, unknown.alerts.map((a) => a.code)], [true, 'green', ['tail_silent', 'signed_in']]);
    assert.equal((await status(w.env, { now: T + 1800 + TWIN_BEHIND_SECONDS })).signed_in.same_code_as_staging, false);
    const lost = await check(w.env, 'cron', at(T + 1801 + 2 * TWIN_BEHIND_SECONDS));
    assert.deepEqual([lost.ok, lost.alerts.map((a) => a.code)], [true, ['tail_silent', 'signed_in', 'twin_behind']]);
    assert.equal(twin.deepRuns, 2);

    // Unbound again, the watcher stops publishing the old run and forgets how long the twin trailed.
    w.env.UAT = undefined;
    await check(w.env, 'cron', w.at(T + 2100 + 2 * TWIN_BEHIND_SECONDS));
    assert.equal((await status(w.env, { now: T + 2100 + 2 * TWIN_BEHIND_SECONDS })).signed_in, null);
  });

  it('refreshes the twin to staging\'s commit on a scheduled check, once a commit, warns when that fails, and never shows its token (D-0049)', async (t) => {
    const TOKEN = `planted-${'s3cr3t'.repeat(6)}`;
    const ACCOUNT = 'fedcba9876543210'.repeat(2);
    const logs = t.mock.method(console, 'log', () => {});
    const w = world({ main: A, live: A });
    const twin = { commit: A, refreshes: 0, answer: null, hold: null };
    Object.assign(w.env, { UAT: {}, UAT_PASSKEY: 'key', UAT_REFRESH_TOKEN: TOKEN, UAT_REFRESH_ACCOUNT: ACCOUNT });
    const at = (now) => ({
      ...w.at(now),
      twinCommit: async () => twin.commit,
      signedInRun: async () => ({ ok: true, commit: twin.commit, failed: null, deep: false, steps: [{ name: 'sign_in', ok: true }] }),
      refreshTwin: async (env) => {
        assert.equal(env.UAT_REFRESH_TOKEN, TOKEN);
        twin.refreshes += 1;
        if (twin.hold) await twin.hold;
        // A failure that quotes both secrets, which the watcher must cut before it keeps or shows anything.
        if (twin.answer === 'fail') return { ok: false, commit: null, code: 'TWIN_REFRESH_FAILED', error: `GET /workers/scripts answered 403 for ${TOKEN} on ${ACCOUNT}` };
        twin.commit = w.live;
        return { ok: true, commit: w.live, code: null, error: null };
      },
    });
    const codes = async (now, trigger = 'cron') => (await check(w.env, trigger, at(now))).alerts.map((a) => a.code).filter((c) => c !== 'tail_silent');

    // On staging's commit already: nothing to do.
    assert.deepEqual(await codes(T), []);
    assert.deepEqual([twin.refreshes, (await status(w.env, { now: T })).twin_refresh], [0, { on: true, last: null }]);

    // Staging moves to B: a reader's fresh check refreshes nothing; the next scheduled one does, once.
    w.main = B;
    w.live = B;
    await codes(T + 60, 'request');
    assert.equal(twin.refreshes, 0);
    assert.deepEqual(await codes(T + 300), []);
    assert.equal(twin.refreshes, 1);
    const shown = await status(w.env, { now: T + 300 });
    assert.deepEqual([shown.signed_in.same_code_as_staging, shown.twin_refresh.last.ok, shown.twin_refresh.last.commit], [true, true, B]);
    await codes(T + 600);
    assert.equal(twin.refreshes, 1, 'a twin on staging\'s commit is left alone');

    // Staging moves to C and the refresh fails: a warning at once, no second try inside the retry window, then one.
    w.main = C;
    w.live = C;
    twin.answer = 'fail';
    assert.deepEqual(await codes(T + 900), ['twin_refresh']);
    assert.deepEqual(await codes(T + 1200), ['twin_refresh']);
    assert.deepEqual(await codes(T + 900 + REFRESH_RETRY_SECONDS - 1, 'request'), ['twin_refresh']);
    assert.equal(twin.refreshes, 2);
    const failed = (await status(w.env, { now: T + 1200 })).twin_refresh.last;
    assert.deepEqual([failed.ok, failed.code, failed.target], [false, 'TWIN_REFRESH_FAILED', C]);
    twin.answer = null;
    assert.deepEqual(await codes(T + 900 + REFRESH_RETRY_SECONDS), []);
    assert.deepEqual([twin.refreshes, twin.commit], [3, C]);

    // Two scheduled checks at once on a new commit: one refresh.
    w.main = A;
    w.live = A;
    let release;
    twin.hold = new Promise((r) => {
      release = r;
    });
    const both = Promise.all([check(w.env, 'cron', at(T + 5000)), check(w.env, 'cron', at(T + 5001))]);
    await new Promise((r) => setTimeout(r, 20));
    release();
    await both;
    twin.hold = null;
    assert.equal(twin.refreshes, 4);

    // A try that never ended (the watcher died in it) warns once the retry window is over, and is tried again.
    w.main = B;
    w.live = B;
    w.env.DB.raw.prepare("UPDATE state SET value = ? WHERE key = 'twin_refresh'").run(JSON.stringify({ target: B, at: T + 6000, ok: null, commit: null, code: null, error: null }));
    assert.deepEqual(await codes(T + 6000 + REFRESH_RETRY_SECONDS, 'request'), ['twin_refresh']);
    assert.equal((await status(w.env, { now: T + 6000 + REFRESH_RETRY_SECONDS })).twin_refresh.last.code, 'TWIN_REFRESH_UNFINISHED');
    assert.deepEqual(await codes(T + 6000 + REFRESH_RETRY_SECONDS + 1), []);
    assert.equal(twin.refreshes, 5);

    // Neither secret anywhere: not on /status, not in any row, not in any log line.
    twin.answer = 'fail';
    w.main = C;
    w.live = C;
    await codes(T + 9000);
    const rows = ['state', 'checks', 'alerts', 'uat'].map((table) => w.env.DB.raw.prepare(`SELECT * FROM ${table}`).all());
    const seen = JSON.stringify([await status(w.env, { now: T + 9000 }), rows, logs.mock.calls.map((c) => c.arguments)]);
    assert.ok(seen.includes('TWIN_REFRESH_FAILED') && seen.includes('answered 403'));
    assert.deepEqual([TOKEN, ACCOUNT].filter((v) => seen.includes(v)), []);

    // Without the token there is no refresh and no warning; the page says it is off.
    delete w.env.UAT_REFRESH_TOKEN;
    await codes(T + 9000 + REFRESH_RETRY_SECONDS);
    assert.deepEqual([twin.refreshes, (await status(w.env, { now: T + 9000 + REFRESH_RETRY_SECONDS })).twin_refresh], [6, { on: false }]);
  });

  it("keeps twin_refresh listed, with its since, through checks that try no refresh, until a try lands", async () => {
    // A reader's check (?fresh=1) that first saw a new staging commit dropped the warning and its start time, since only
    // a scheduled check tries a refresh; the issue was then closed and reopened on the next scheduled check.
    const D = 'd'.repeat(40);
    const w = world({ main: B, live: B });
    const twin = { commit: A, answer: 'fail', hold: null };
    Object.assign(w.env, { UAT: {}, UAT_PASSKEY: 'key', UAT_REFRESH_TOKEN: 'a-token-of-twenty-or-more', UAT_REFRESH_ACCOUNT: 'fedcba9876543210'.repeat(2) });
    const at = (now) => ({
      ...w.at(now),
      twinCommit: async () => twin.commit,
      signedInRun: async () => ({ ok: true, commit: twin.commit, failed: null, deep: false, steps: [] }),
      refreshTwin: async () => {
        if (twin.hold) await twin.hold;
        if (twin.answer === 'fail') return { ok: false, commit: null, code: 'TWIN_REFRESH_FAILED', error: 'refused' };
        twin.commit = w.live;
        return { ok: true, commit: w.live, code: null, error: null };
      },
    });
    const listed = async (now, trigger = 'cron') => {
      await check(w.env, trigger, at(now));
      return (await status(w.env, { now })).alerts.filter((a) => a.code === 'twin_refresh');
    };
    const first = await listed(T);
    assert.equal(first.length, 1);
    w.main = C;
    w.live = C;
    assert.deepEqual(await listed(T + 120, 'request'), first, "a reader's check on a commit not tried yet");
    w.live = null;
    assert.deepEqual(await listed(T + 180, 'request'), first, 'a check with staging down');
    w.live = C;
    assert.deepEqual(await listed(T + 300), first, 'the scheduled try of C fails too: the same outage');
    // Staging moves to D and a reader's check comes while the scheduled try of D is in flight: its claim is no result.
    w.main = D;
    w.live = D;
    let release;
    twin.hold = new Promise((r) => {
      release = r;
    });
    const trying = check(w.env, 'cron', at(T + 600));
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(await listed(T + 620, 'request'), first, "a reader's check while a try is in flight");
    release();
    await trying;
    twin.hold = null;
    assert.deepEqual((await status(w.env, { now: T + 620 })).alerts.filter((a) => a.code === 'twin_refresh'), first, 'the try in flight fails too');
    twin.answer = null;
    assert.deepEqual(await listed(T + 600 + REFRESH_RETRY_SECONDS), [], 'a try that lands ends it');
    // After a try that landed, a try in flight is no failure either.
    w.main = A;
    w.live = A;
    twin.hold = new Promise((r) => {
      release = r;
    });
    const next = check(w.env, 'cron', at(T + 900 + REFRESH_RETRY_SECONDS));
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(await listed(T + 920 + REFRESH_RETRY_SECONDS, 'request'), [], "a reader's check while a try after a success is in flight");
    release();
    await next;
  });

  it("says whether it runs main's watcher code, and warns when it has not for half an hour", async () => {
    const w = world({ main: A, live: A });
    const read = (now) => status(w.env, { now }).then((s) => s.watcher);
    const codes = async (now, trigger = 'cron') => (await check(w.env, trigger, w.at(now))).alerts.map((a) => a.code).filter((c) => c !== 'tail_silent');
    // Main's fingerprint cannot be read yet: nothing is judged, and no clock starts.
    w.mainCode = null;
    assert.deepEqual(await codes(T - 2 * WATCHER_BEHIND_SECONDS), []);
    assert.deepEqual(await codes(T - 1), []);
    assert.deepEqual(await read(T - 1), { same_code_as_main: null, main_read: null, behind_since: null });
    w.mainCode = undefined;
    assert.deepEqual(await codes(T), []);
    assert.deepEqual(await read(T), { same_code_as_main: true, main_read: A, behind_since: null });
    assert.equal(w.codeReads, 3);
    await codes(T + 300);
    assert.equal(w.codeReads, 3, "main's fingerprint is read once a commit");

    // A merge that changes the watcher: the page says so at once, and the warning follows after half an hour.
    w.main = B;
    w.mainCode = 'f'.repeat(64);
    assert.deepEqual(await codes(T + 600), ['deploying']);
    assert.deepEqual(await read(T + 600), { same_code_as_main: false, main_read: B, behind_since: new Date((T + 600) * 1000).toISOString() });
    // main moves on and its fingerprint cannot be read: the reading stays as it was, neither cleared nor restarted.
    w.main = C;
    w.live = C;
    w.mainCode = null;
    assert.deepEqual(await codes(T + 600 + WATCHER_BEHIND_SECONDS - 1, 'request'), []);
    assert.deepEqual(await read(T + 600 + WATCHER_BEHIND_SECONDS - 1), { same_code_as_main: null, main_read: B, behind_since: new Date((T + 600) * 1000).toISOString() });
    assert.deepEqual(await codes(T + 600 + WATCHER_BEHIND_SECONDS + 1), ['watcher_behind']);
    w.mainCode = 'f'.repeat(64);
    assert.deepEqual(await codes(T + 2700), ['watcher_behind']);
    // The watcher is deployed from main: its own fingerprint is main's, and the warning ends.
    w.mainCode = CODE;
    w.main = A;
    w.live = A;
    assert.deepEqual(await codes(T + 3000), []);
    assert.deepEqual(await read(T + 3000), { same_code_as_main: true, main_read: A, behind_since: null });
  });

  it('sends no model turn while the switch is off, and one per commit, at most three tries, once it is on', async () => {
    const w = world({ main: A, live: A });
    w.env.UAT = {};
    w.env.UAT_PASSKEY = 'key';
    const twin = { commit: A, answer: { ok: true, code: null, model: 'ember-1.1', provider: 'meta', at: T }, sent: [] };
    const at = (now) => ({
      ...w.at(now),
      signedInRun: async (_env, { deep, reply }) => {
        deep(twin.commit);
        const send = (await reply(twin.commit)) === true;
        if (send) twin.sent.push(twin.commit);
        return { ok: true, commit: twin.commit, failed: null, deep: false, steps: [{ name: 'sign_in', ok: true }], reply: send ? { ...twin.answer } : null };
      },
    });

    // Off (unset, or anything but exactly "on"): no turn is ever asked for, and the page says the check is off.
    for (const value of [undefined, '', 'true', 'ON', 'on ', 'yes']) {
      w.env.UAT_MODEL_TURN = value;
      const v = await check(w.env, 'cron', at(T));
      assert.ok(!v.alerts.some((a) => a.code === 'model_reply'));
      assert.deepEqual((await status(w.env, { now: T })).model_reply, { on: false });
    }
    assert.deepEqual(twin.sent, []);

    // On: one turn on A, and none again once it passed.
    w.env.UAT_MODEL_TURN = 'on';
    assert.deepEqual((await status(w.env, { now: T })).model_reply, { on: true, ok: null, in_flight: null, tries_today: 0 });
    await check(w.env, 'cron', at(T + 300));
    await check(w.env, 'cron', at(T + 600));
    assert.deepEqual(twin.sent, [A]);
    const read = (await status(w.env, { now: T + 600 })).model_reply;
    assert.deepEqual(read, { on: true, ok: true, commit: A, same_code_as_staging: true, model: 'ember-1.1', provider: 'meta', answered_at: new Date(T * 1000).toISOString(), tried_at: new Date((T + 300) * 1000).toISOString(), attempts: 1, code: null, in_flight: null, tries_today: 1 });

    // A new commit on the twin and staging that fails: red on staging's own commit, retried until the third try.
    w.main = B;
    w.live = B;
    twin.commit = B;
    twin.answer = { ok: false, code: 'REPLY_TIMEOUT', model: null, provider: null, at: null };
    const red = await check(w.env, 'cron', at(T + 900));
    assert.deepEqual([red.ok, red.state], [false, 'red']);
    assert.ok(red.alerts.some((a) => a.code === 'model_reply'));
    await check(w.env, 'cron', at(T + 1200));
    await check(w.env, 'cron', at(T + 1500));
    await check(w.env, 'cron', at(T + 1800));
    assert.deepEqual(twin.sent, [A, B, B, B]);
    assert.deepEqual(((s) => [s.ok, s.attempts, s.code])((await status(w.env, { now: T + 1800 })).model_reply), [false, 3, 'REPLY_TIMEOUT']);

    // Staging moves on while the twin still holds B: the old failure only warns.
    w.main = C;
    w.live = C;
    const stale = await check(w.env, 'cron', at(T + 2100));
    assert.equal(stale.state, 'green');
    assert.ok(stale.alerts.some((a) => a.code === 'model_reply'));
    assert.equal((await status(w.env, { now: T + 2100 })).model_reply.same_code_as_staging, false);
    assert.deepEqual(twin.sent, [A, B, B, B]);

    // Switched off again: no turn, and no alert from the old record.
    w.env.UAT_MODEL_TURN = undefined;
    twin.commit = C;
    const off = await check(w.env, 'cron', at(T + 2400));
    assert.ok(!off.alerts.some((a) => a.code === 'model_reply'));
    assert.deepEqual(twin.sent, [A, B, B, B]);
  });

  /** A watcher with the switch on over a twin whose commit and answer the test sets; `held` runs wait on `gate`. */
  function replyWorld() {
    const w = world({ main: A, live: A });
    Object.assign(w.env, { UAT: {}, UAT_PASSKEY: 'key', UAT_MODEL_TURN: 'on' });
    const twin = { commit: A, ok: true, sent: [] };
    twin.gate = Promise.resolve();
    twin.entered = () => {};
    twin.at = (now, held = false) => ({
      ...w.at(now),
      signedInRun: async (_env, { reply }) => {
        const send = (await reply(twin.commit)) === true;
        if (send) twin.sent.push(twin.commit);
        if (held) {
          twin.entered();
          await twin.gate;
        }
        const answer = send ? { ok: twin.ok, code: twin.ok ? null : 'REPLY_TIMEOUT', model: twin.ok ? 'm' : null, provider: null, at: 'answeredAt' in twin ? twin.answeredAt : now } : null;
        return { ok: true, commit: twin.commit, failed: null, deep: false, steps: [{ name: 'sign_in', ok: true }], reply: answer };
      },
    });
    // Holds the next held runs once they have claimed (or not) their turn; `twin.inside` resolves when one is there.
    twin.hold = () => {
      let release;
      twin.gate = new Promise((done) => {
        release = done;
      });
      twin.inside = new Promise((done) => {
        twin.entered = done;
      });
      return release;
    };
    return { w, twin };
  }

  it('sends one turn when scheduled checks overlap, on the first claim and on one over an earlier record', async () => {
    const { w, twin } = replyWorld();
    let release = twin.hold();
    const first = Promise.all([check(w.env, 'cron', twin.at(T, true)), check(w.env, 'cron', twin.at(T, true))]);
    await Promise.resolve();
    release();
    await first;
    assert.deepEqual(twin.sent, [A]);

    // A record exists now: both read it, both try to swap it, one lands.
    twin.commit = B;
    release = twin.hold();
    const second = Promise.all([check(w.env, 'cron', twin.at(T + 300, true)), check(w.env, 'cron', twin.at(T + 300, true))]);
    await Promise.resolve();
    release();
    await second;
    assert.deepEqual(twin.sent, [A, B]);
    assert.equal((await status(w.env, { now: T + 300 })).model_reply.tries_today, 2);
  });

  it('never spends a turn on a reader\'s fresh check, nor on a twin that names no commit', async () => {
    const { w, twin } = replyWorld();
    await check(w.env, 'request', twin.at(T));
    twin.commit = null;
    await check(w.env, 'cron', twin.at(T + 300));
    assert.deepEqual(twin.sent, []);
    twin.commit = A;
    await check(w.env, 'cron', twin.at(T + 600));
    assert.deepEqual(twin.sent, [A]);
  });

  it('keeps showing the last finished turn while the next is in flight', async () => {
    const { w, twin } = replyWorld();
    twin.ok = false;
    assert.ok((await check(w.env, 'cron', twin.at(T))).alerts.some((a) => a.code === 'model_reply'));
    const release = twin.hold();
    const flying = check(w.env, 'cron', twin.at(T + 300, true));
    await twin.inside;
    assert.deepEqual(twin.sent, [A, A], 'the held check sent its turn and is still running');
    const beside = await check(w.env, 'cron', twin.at(T + 360));
    assert.deepEqual([beside.state, beside.alerts.some((a) => a.code === 'model_reply')], ['red', true]);
    assert.deepEqual((await status(w.env, { now: T + 360 })).model_reply.in_flight, { commit: A, since: new Date((T + 300) * 1000).toISOString() });
    release();
    await flying;
    assert.deepEqual(twin.sent, [A, A], 'the check beside it sent nothing');
  });

  it('remembers at most twenty commits, so the record stays small', async () => {
    const { w, twin } = replyWorld();
    for (let i = 0; i < 25; i++) {
      twin.commit = String(i % 10).repeat(39) + 'abcdefghijklmnopqrstuvwxy'[i];
      await check(w.env, 'cron', twin.at(T + i * 86_400));
    }
    const kept = JSON.parse((await w.env.DB.prepare('SELECT value FROM state WHERE key = ?').bind('uat_reply').first()).value).tries;
    assert.equal(Object.keys(kept).length, 20);
    assert.ok(twin.commit in kept);
  });

  it('spends at most three turns a commit and six a day, however the twin\'s commit flips', async () => {
    const { w, twin } = replyWorld();
    twin.ok = false;
    const C = 'c'.repeat(40);
    const day = 86_400 * 12;
    const flips = [A, B, C, A, B, A, C, B, A, C, B, A, C];
    for (const [i, c] of flips.entries()) {
      twin.commit = c;
      await check(w.env, 'cron', twin.at(day + i * 600));
    }
    const count = (c) => twin.sent.filter((x) => x === c).length;
    assert.equal(twin.sent.length, 6, 'the day cap');
    // The next day, each commit may use what is left of its three, and no more.
    for (const [i, c] of flips.entries()) {
      twin.commit = c;
      await check(w.env, 'cron', twin.at(day + 86_400 + i * 600));
    }
    assert.deepEqual([count(A), count(B), count(C)], [3, 3, 3]);
    assert.equal(twin.sent.length, 9);
  });

  it('keeps the cap when every result write fails', async () => {
    const { w, twin } = replyWorld();
    w.main = B;
    w.live = B;
    twin.commit = B;
    twin.ok = false;
    const prepare = w.env.DB.prepare.bind(w.env.DB);
    w.env.DB.prepare = (sql) => {
      const st = prepare(sql);
      if (!sql.startsWith('UPDATE state')) return st;
      const bind = st.bind;
      return { ...st, bind: (...p) => (JSON.parse(p[0]).flight === null ? { run: async () => Promise.reject(new Error('lost')) } : bind(...p)) };
    };
    // The first claim inserts; its result is an update over the claim, and it is lost.
    await check(w.env, 'cron', twin.at(T));
    // Two minutes on, that try is still in flight: no second turn, and no alert yet.
    const flight = await check(w.env, 'cron', twin.at(T + 120));
    assert.deepEqual([twin.sent.length, flight.alerts.some((a) => a.code === 'model_reply')], [1, false]);
    // Ten minutes on it is still in flight; past fifteen it ended without a result, counts as failed, and the next goes.
    await check(w.env, 'cron', twin.at(T + 600));
    assert.equal(twin.sent.length, 1);
    await check(w.env, 'cron', twin.at(T + 901));
    assert.equal(twin.sent.length, 2);
    for (let i = 2; i < 12; i++) await check(w.env, 'cron', twin.at(T + i * 960));
    assert.equal(twin.sent.length, 3);
    const end = T + 12 * 960;
    const read = (await status(w.env, { now: end })).model_reply;
    assert.deepEqual([read.ok, read.attempts, read.code, read.commit], [false, 3, 'REPLY_UNFINISHED', B]);
    const v = await check(w.env, 'cron', twin.at(end));
    assert.deepEqual([v.state, v.alerts.some((a) => a.code === 'model_reply')], ['red', true]);
    assert.equal(twin.sent.length, 3);
  });

  it('counts a try in flight from its claim, not from the start of its check', async () => {
    const { w, twin } = replyWorld();
    let clock = T;
    const at = () => {
      const deps = twin.at(T);
      return {
        ...deps,
        get now() {
          return clock;
        },
        signedInRun: async (env, opts) => {
          clock = T + 240;
          // It claims the try, then (like a crash) never sends: only the claim's time decides when it is taken over.
          return deps.signedInRun(env, {
            ...opts,
            reply: async (c) => {
              await opts.reply(c);
              return false;
            },
          });
        },
      };
    };
    // The walk takes four minutes to reach its claim, and its result write is lost.
    const prepare = w.env.DB.prepare.bind(w.env.DB);
    w.env.DB.prepare = (sql) => (sql.startsWith('UPDATE state') ? { bind: () => ({ run: async () => Promise.reject(new Error('lost')) }) } : prepare(sql));
    await check(w.env, 'cron', at());
    assert.equal((await status(w.env, { now: T + 240 })).model_reply.in_flight.since, new Date((T + 240) * 1000).toISOString());
    // Fifteen minutes after the check began but not after the claim: still in flight, nothing more is sent.
    clock = T + 900 + 60;
    await check(w.env, 'cron', twin.at(T + 960));
    assert.equal(twin.sent.length, 0);
    assert.notEqual((await status(w.env, { now: T + 960 })).model_reply.in_flight, null);
  });

  it('claims nothing over a record that does not read, nor over one whose day is past the clock\'s', async () => {
    for (const bad of ['{not json', '{"tries":[]}', '{"tries":{},"spent":"0","day":null}', 'null', '[]']) {
      const { w, twin } = replyWorld();
      await w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', bad).run();
      await check(w.env, 'cron', twin.at(T));
      assert.deepEqual(twin.sent, [], bad);
    }
    const { w, twin } = replyWorld();
    twin.ok = false;
    const day = 86_400 * 20;
    await check(w.env, 'cron', twin.at(day));
    twin.commit = B;
    await check(w.env, 'cron', twin.at(day - 3600));
    // An hour behind is past AHEAD_SECONDS, so the record reads as broken; the midnight test holds the clock that waits.
    assert.deepEqual(twin.sent, [A], 'a clock an hour behind the record\'s day spends nothing');
    await check(w.env, 'cron', twin.at(day + 600));
    assert.deepEqual(twin.sent, [A, B]);
  });

  it('spends nothing over a record that parses but is out of range, and shows it red, keeping the last result', async () => {
    const day = new Date(T * 1000).toISOString().slice(0, 10);
    const last = { commit: A, ok: false, code: 'MODEL_CALL_FAILED', model: null, provider: null, at: null, tried: T - 60 };
    const base = { day, spent: 1, tries: { [A]: { n: 1, ok: false } }, last, flight: null };
    const bad = [
      ['spent below zero', { spent: -100 }],
      ['spent not whole', { spent: 2.5 }],
      ['spent with no day', { day: null, spent: 1 }],
      ['day not a date', { day: 12345 }],
      ['day a short string', { day: '0' }],
      ['day a list holding the date', { day: [day], spent: 6 }],
      ['day after the clock', { day: '2099-01-01' }],
      ['tries a list', { tries: [] }],
      ['n below one', { tries: { [A]: { n: -10, ok: false } } }],
      ['n not a number', { tries: { [A]: { n: 'x', ok: false } } }],
      ['ok not a boolean', { tries: { [A]: { n: 1, ok: 'yes' } } }],
      ['n zero', { tries: { [A]: { n: 0, ok: false } } }],
      ['n not whole', { tries: { [A]: { n: 1.5, ok: false } } }],
      ['a try not an object', { tries: { [A]: 5 } }],
      ['a try null', { tries: { [A]: null } }],
      ['a commit key empty', { tries: { '': { n: 1, ok: false } } }],
      ['a commit key all digits', { tries: { 5: { n: 1, ok: false } } }],
      ['a commit key too long', { tries: { ['a'.repeat(65)]: { n: 1, ok: false } } }],
      ['flight time not a time', { flight: { commit: A, tried: 'abc' } }],
      ['flight time zero', { flight: { commit: A, tried: 0 } }],
      ['flight time a numeric string', { flight: { commit: A, tried: String(T - 60) } }],
      ['flight time infinite', { flight: { commit: A, tried: 'INF' } }],
      ['flight time past any date', { flight: { commit: A, tried: 1e13 } }],
      ['flight ten years ahead', { flight: { commit: A, tried: T + 10 * 365 * 86_400 } }],
      ['flight time in milliseconds', { flight: { commit: A, tried: T * 1000 } }],
      ['flight commit not a commit', { flight: { commit: 5, tried: T - 60 } }],
      ['last time not a time', { last: { ...last, tried: 'abc' } }, false],
      ['last time past any date', { last: { ...last, tried: 1e13 } }, false],
      ['last answer time not a time', { last: { ...last, at: 'x' } }, false],
      ['last answer time past any date', { last: { ...last, at: 1e13 } }, false],
      ['last code too long', { last: { ...last, code: 'X'.repeat(81) } }, false],
    ];
    for (const [label, patch, keepsLast = true] of bad) {
      const { w, twin } = replyWorld();
      // 'INF' stands for a number JSON reads as Infinity, which JSON.stringify cannot write.
      const raw = JSON.stringify({ ...base, ...patch }).replace('"INF"', '1e999');
      await w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', raw).run();
      // A whole day of checks, on the record's commit and on others.
      for (let i = 0; i < 24; i++) {
        twin.commit = [A, B][i % 2];
        await check(w.env, 'cron', twin.at(T + i * 3600));
      }
      assert.deepEqual(twin.sent, [], label);
      const v = await check(w.env, 'cron', twin.at(T + 24 * 3600));
      assert.deepEqual([v.state, v.alerts.find((a) => a.code === 'model_reply')?.level], ['red', 'red'], label);
      const read = (await status(w.env, { now: T + 24 * 3600 })).model_reply;
      assert.deepEqual([read.ok, read.code], [false, 'REPLY_RECORD_BROKEN'], label);
      // The last result is kept when it still reads, so the red it showed never turns into "never ran".
      if (keepsLast) assert.deepEqual([read.commit, read.last_ok], [A, false], label);
    }
  });

  it("keeps a commit's count when it is the oldest of more than twenty remembered", async () => {
    const { w, twin } = replyWorld();
    twin.ok = false;
    const day = new Date(T * 1000).toISOString().slice(0, 10);
    const tries = { [A]: { n: 2, ok: false } };
    for (let i = 0; i < 20; i++) tries[`x${i}`] = { n: 1, ok: false };
    await w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', JSON.stringify({ day, spent: 0, tries, last: null, flight: null })).run();
    const errors = [];
    for (let i = 0; i < 10; i++) await check(w.env, 'cron', twin.at(T + i * 600)).catch((e) => errors.push(e));
    assert.deepEqual([errors, twin.sent], [[], [A]], 'one more try on A, its third, and no more');
    const kept = JSON.parse((await w.env.DB.prepare('SELECT value FROM state WHERE key = ?').bind('uat_reply').first()).value).tries;
    assert.deepEqual([Object.keys(kept).length, kept[A]], [20, { n: 3, ok: false }]);
    // A commit tried again from the middle of the list becomes the newest, so the next trim cuts others first.
    const mid = replyWorld();
    mid.twin.ok = false;
    const order = { x0: { n: 1, ok: false }, [A]: { n: 1, ok: false } };
    for (let i = 1; i < 19; i++) order[`x${i}`] = { n: 1, ok: false };
    await mid.w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', JSON.stringify({ day, spent: 0, tries: order, last: null, flight: null })).run();
    await check(mid.w.env, 'cron', mid.twin.at(T));
    const after = JSON.parse((await mid.w.env.DB.prepare('SELECT value FROM state WHERE key = ?').bind('uat_reply').first()).value).tries;
    assert.deepEqual([Object.keys(after).at(-1), after[A].n], [A, 2]);
  });

  it('shows no red when a check that began just before midnight reads a turn claimed just after', async () => {
    const { w, twin } = replyWorld();
    const midnight = 86_400 * 12;
    const day = new Date((midnight + 60) * 1000).toISOString().slice(0, 10);
    const last = { commit: A, ok: true, code: null, model: 'm', provider: null, at: midnight + 60, tried: midnight + 50 };
    await w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', JSON.stringify({ day, spent: 1, tries: { [A]: { n: 1, ok: true } }, last, flight: null })).run();
    const v = await check(w.env, 'request', twin.at(midnight - 30));
    assert.equal(v.alerts.some((a) => a.code === 'model_reply'), false);
    const read = (await status(w.env, { now: midnight - 30 })).model_reply;
    assert.deepEqual([read.ok, read.code, read.attempts], [true, null, 1]);
    // That clock, still on the day before, claims nothing over the new day's record: its count never restarts.
    const full = replyWorld();
    full.twin.commit = B;
    await full.w.env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?)').bind('uat_reply', JSON.stringify({ day, spent: 6, tries: { [A]: { n: 1, ok: true } }, last, flight: null })).run();
    await check(full.w.env, 'cron', full.twin.at(midnight - 30));
    assert.deepEqual(full.twin.sent, []);
  });

  it('keeps an answer time from the ledger only when it reads as a time, so the record it writes stays whole', async () => {
    for (const at of [0, -5, T * 1_000_000, T + 3600, 'x', null]) {
      const { w, twin } = replyWorld();
      twin.answeredAt = at;
      await check(w.env, 'cron', twin.at(T));
      const v = await check(w.env, 'cron', twin.at(T + 300));
      const read = (await status(w.env, { now: T + 300 })).model_reply;
      assert.deepEqual([twin.sent, v.alerts.some((a) => a.code === 'model_reply'), read.ok, read.code, read.answered_at], [[A], false, true, null, null], String(at));
    }
    const { w, twin } = replyWorld();
    twin.answeredAt = T - 5;
    await check(w.env, 'cron', twin.at(T));
    assert.equal((await status(w.env, { now: T + 300 })).model_reply.answered_at, new Date((T - 5) * 1000).toISOString());
  });

  it('claims no turn for a commit the twin names as digits alone', async () => {
    const { w, twin } = replyWorld();
    twin.commit = '1234567';
    await check(w.env, 'cron', twin.at(T));
    assert.deepEqual(twin.sent, []);
  });

  it('records a claimed turn the walk never sent as a failed try', async () => {
    const w = world({ main: A, live: A });
    Object.assign(w.env, { UAT: {}, UAT_PASSKEY: 'key', UAT_MODEL_TURN: 'on' });
    const at = (now) => ({
      ...w.at(now),
      signedInRun: async (_env, { reply }) => {
        await reply(A);
        return { ok: false, commit: A, failed: 'opens_a_chat', deep: false, steps: [{ name: 'opens_a_chat', ok: false }], reply: null };
      },
    });
    const v = await check(w.env, 'cron', at(T));
    assert.deepEqual(v.alerts.map((a) => a.code), ['signed_in', 'model_reply']);
    assert.deepEqual(((s) => [s.ok, s.attempts, s.code])((await status(w.env, { now: T })).model_reply), [false, 1, 'REPLY_NOT_SENT']);
  });

  it('opens a chat once per commit also when a later step of that run failed', async () => {
    const w = world({ main: A, live: A });
    w.env.UAT = {};
    w.env.UAT_PASSKEY = 'key';
    let deepRuns = 0;
    const at = (now) => ({
      ...w.at(now),
      signedInRun: async (_env, { deep }) => {
        const went = deep(A);
        if (went) deepRuns += 1;
        return { ok: false, commit: A, failed: 'sign_out', deep: went, steps: [{ name: 'opens_a_chat', ok: went }, { name: 'sign_out', ok: false }] };
      },
    });
    assert.equal((await check(w.env, 'cron', at(T))).state, 'red');
    await check(w.env, 'cron', at(T + 300));
    assert.equal(deepRuns, 1);
  });

  /** `/status`'s route lookup as [ok, checked, when it last succeeded, when it last failed]. */
  const pick = (r) => [r.ok, r.checked, r.checked_at, r.last_failed_at];
  /** A verdict's route_model alerts as [code, level]; a long quiet clock also raises tail_silent, which is not these tests'. */
  const routeAlerts = (v) => v.alerts.filter((a) => a.code === 'route_model').map((a) => [a.code, a.level]);

  /** A watcher with an `AI` binding whose catalog lists `w.catalog`, logging each search, over staging's `w.models`. */
  function routeWorld() {
    const w = world({ main: A, live: A });
    w.models = { chat: 'muse-ember-1.1', job: '@cf/zai-org/glm-5.3-flash', verifier: '@cf/zai-org/glm-5.3-flash', embedding: '@cf/baai/bge-base-en-v1.5' };
    w.catalog = ['@cf/baai/bge-base-en-v1.5', '@cf/zai-org/glm-5.3', '@cf/zai-org/glm-5.3-flash-next'];
    w.searched = [];
    // A model's planned_deprecation_date, as the catalog's hit carries it.
    w.retires = {};
    w.env.AI = {
      models: async ({ search }) => {
        w.searched.push(search);
        if (w.catalogDown) throw new Error('catalog down');
        return w.catalog.filter((n) => n.includes(search)).map((name) => (w.retires[name] ? { name, properties: [{ property_id: 'planned_deprecation_date', value: w.retires[name] }] } : { name }));
      },
    };
    return w;
  }

  it('looks each route\'s Workers AI model up in the catalog, red when one is gone, at no cost and once a commit', async () => {
    const w = routeWorld();
    const v = await check(w.env, 'cron', w.at(T));
    assert.deepEqual([v.state, v.alerts.map((a) => [a.code, a.level])], ['red', [['route_model', 'red']]]);
    // Each distinct Workers AI model once; the Meta model is not looked up; a name that only contains it is no match.
    assert.deepEqual(w.searched.sort(), ['@cf/baai/bge-base-en-v1.5', '@cf/zai-org/glm-5.3-flash']);
    const r = (await status(w.env, { now: T })).routes;
    assert.deepEqual(r, {
      ok: false,
      checked: true,
      checked_at: new Date(T * 1000).toISOString(),
      commit: A,
      same_code_as_staging: true,
      last_failed_at: null,
      models: {
        chat: { model: 'muse-ember-1.1', listed: null, retires: null },
        job: { model: '@cf/zai-org/glm-5.3-flash', listed: false, retires: null },
        verifier: { model: '@cf/zai-org/glm-5.3-flash', listed: false, retires: null },
        embedding: { model: '@cf/baai/bge-base-en-v1.5', listed: true, retires: null },
      },
    });
    // The next checks on the same commit read the stored result, until the recheck is due.
    await check(w.env, 'cron', w.at(T + 300));
    assert.equal(w.searched.length, 2);
    await check(w.env, 'cron', w.at(T + ROUTES_RECHECK_SECONDS));
    assert.equal(w.searched.length, 4);
    // A deploy that moves the routes to listed models is looked up at once and clears the alert.
    w.models = { ...w.models, job: '@cf/zai-org/glm-5.3', verifier: '@cf/zai-org/glm-5.3' };
    w.live = B;
    w.main = B;
    const fixed = await check(w.env, 'cron', w.at(T + ROUTES_RECHECK_SECONDS + 300));
    assert.equal(fixed.alerts.some((a) => a.code === 'route_model'), false);
    assert.equal((await status(w.env, { now: T + ROUTES_RECHECK_SECONDS + 300 })).routes.ok, true);
  });

  it('counts a model past its retirement date as gone even when the catalog lists it, and warns of a date ahead', async () => {
    // T is 1970-01-12 13:46 UTC.
    const flash = '@cf/zai-org/glm-5.3-flash';
    const past = routeWorld();
    past.catalog.push(flash);
    past.retires[flash] = '1970-01-12';
    assert.deepEqual(routeAlerts(await check(past.env, 'cron', past.at(T))), [['route_model', 'red']]);
    const p = (await status(past.env, { now: T })).routes;
    assert.deepEqual([p.ok, p.models.job, p.models.embedding], [false, { model: flash, listed: false, retires: '1970-01-12' }, { model: '@cf/baai/bge-base-en-v1.5', listed: true, retires: null }]);

    // A date ahead: listed, fine, and a warning that the date is coming.
    const ahead = routeWorld();
    ahead.catalog.push(flash);
    ahead.retires[flash] = '1970-01-13';
    const v = await check(ahead.env, 'cron', ahead.at(T));
    assert.deepEqual(v.alerts.map((a) => [a.code, a.level]), [['route_retiring', 'warn']]);
    const a = (await status(ahead.env, { now: T })).routes;
    assert.deepEqual([a.ok, a.models.job, a.models.verifier.retires], [true, { model: flash, listed: true, retires: '1970-01-13' }, '1970-01-13']);
    // The day comes while every lookup fails: the stored date alone turns it red, on the watcher's own clock.
    ahead.catalogDown = true;
    // 1970-01-13 00:00 UTC, ten hours after the last good lookup, inside its twelve.
    const midnight = 12 * 86400;
    assert.deepEqual(routeAlerts(await check(ahead.env, 'cron', ahead.at(midnight - 60))), []);
    const after = await check(ahead.env, 'cron', ahead.at(midnight + 60));
    assert.deepEqual([routeAlerts(after), after.alerts.some((x) => x.code === 'route_retiring')], [[['route_model', 'red']], false]);
    assert.equal((await status(ahead.env, { now: midnight + 60 })).routes.models.job.listed, false);

    // A date in a shape it cannot read is still a warning, never fine and quiet.
    const odd = routeWorld();
    odd.catalog.push(flash);
    odd.retires[flash] = 'soon';
    assert.deepEqual((await check(odd.env, 'cron', odd.at(T))).alerts.map((x) => x.code), ['route_retiring']);
    assert.equal((await status(odd.env, { now: T })).routes.models.job.retires, 'unknown');
  });

  it('reads lookups that keep failing as not checked, a warning, and never as fine; a gone model stays red', async () => {
    const iso = (t) => new Date(t * 1000).toISOString();
    const w = routeWorld();
    w.catalog.push('@cf/zai-org/glm-5.3-flash');
    await check(w.env, 'cron', w.at(T));
    // Every lookup from here on fails, staging still on the same commit: each check tries again and says when it failed.
    w.catalogDown = true;
    const recheck = T + ROUTES_RECHECK_SECONDS;
    assert.deepEqual(routeAlerts(await check(w.env, 'cron', w.at(recheck))), []);
    assert.deepEqual(pick((await status(w.env, { now: recheck })).routes), [true, true, iso(T), iso(recheck)]);
    // Half a day, as the runbook says.
    const late = T + 12 * 60 * 60 + 300;
    const v = await check(w.env, 'cron', w.at(late));
    assert.deepEqual(routeAlerts(v), [['route_model', 'warn']]);
    const r = (await status(w.env, { now: late })).routes;
    assert.deepEqual(pick(r), [null, false, iso(T), iso(late)]);
    assert.equal(r.same_code_as_staging, true);
    // The catalog answers again: the next check looks up and clears the warning.
    w.catalogDown = false;
    assert.deepEqual(routeAlerts(await check(w.env, 'cron', w.at(late + 300))), []);
    assert.deepEqual(pick((await status(w.env, { now: late + 300 })).routes), [true, true, iso(late + 300), iso(late)]);

    // A model found gone stays red however long the lookups fail after it: it does not come back.
    const gone = routeWorld();
    await check(gone.env, 'cron', gone.at(T));
    gone.catalogDown = true;
    assert.deepEqual(routeAlerts(await check(gone.env, 'cron', gone.at(late))), [['route_model', 'red']]);
    assert.deepEqual(pick((await status(gone.env, { now: late })).routes), [false, false, iso(T), iso(late)]);

    // Staging moved on and the lookup fails: the old commit's result is no check, and its gone model is not this one's.
    gone.live = B;
    gone.main = B;
    assert.deepEqual(routeAlerts(await check(gone.env, 'cron', gone.at(late + 300))), [['route_model', 'warn']]);
    const moved = (await status(gone.env, { now: late + 300 })).routes;
    assert.deepEqual([moved.ok, moved.checked, moved.commit, moved.same_code_as_staging], [null, false, A, false]);
  });

  it('counts a catalog that throws at once, answers without a list or never answers as a failed lookup', { timeout: 5000 }, async (t) => {
    const at = (w) => [(w.alerts ?? []).map((a) => a.code)];
    for (const answer of [
      () => {
        throw new Error('binding gone');
      },
      async () => ({ result: [] }),
      () => {
        // A search that never answers: the lookup gives up at its own limit, which the mocked clock reaches just after
        // the lookup starts its timer.
        queueMicrotask(() => t.mock.timers.tick(10_000));
        return new Promise(() => {});
      },
    ]) {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const w = routeWorld();
      w.env.AI.models = answer;
      const v = await check(w.env, 'cron', w.at(T));
      t.mock.timers.reset();
      assert.deepEqual(at(v), [['route_model']]);
      const r = (await status(w.env, { now: T })).routes;
      assert.deepEqual(pick(r), [null, false, null, new Date(T * 1000).toISOString()]);
    }
  });

  it('warns without models on /health, judges no route without an AI binding, and is fine only with every model listed', async () => {
    const none = world({ main: A, live: A });
    assert.deepEqual((await check(none.env, 'cron', none.at(T))).alerts, []);
    assert.equal((await status(none.env, { now: T })).routes, null);
    // A staging whose /health names no models cannot be judged: a warning, never fine.
    const old = routeWorld();
    old.models = null;
    assert.deepEqual((await check(old.env, 'cron', old.at(T))).alerts.map((a) => [a.code, a.level]), [['route_model', 'warn']]);
    assert.deepEqual([(await status(old.env, { now: T })).routes, old.searched], [{ ok: null, checked: false, checked_at: null, commit: null, same_code_as_staging: false, last_failed_at: null, models: null }, []]);
    // Staging down says nothing about its routes; staging_down covers it.
    old.live = null;
    assert.deepEqual((await check(old.env, 'cron', old.at(T + 300))).alerts.map((a) => a.code), ['staging_down']);
    const fine = routeWorld();
    fine.catalog.push('@cf/zai-org/glm-5.3-flash');
    assert.deepEqual((await check(fine.env, 'cron', fine.at(T))).alerts, []);
    assert.equal((await status(fine.env, { now: T })).routes.ok, true);
    // Every route on another provider: checked, nothing judged, so neither fine nor an alert.
    const meta = routeWorld();
    meta.models = { chat: 'muse-ember-1.1', job: 'constructor' };
    assert.deepEqual((await check(meta.env, 'cron', meta.at(T))).alerts, []);
    const m = (await status(meta.env, { now: T })).routes;
    assert.deepEqual([m.ok, m.checked, m.models.job, meta.searched], [null, true, { model: 'constructor', listed: null, retires: null }, []]);
    // One route alone on a retired model is enough.
    const one = routeWorld();
    one.models = { ...one.models, job: '@cf/zai-org/glm-5.3', verifier: '@cf/zai-org/glm-5.3-flash' };
    assert.deepEqual((await check(one.env, 'cron', one.at(T))).alerts.map((a) => [a.code, a.level]), [['route_model', 'red']]);
  });

  it('runs on a database made before the signed-in table while it has no twin', async () => {
    const w = world({ main: A, live: A });
    w.env.DB.raw.exec('DROP TABLE uat');
    // 01:00 UTC: the hourly prune is part of this check.
    const hour = 1_000_800;
    assert.equal(new Date(hour * 1000).getUTCMinutes(), 0);
    assert.equal((await check(w.env, 'cron', w.at(hour))).state, 'green');
    const read = await status(w.env, { now: hour });
    assert.deepEqual([read.ok, read.signed_in], [true, null]);
  });
});

describe('[F19] fletch-ops watcher: which code it runs', () => {
  it("holds code.mjs's fingerprint to every other file in the watcher's folder", () => {
    const dir = new URL('./ops-watcher/', import.meta.url);
    const sha = (x) => createHash('sha256').update(x).digest('hex');
    const files = readdirSync(dir).filter((f) => f !== 'code.mjs').sort();
    const want = sha(files.map((f) => `${f}\n${sha(readFileSync(new URL(f, dir)))}\n`).join(''));
    assert.equal(CODE, want, `a change to scripts/ops-watcher/ changes its fingerprint: set CODE in code.mjs to '${want}'`);
  });

  it("reads main's fingerprint from that commit's own code.mjs, and nothing from any other answer", async (t) => {
    t.mock.method(console, 'log', () => {});
    const text = readFileSync(new URL('./ops-watcher/code.mjs', import.meta.url), 'utf8');
    const urls = [];
    let answer = () => new Response(text);
    t.mock.method(globalThis, 'fetch', async (url) => {
      urls.push(String(url));
      return answer();
    });
    assert.equal(await mainCode({ REPO: 'o/r' }, A), CODE);
    assert.deepEqual(urls, [`https://raw.githubusercontent.com/o/r/${A}/scripts/ops-watcher/code.mjs`]);
    const elsewhere = `// not the line: ${'e'.repeat(64)}\nexport const CODE = 'pending';\n`;
    const bad = [() => new Response('missing', { status: 404 }), () => new Response(text, { status: 500 }), () => new Response('<html>rate limited</html>'), () => new Response(elsewhere), () => Promise.reject(new Error('offline'))];
    for (const b of bad) {
      answer = b;
      assert.equal(await mainCode({ REPO: 'o/r' }, A), null);
    }
  });
});

// D-0047: Kyle's yes to the real reply check lives in the watcher's config, so a deploy from it keeps the switch as
// set (on or off), and the caps the code enforces are the ones the record names: raising one means a record that
// supersedes D-0047, and this test edited to read it.
describe('[F19] the real reply switch and its caps (D-0047)', () => {
  const text = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  it("keeps the switch written in the watcher's config, and the caps at the record's numbers", async () => {
    const config = JSON.parse(text('./ops-watcher/wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
    // On or off, never absent or misspelt: a deploy from the config keeps whichever was chosen, and off is one line.
    assert.ok(['on', 'off'].includes(config.vars.UAT_MODEL_TURN), 'a deploy from the config must keep the switch as set');
    const { MAX_ATTEMPTS, MAX_PER_DAY } = await import('./ops-watcher/reply.mjs');
    const record = text('../docs/decisions/0047-real-reply-check-on.md');
    const ruling = /Ruling: .*?at most (\d+) tries a commit and (\d+) tries a UTC day/.exec(record.replace(/\n/g, ' '));
    assert.ok(ruling, 'the ruling names both caps');
    assert.match(record, /^status: accepted$/m);
    assert.deepEqual([MAX_ATTEMPTS, MAX_PER_DAY], [Number(ruling[1]), Number(ruling[2])]);
    assert.deepEqual([MAX_ATTEMPTS, MAX_PER_DAY], [3, 6]);
  });
});
