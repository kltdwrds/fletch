#!/usr/bin/env node
// The ops watcher's verdict becomes tracked work (the trunk watch at run time): reads the watcher's public `/status`
// (docs/runbooks/ops-watcher.md), and for each cause it lists for longer than a deploy takes opens one `trunk-watch`
// issue, or comments once per outage, and again when its level changes, on that cause's issue (reopening it if it was closed); when a verdict shows a cause
// is off, its issue gets a comment saying so and is closed. The watcher holds no GitHub token, so this is its hands:
// `.github/workflows/ops-verdict.yml` runs it on a schedule with `issues: write` alone, and it can run by hand:
//
//   GITHUB_REPOSITORY=owner/name node scripts/ops-verdict.mjs [--url https://…/status] [--dry-run]
//
// What is filed: a red alert (`staging_down`, `front_door`, `deploy_late`, `signed_in` when the signed-in run failed
// on the commit staging serves, and `route_model` when a route's model is gone from Workers AI's catalog on it) and a
// warn alert (`errors`, `tail_silent`, `github_unreachable`, `route_model` when no lookup of staging's commit in the
// last twelve hours judged the routes, `route_retiring` when a route's model has a retirement date ahead, and
// `twin_refresh` when the watcher's own refresh of the twin to staging's commit failed, and `watcher_behind` when the
// watcher has not run main's own watcher code for half an hour), each once it has been listed for its grace; and
// `watcher_down`, its own cause, when the watcher gives no fresh verdict. Never filed:
// `deploying` (a deploy in flight) and `twin_behind` (the signed-in copy lags staging after every deploy until it is
// refreshed: information, not a failure).
//
// An issue closes only when a verdict shows its cause is off: any code the watcher lists, filed here or not, keeps
// its issue open. A cause the verdict cannot judge keeps its issue as it is,
// neither filed nor closed: `front_door` and `deploy_late` while `staging_down` hides them, `deploy_late` while
// `github_unreachable` does, `signed_in` whenever the signed-in run is not on staging's commit, and `route_model`
// while `staging_down` is listed or the watcher has no route lookup at all. A verdict that is
// stale, unknown, malformed or not a 200 judges nothing. The issue quotes counts, commits and times only, which is all
// `/status` holds, checked for shape on the way in and redacted again on the way out.
// Exits 0 when every issue call it made worked (filed or not), 1 when one failed, 2 on a usage error.
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { closeResolved, realIo, reportFailure } from './trunk-watch-issue.mjs';

/** Not `?fresh=1`: the watcher checks on its own every few minutes, and a forced check per run adds half again. */
export const STATUS_URL = 'https://fletch-ops.qyvr.dev/status';
export const WORKFLOW = 'ops-watcher';
/** How long a cause is listed before it is filed: longer than a deploy takes to reach every location. */
export const GRACE_MS = 10 * 60_000;
/**
 * `errors` stays listed for an hour after a single failure row (the watcher counts the last hour), so it is filed only
 * when failures kept coming past that hour; one failed tool call is a warning on the page, not an issue.
 */
export const ERRORS_GRACE_MS = 75 * 60_000;
/**
 * The alerts that are failures, and their level as the watcher judges them (scripts/ops-watcher/logic.mjs);
 * `route_model` is red only for a lookup that judged staging's commit (levelOf).
 */
export const FILED = { staging_down: 'red', front_door: 'red', deploy_late: 'red', signed_in: 'red', route_model: 'red', route_retiring: 'warn', twin_refresh: 'warn', watcher_behind: 'warn', errors: 'warn', tail_silent: 'warn', github_unreachable: 'warn' };
/** This script's own cause: the watcher gave no fresh verdict. */
export const WATCHER_DOWN = 'watcher_down';
/** How many times, and how far apart, the watcher is asked before it counts as down. */
const TRIES = 3;
const TRY_GAP_MS = 20_000;

const JUDGED = new Set(['green', 'deploying', 'red']);
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;
const SHA = /^[0-9a-f]{7,40}$/;
const ROUTE = /^[a-z][a-z0-9_]{0,31}$/;
const MODEL = /^[@\w][\w.@/-]{0,99}$/;
const RETIRES = /^(?:\d{4}-\d\d-\d\d|unknown)$/;
const step = (code) => `alert ${code}`;
const codeOf = (code) => `OPS_${code.toUpperCase()}`;
const short = (sha) => (typeof sha === 'string' && SHA.test(sha) ? sha.slice(0, 12) : 'unknown');
const when = (t) => (typeof t === 'string' && ISO.test(t) ? t : 'unknown');
const count = (n) => (Number.isFinite(n) ? n : '?');
const grace = (code) => (code === 'errors' ? ERRORS_GRACE_MS : GRACE_MS);

/**
 * The causes a verdict cannot judge, because the watcher only looks for them when something else holds
 * (scripts/ops-watcher/logic.mjs): their issues stay as they are.
 */
