import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lockedClusters, staleLocked } from './scorecard-fresh.mjs';

const card = `# Scorecard

## Current levels

| cluster | level | held by | level 3 waits on |
|---|---|---|---|
| P1 reactions | 3 | x | nothing |
| P2 loop | 3 | x | nothing |
| P4 artifacts | 1 (11 of 13 must-haves) | x | y |
| P13 voice | 3 | x | nothing |
| P30 later | 2 | x | y |

## Earlier levels

| P9 connectors | 3 | x |
`;

test('reads the Locked rows of Current levels alone', () => {
  assert.deepEqual(lockedClusters(card), ['P1', 'P2', 'P13']);
});

test('a Locked cluster lapses with no real-model run on main within 7 days; a run off main, one naming no model, or one with no graded trial never counts', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const run = (at, commit, graded = 3) => ({ run_at: at, commit, model: 'muse-ember-1.1', graded });
  const results = [
    { cluster: 'P1', task_id: 'T-P1-02', runs: [run('2026-12-12T13:00:00Z', 'aaa'), run('2026-12-10T13:00:00Z', 'aaa')] },
    { cluster: 'P2', task_id: 'T-P2-13', runs: [run('2026-12-12T11:00:00Z', 'aaa'), run('2026-12-18T00:00:00Z', 'off')] },
    { cluster: 'P13', task_id: 'T-P13-02', runs: [{ run_at: '2026-12-18T00:00:00Z', commit: 'aaa', graded: 3 }, run('2026-12-18T01:00:00Z', 'aaa', 0)] },
  ];
  const stale = staleLocked({ locked: ['P1', 'P2', 'P13'], results, now, onMain: (c) => c !== 'off' });
  assert.deepEqual(
    stale.map((s) => [s.cluster, s.newest?.run_at ?? null]),
    [
      ['P2', '2026-12-12T11:00:00Z'],
      ['P13', null],
    ],
  );
});
