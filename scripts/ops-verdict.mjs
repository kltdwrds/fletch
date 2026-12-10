#!/usr/bin/env node
// The ops watcher's verdict becomes tracked work (the trunk watch at run time): reads the watcher's public `/status`
// (docs/runbooks/ops-watcher.md), and for each cause it lists for longer than a deploy takes opens one `trunk-watch`
// issue, or comments once per outage on the open one for that cause; when a cause is no longer listed, its issue gets a
// comment saying so and is closed. The watcher holds no token, so this is its hands: `.github/workflows/ops-verdict.yml`
// runs it on a schedule with `issues: write` alone, and it can run by hand:
//
//   GITHUB_REPOSITORY=owner/name node scripts/ops-verdict.mjs [--url https://…/status] [--dry-run]
//
// What is filed: a red alert (`staging_down`, `front_door`, `deploy_late`, and `signed_in` when the signed-in run failed
// on the commit staging serves) and a warn alert (`errors`, `tail_silent`, `github_unreachable`), each once it has been
// listed GRACE_MS. Never filed: `deploying` (a deploy in flight), `twin_behind` and a `signed_in` failure on another
// commit than staging's (the signed-in copy lags staging after every deploy until it is refreshed: information, not a
// failure). The issue quotes counts, commits and times only, which is all `/status` holds, redacted again on the way.
// Exits 0 when it read the verdict (filed or not), 2 when the watcher did not answer.
import { fileURLToPath } from 'node:url';
import { closeResolved, realIo, reportFailure } from './trunk-watch-issue.mjs';

export const STATUS_URL = 'https://fletch-ops.qyvr.dev/status?fresh=1';
export const WORKFLOW = 'ops-watcher';
/** How long a cause is listed before it is filed: longer than a deploy takes to reach every location. */
export const GRACE_MS = 10 * 60_000;
/** The alerts that are failures, and their level as the watcher judges them (scripts/ops-watcher/logic.mjs). */
export const FILED = { staging_down: 'red', front_door: 'red', deploy_late: 'red', signed_in: 'red', errors: 'warn', tail_silent: 'warn', github_unreachable: 'warn' };

const step = (code) => `alert ${code}`;
const codeOf = (code) => `OPS_${code.toUpperCase()}`;
const short = (sha) => (typeof sha === 'string' ? sha.slice(0, 12) : 'unknown');

/**
 * The causes in a verdict: `listed`, every failure the watcher lists now (an issue for one of these stays open), and
 * `due`, those listed for GRACE_MS or more (to file), each `{ code, since, lines }`. `now` is the verdict's own clock.
 */
export function judge(status, now = Date.parse(status?.checked_at ?? '') || Date.now()) {
  const listed = [];
  for (const a of status?.alerts ?? []) {
    if (!(a?.code in FILED)) continue;
    // A signed-in failure on another commit than staging's says nothing certain about staging (the watcher warns).
    if (a.code === 'signed_in' && status.signed_in?.same_code_as_staging !== true) continue;
    listed.push({ code: a.code, since: a.since ?? null });
  }
  const s = status ?? {};
  const facts = [
    `the ops watcher's verdict at ${s.checked_at ?? 'unknown'}: state ${s.state ?? 'unknown'}, ok ${s.ok}`,
    `main ${short(s.main?.commit)}; staging ${short(s.staging?.commit)}, healthy ${s.staging?.healthy}, front door ${s.staging?.front_door}, serves main ${s.staging?.serves_main}`,
    `failures from staging's tail: ${s.failures?.last_hour ?? '?'} in the last hour, ${s.failures?.last_24h ?? '?'} in 24 h ${JSON.stringify(s.failures?.by_kind_24h ?? {})}; last tail event ${s.tail?.last_event_at ?? 'none'}`,
    `signed-in run at ${s.signed_in?.checked_at ?? 'never'}: ok ${s.signed_in?.ok}, on ${short(s.signed_in?.commit)} (staging's code: ${s.signed_in?.same_code_as_staging}), failed step ${s.signed_in?.failed_step ?? 'none'}`,
  ];
  const due = listed
    .filter((c) => c.since !== null && now - Date.parse(c.since) >= GRACE_MS)
    .map((c) => ({ ...c, lines: [`${codeOf(c.code)}: the ops watcher has listed ${c.code} (${FILED[c.code]}) since ${c.since}`, ...facts] }));
  return { listed, due };
}

/**
 * Files what a verdict says: each due cause opened or commented once per outage (its `since`), and each open
 * ops-watcher issue whose cause is no longer listed closed with a note. Returns one line a cause.
 */
export function fileVerdict({ repo, status, url = STATUS_URL, io = realIo, dryRun = false }) {
  const { listed, due } = judge(status);
  const out = [];
  for (const c of due) {
    if (dryRun) {
      out.push(`${c.code}: would file`);
      continue;
    }
    const r = reportFailure({ repo, workflow: WORKFLOW, step: step(c.code), lines: c.lines, run: url.replace(/\?.*$/, ''), sha: status.main?.commit ?? 'unknown', episode: `${c.code}:${c.since}`, io });
    out.push(`${c.code}: ${r.action}${r.number ? ` #${r.number}` : ''}`);
  }
  const still = new Set(listed.map((c) => step(c.code)));
  if (!dryRun) {
    const note = (s) => `Cleared: the ops watcher's verdict at ${status.checked_at} no longer lists ${s.replace(/^alert /, '')} (state ${status.state}; staging serves ${short(status.staging?.commit)}, main is ${short(status.main?.commit)}). Closing; it opens again if the cause returns.`;
    for (const n of closeResolved({ repo, workflow: WORKFLOW, failing: (s) => still.has(s), note, io })) out.push(`closed #${n}`);
  }
  return out;
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run');
  const at = argv.indexOf('--url');
  const url = at >= 0 ? argv[at + 1] : STATUS_URL;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!url || (!repo && !dryRun)) {
    console.error('usage: GITHUB_REPOSITORY=owner/name node scripts/ops-verdict.mjs [--url URL] [--dry-run]');
    return 2;
  }
  let status;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    status = await r.json();
    if (!Array.isArray(status?.alerts)) throw new Error(`answered ${r.status} without a verdict`);
  } catch (e) {
    console.error(`ops-verdict: the watcher did not answer (${e.message}); nothing filed`);
    return 2;
  }
  const lines = fileVerdict({ repo, status, url, dryRun });
  console.log(`ops-verdict: ${status.state}; main ${short(status.main?.commit)}, staging ${short(status.staging?.commit)}; ${lines.length ? lines.join(', ') : 'nothing filed'}`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