export function unknowns(status) {
  const on = new Set((status?.alerts ?? []).map((a) => a?.code));
  const out = new Set();
  // Staging down: the watcher neither looks at the front door or the lag nor refreshes the twin.
  if (on.has('staging_down')) out.add('front_door').add('deploy_late').add('twin_refresh');
  if (on.has('github_unreachable')) out.add('deploy_late');
  if (status?.signed_in?.same_code_as_staging !== true) out.add('signed_in');
  // A watcher without the route lookup, or a staging that is down, says nothing about the routes. A lookup that is
  // not of staging's code is judged: the watcher lists it as a warning (not checked).
  if (on.has('staging_down') || !status?.routes || typeof status.routes !== 'object') out.add('route_model').add('route_retiring');
  return out;
}

/** An alert's level: FILED's, except `route_model`, red only when a lookup of staging's code found a model gone. */
const levelOf = (code, s) => (code === 'route_model' ? (s.routes?.ok === false ? 'red' : 'warn') : FILED[code]);

/**
 * The route lookup as one line. A model gone on staging's code is worded as gone; otherwise only a lookup the watcher
 * calls `checked` (of staging's code, recent) is worded as a result, and only `ok` true as fine.
 */
function routesFact(r) {
  const retiring = (v) => {
    const soon = Object.entries(v.models ?? {}).filter(([route, m]) => ROUTE.test(route) && m?.listed === true && MODEL.test(m.model ?? '') && RETIRES.test(m.retires ?? ''));
    return soon.length ? `; retiring: ${soon.map(([route, m]) => `${route} (${m.model}) on ${m.retires}`).join(', ')}` : '';
  };
  const on = `at ${when(r.checked_at)} on ${short(r.commit)}`;
  if (r.ok === false) {
    const gone = Object.entries(r.models ?? {})
      .filter(([route, m]) => ROUTE.test(route) && m?.listed === false)
      .map(([route, m]) => `${route} (${MODEL.test(m.model ?? '') ? m.model : 'model unknown'})`);
    return `route models looked up ${on}: retired or gone from Workers AI's catalog for ${gone.length ? gone.join(', ') : 'a route'}${retiring(r)}`;
  }
  if (r.checked !== true) return `route models not checked on staging's code: last lookup ${on}, last failed try at ${when(r.last_failed_at)}`;
  if (r.ok === true) return `route models looked up ${on}: every Workers AI model listed${retiring(r)}`;
  return `route models looked up ${on}: no route calls a Workers AI model, nothing judged`;
}

/**
 * The causes in a fresh verdict: `listed`, every failure the watcher lists now that it can judge (its issue stays
 * open), `unknown` (unknowns), and `due`, those listed for their grace or more (to file), each `{ code, since, lines }`.
 * `now` is the verdict's own clock.
 */
export function judge(status, now = Date.parse(status?.checked_at ?? '') || Date.now()) {
  const unknown = unknowns(status);
  const listed = [];
  for (const a of status?.alerts ?? []) {
    if (typeof a?.code !== 'string' || !Object.hasOwn(FILED, a.code) || unknown.has(a.code)) continue;
    listed.push({ code: a.code, since: ISO.test(a.since ?? '') ? a.since : null });
  }
  const s = status ?? {};
  const facts = [
    `the ops watcher's verdict at ${when(s.checked_at)}: state ${JUDGED.has(s.state) ? s.state : 'unknown'}, ok ${s.ok === true}`,
    `main ${short(s.main?.commit)}; staging ${short(s.staging?.commit)}, healthy ${s.staging?.healthy === true}, front door ${s.staging?.front_door === true}, serves main ${s.staging?.serves_main === true}`,
    `failures from staging's tail: ${count(s.failures?.last_hour)} in the last hour, ${count(s.failures?.last_24h)} in 24 h; last tail event ${when(s.tail?.last_event_at)}`,
    `signed-in run at ${when(s.signed_in?.checked_at)}: ok ${s.signed_in?.ok === true}, on ${short(s.signed_in?.commit)} (staging's code: ${s.signed_in?.same_code_as_staging === true})`,
  ];
  if (s.routes && typeof s.routes === 'object') facts.push(routesFact(s.routes));
  const due = listed
    .filter((c) => c.since !== null && now - Date.parse(c.since) >= grace(c.code))
    .map((c) => ({ ...c, level: levelOf(c.code, s), lines: [`${codeOf(c.code)}: the ops watcher has listed ${c.code} (${levelOf(c.code, s)}) since ${c.since}`, ...facts] }));
  return { listed, unknown, due };
}

/**
 * The watcher's answer, read: `{ status }` when it is a fresh verdict, else `{ problem }` saying why it is not one.
 * Asks up to TRIES times, `wait`ing between, so one blip is not an outage.
 */
