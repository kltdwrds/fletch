#!/usr/bin/env node
// What a PR's tier-2 run plays (D-0015): the clusters whose contract names a folder of packages/agent/src/ the diff
// changes, as `pnpm evals` selectors. A cluster counts when its contract (docs/plan-v2/contracts/P<n>-*.md) mentions
// `packages/agent/src/<folder>`, or the folder is a word of its contract's name (`P17-goals`: goals), and it has a tier-2
// task (its folder `test/evals/p<n>-*` holds a task file with `tier: 2`). When that set is empty, or its tier-2 tasks pass the run's
// cap (12, D-0015's spend cap), the run plays the smoke task alone: a diff in a folder every cluster names (chat, http)
// says nothing about which cluster it moved, and 12 tasks x 3 trials is the most one PR run spends.
//
//   git diff --name-only origin/main...HEAD | node scripts/evals-scope.mjs     prints a JSON list, such as ["P17","P20"]
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SMOKE = 'T-P11-16';
export const MAX_TASKS = 12;
const SRC = /^packages\/agent\/src\/([^/]+)\//;

/** Each cluster's folders under packages/agent/src/, read from its contract's text. */
export function contractFolders(contracts) {
  const out = new Map();
  for (const [cluster, text] of contracts) out.set(cluster, new Set([...text.matchAll(/packages\/agent\/src\/([a-z0-9_-]+)/g)].map((m) => m[1])));
  return out;
}

/** The selectors for `changed` files, given each cluster's folders and tier-2 task count. */
export function scope(changed, folders, tier2) {
  const touched = new Set(changed.map((f) => SRC.exec(f)?.[1]).filter(Boolean));
  const clusters = [...folders].filter(([c, fs]) => (tier2.get(c) ?? 0) > 0 && [...fs].some((f) => touched.has(f))).map(([c]) => c);
  const tasks = clusters.reduce((n, c) => n + (tier2.get(c) ?? 0), 0);
  if (clusters.length === 0 || tasks > MAX_TASKS) return [SMOKE];
  return clusters.toSorted((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

/** Every file under `dir` whose name ends with `suffix`. */
function walk(dir, suffix) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, suffix));
    else if (e.name.endsWith(suffix)) out.push(p);
  }
  return out;
}

/** The repository's contracts and tier-2 task counts, read from disk. */
export function readRepo(root) {
  const contracts = new Map();
  const dir = path.join(root, 'docs/plan-v2/contracts');
  for (const name of readdirSync(dir)) {
    const m = /^(P\d+)-(.*)\.md$/.exec(name);
    // The contract's name words as folder mentions, so a cluster's own folder counts when its text never names it.
    if (m) contracts.set(m[1], `${readFileSync(path.join(dir, name), 'utf8')}\n${m[2].split('-').map((w) => `packages/agent/src/${w}/`).join(' ')}`);
  }
  const tier2 = new Map();
  for (const file of walk(path.join(root, 'test/evals'), '.task.ts')) {
    // The cluster from the folder: some clusters' tasks take theirs from a shared kit, not their own text.
    const n = /test[\\/]evals[\\/]p(\d+)-/.exec(file)?.[1];
    if (n && /\btier:\s*2\b/.test(readFileSync(file, 'utf8'))) tier2.set(`P${n}`, (tier2.get(`P${n}`) ?? 0) + 1);
  }
  return { folders: contractFolders(contracts), tier2 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const changed = readFileSync(0, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  const { folders, tier2 } = readRepo(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(JSON.stringify(scope(changed, folders, tier2)));
}
