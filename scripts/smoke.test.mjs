import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PAGES } from '../packages/agent/src/http/pages.ts';
import { parseArgs, report, SETTINGS_PANES, walkPlan } from './smoke.mjs';

// `pnpm smoke`'s plan and verdict. The walk itself runs a Worker and a browser, so it is proven by running it
// (docs/runbooks/smoke.md); these hold what decides which pages it visits and whether it passes.
const CHAT = '6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f';

describe('smoke: the walk plan', () => {
  it('visits every page row of PAGES but a Library collection, so a new page is walked without editing the smoke', () => {
    const views = new Set(walkPlan(PAGES, CHAT).map((p) => p.view));
    for (const row of PAGES.filter((r) => !r.segments)) assert.ok(views.has(row.view), `${row.name} (${row.view}) is not walked`);
    assert.ok(!walkPlan(PAGES, CHAT).some((p) => p.path.startsWith('/library/')), 'a collection row names a file this deploy does not hold');
  });

  it('a chat row is the open chat, and with none it is left out rather than walked at the example id', () => {
    assert.ok(walkPlan(PAGES, CHAT).some((p) => p.path === `/chats/${CHAT}` && p.view === 'chat'));
    const without = walkPlan(PAGES, null);
    assert.ok(!without.some((p) => /^\/chats\/[0-9a-f-]{36}$/.test(p.path)));
    assert.ok(without.some((p) => p.path === '/chats/new'));
  });

  it('walks Settings and each pane, every one a path the settings row answers, with a distinct capture name', () => {
    const settings = PAGES.find((r) => r.name === 'settings');
    const panes = walkPlan(PAGES, CHAT).filter((p) => p.view === 'settings');
    assert.equal(panes.length, SETTINGS_PANES.length + 1);
    for (const p of panes) assert.match(p.path, new RegExp(settings.pattern));
    const names = walkPlan(PAGES, CHAT).map((p) => p.capture);
    assert.equal(new Set(names).size, names.length);
  });
});

describe('smoke: the verdict', () => {
  it('one failed step fails the run and names it; all passed says so', () => {
    const bad = report([{ name: 'a', ok: true }, { name: 'b', ok: false, detail: '500 GET /app/library' }], '.smoke');
    assert.equal(bad.failed, 1);
    assert.match(bad.text, /^PASS a$/m);
    assert.match(bad.text, /^FAIL b: 500 GET \/app\/library$/m);
    assert.match(bad.text, /1 of 2 step\(s\) failed/);
    assert.equal(report([{ name: 'a', ok: true }], '.smoke').failed, 0);
  });

  it('takes --slot, --keep and --out, and refuses anything else', () => {
    assert.deepEqual({ ...parseArgs(['--slot', '--keep']), out: null }, { slot: true, keep: true, out: null });
    assert.match(parseArgs(['--out', 'x']).out, /\/x$/);
    assert.equal(parseArgs(['--out']), null);
    assert.equal(parseArgs(['--url', 'https://example.com']), null);
  });
});