export async function readVerdict(url, { fetch: get = fetch, wait = sleep } = {}) {
  let problem;
  for (let i = 0; i < TRIES; i++) {
    if (i) await wait(TRY_GAP_MS);
    // Only this script's own words reach the issue and the log: an error from fetch or a JSON parse can quote the
    // answer's body, which is not the watcher's verdict and is not checked for shape.
    const said = (why) => Object.assign(new Error(why), { said: true });
    try {
      const r = await get(url, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw said(`answered ${r.status}`);
      const s = await r.json().catch((e) => {
        throw said(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'no whole answer in 30 s' : 'answered with something other than JSON');
      });
      if (!Array.isArray(s?.alerts) || typeof s?.state !== 'string') throw said('answered without a verdict');
      // The watcher's own clock says its last check is over 15 minutes old, or it has none: nothing in it is current.
      if (!JUDGED.has(s.state)) return { problem: `its verdict is ${s.state === 'stale' || s.state === 'unknown' ? s.state : 'of no known state'} (last check ${when(s.checked_at)})` };
      if (!ISO.test(s.checked_at ?? '')) throw said('answered a verdict with no check time');
      return { status: s };
    } catch (e) {
      const why = e.said ? e.message : e.name === 'TimeoutError' ? 'no answer in 30 s' : 'could not be reached';
      problem = `did not answer with a verdict (${why})`;
    }
  }
  return { problem };
}

/**
 * Files what a reading says, one line a cause. With `problem` (no fresh verdict) it files `watcher_down` and judges
 * nothing else. With a fresh `status` it files each due cause, and closes each open ops-watcher issue whose cause the
 * verdict shows is off, `watcher_down` included. One failed issue call does not stop the others: `failed` counts them.
 */
export function fileVerdict({ repo, status = null, problem = null, url = STATUS_URL, io = realIo, dryRun = false, now = new Date() }) {
  const out = [];
  let failed = 0;
  const attempt = (what, f) => {
    try {
      f();
    } catch (e) {
      failed++;
      out.push(`${what}: failed (${e.message})`);
    }
  };
  const run = url.replace(/\?.*$/, '');
  if (problem !== null) {
    if (dryRun) return { lines: [`${WATCHER_DOWN}: would file`], failed };
    // One outage of the watcher is one report: its issue is reopened or commented once, then left alone while it lasts.
    const lines = [`${codeOf(WATCHER_DOWN)}: the ops watcher ${problem}, so nothing it watches was judged at ${now.toISOString()}`];
    attempt(WATCHER_DOWN, () => {
      const r = reportFailure({ repo, workflow: WORKFLOW, step: step(WATCHER_DOWN), lines, run, sha: 'unknown', episode: 'down', io });
      out.push(`${WATCHER_DOWN}: ${r.action}${r.number ? ` #${r.number}` : ''}`);
    });
    return { lines: out, failed };
  }
  const { unknown, due } = judge(status);
  for (const c of due) {
    if (dryRun) {
      out.push(`${c.code}: would file`);
      continue;
    }
    attempt(c.code, () => {
      // The level is part of the episode: a `route_model` warning that turns red keeps its `since`, and is reported again.
      const r = reportFailure({ repo, workflow: WORKFLOW, step: step(c.code), lines: c.lines, run, sha: short(status.main?.commit), episode: `${c.code}:${c.level}:${c.since}`, io });
      out.push(`${c.code}: ${r.action}${r.number ? ` #${r.number}` : ''}`);
    });
  }
  if (!dryRun) {
    // Every code the watcher lists keeps its issue, filed here or not: a copy of this script older than the watcher
    // must never read an alert it does not know as off.
    const keep = new Set([...(status.alerts ?? []).map((a) => a?.code).filter((c) => typeof c === 'string'), ...unknown].map(step));
    const note = (s) =>
      `Cleared: the ops watcher's verdict at \`${when(status.checked_at)}\` shows ${s.replace(/^alert /, '')} is off (state \`${JUDGED.has(status.state) ? status.state : 'unknown'}\`; staging serves \`${short(status.staging?.commit)}\`, main is \`${short(status.main?.commit)}\`). Closing; it reopens if the cause returns.`;
    const onError = (n, e) => {
      failed++;
      out.push(`close #${n}: failed (${e.message})`);
    };
    attempt('close', () => {
      for (const n of closeResolved({ repo, workflow: WORKFLOW, failing: (s) => keep.has(s), note, io, onError })) out.push(`closed #${n}`);
    });
  }
  return { lines: out, failed };
}

export async function main(argv, { env = process.env, fetch: get = fetch, wait = sleep, io = realIo, log = console.log, error = console.error } = {}) {
  const dryRun = argv.includes('--dry-run');
  const at = argv.indexOf('--url');
  const url = at >= 0 ? argv[at + 1] : STATUS_URL;
  const repo = env.GITHUB_REPOSITORY;
  if (!url || (!repo && !dryRun)) {
    error('usage: GITHUB_REPOSITORY=owner/name node scripts/ops-verdict.mjs [--url URL] [--dry-run]');
    return 2;
  }
  const reading = await readVerdict(url, { fetch: get, wait });
  const { lines, failed } = fileVerdict({ repo, ...reading, url, io, dryRun });
  const head = reading.status ? `${reading.status.state}; main ${short(reading.status.main?.commit)}, staging ${short(reading.status.staging?.commit)}` : `no verdict: the watcher ${reading.problem}`;
  log(`ops-verdict: ${head}; ${lines.length ? lines.join(', ') : 'nothing filed'}`);
  return failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
