#!/usr/bin/env node
// Locked holds only while it is proven (docs/loop/README.md, Levels): a cluster at level 3 needs a real-model run
// (a result whose run names its model) on a commit in main's history within the last FRESH_DAYS days. This names
// each Locked row of docs/plan-v2/SCORECARD.md that has none, with its newest real-model run, and exits 1 if any.
// Run it after a real-model run (`node scripts/scorecard-fresh.mjs`) and drop each named row back to 2. It reads the
// clock, so it is never part of `pnpm check`.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FRESH_DAYS = 7;
const DAY_MS = 86_400_000;

/** The clusters the Current levels table holds at level 3, by their id (`P1`). */
export function lockedClusters(scorecard) {
  const current = scorecard.split(/^## /m).find((s) => s.startsWith('Current levels')) ?? '';
  return current
    .split('\n')
    .map((line) => /^\| (P\d+) [^|]*\| 3\b/.exec(line)?.[1])
    .filter(Boolean);
}

/**
 * The Locked clusters with no fresh real-model run, each with its newest one (or null). `results` are the parsed
 * results files; `onMain(commit)` says whether a commit is in main's history.
 */
export function staleLocked({ locked, results, now, onMain }) {
  const newest = new Map();
  for (const file of results) {
    for (const run of file.runs ?? []) {
      if (!run.model || !run.commit || !run.graded || !onMain(run.commit)) continue;
      const seen = newest.get(file.cluster);
      if (!seen || run.run_at > seen.run_at) newest.set(file.cluster, { task: file.task_id, run_at: run.run_at, commit: run.commit, model: run.model });
    }
  }
  return locked
    .map((cluster) => ({ cluster, newest: newest.get(cluster) ?? null }))
    .filter(({ newest: n }) => !n || now - Date.parse(n.run_at) > FRESH_DAYS * DAY_MS);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = 'docs/plan-v2/evidence/results';
  const results = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  const main = process.env.SCORECARD_MAIN ?? 'origin/main';
  const onMain = (commit) => {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', commit, main], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };
  const stale = staleLocked({ locked: lockedClusters(readFileSync('docs/plan-v2/SCORECARD.md', 'utf8')), results, now: Date.now(), onMain });
  for (const { cluster, newest } of stale) {
    console.log(`${cluster}: Locked lapsed: ${newest ? `newest real-model run ${newest.run_at.slice(0, 10)} (${newest.task}, ${newest.model}, ${newest.commit.slice(0, 8)})` : 'no real-model run on main'}`);
  }
  console.log(`scorecard-fresh: ${stale.length} Locked row(s) with no real-model run on main in the last ${FRESH_DAYS} days`);
  process.exit(stale.length ? 1 : 0);
}
