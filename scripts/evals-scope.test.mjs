// What a PR's tier-2 run plays (scripts/evals-scope.mjs, D-0015): the clusters whose contract names a changed folder,
// within the 12-task cap, else the smoke task alone.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { contractFolders, readRepo, scope, SMOKE } from './evals-scope.mjs';

const folders = contractFolders(
  new Map([
    ['P4', 'see packages/agent/src/artifacts/builds.ts and packages/agent/src/chat/engine.ts'],
    ['P17', 'packages/agent/src/goals/store.ts, packages/agent/src/chat/'],
    ['P20', 'packages/agent/src/feed/ and packages/agent/src/goals/'],
    ['P1', 'packages/agent/src/chat/'],
  ]),
);
const tier2 = new Map([['P4', 5], ['P17', 6], ['P20', 4], ['P1', 2]]);

test('plays each cluster whose contract names a changed folder, in cluster order', () => {
  assert.deepEqual(scope(['packages/agent/src/goals/store.ts'], folders, tier2), ['P17', 'P20']);
  assert.deepEqual(scope(['packages/agent/src/artifacts/builds.ts', 'docs/x.md'], folders, tier2), ['P4']);
});

test('a folder matches by its whole name, not a prefix', () => {
  assert.deepEqual(scope(['packages/agent/src/goal/x.ts', 'packages/agent/src/feeds.ts'], folders, tier2), [SMOKE]);
});

test('falls back to the smoke task when no cluster has the folder, or the clusters pass 12 tier-2 tasks', () => {
  assert.deepEqual(scope(['packages/agent/src/vault/x.ts'], folders, tier2), [SMOKE]);
  // chat is named by P1, P4 and P17: 2 + 5 + 6 = 13 tasks, over the cap.
  assert.deepEqual(scope(['packages/agent/src/chat/engine.ts'], folders, tier2), [SMOKE]);
  // 12 exactly is within it.
  assert.deepEqual(scope(['packages/agent/src/goals/x.ts'], folders, new Map([['P17', 8], ['P20', 4]])), ['P17', 'P20']);
});

test('a cluster with no tier-2 task is not played', () => {
  assert.deepEqual(scope(['packages/agent/src/feed/x.ts'], folders, new Map([['P20', 0]])), [SMOKE]);
});

test("reads this repository's contracts and tasks: the smoke task's cluster has tier-2 tasks", () => {
  const { folders: real, tier2: counts } = readRepo(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  assert.ok((counts.get('P11') ?? 0) > 0);
  // P16's tasks take their cluster from a shared kit: counted by folder.
  assert.ok((counts.get('P16') ?? 0) > 0);
  assert.ok(real.get('P4')?.has('artifacts'));
  // A cluster's own folder counts through its contract's name even where the text never names it.
  assert.ok(real.get('P17')?.has('goals'));
  assert.ok(real.get('P18')?.has('channels'));
  assert.ok(real.get('P20')?.has('feed'));
});
