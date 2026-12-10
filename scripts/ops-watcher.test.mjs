import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { failuresOf, isHeartbeat, LAG_RED_SECONDS, mainFromRefs, readFrontDoor, readHealth, TAIL_SILENT_SECONDS, verdict } from './ops-watcher/logic.mjs';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const healthy = (deploy) => readHealth(200, JSON.stringify({ ok: true, deploy, render: true, objects: ['Person'] }));
const door = { ok: true };
const base = { now: 10_000, main: A, mainSeenAt: 9_000, health: healthy(A), frontDoor: door, errorsLastHour: 0, tailLastAt: 9_990, githubReachable: true };

describe('fletch-ops watcher rules', () => {
  it('reads main from a ref advertisement and nothing from noise', () => {
    const adv = `001e# service=git-upload-pack\n0000015f${B} HEAD\0multi_ack symref=HEAD:refs/heads/main\n003d${A} refs/heads/main\n0044${B} refs/heads/maintenance\n0000`;
    assert.equal(mainFromRefs(adv), A);
    assert.equal(mainFromRefs('<html>rate limited</html>'), null);
  });

  it('reads a health answer, and survives one that is not JSON', () => {
    assert.deepEqual(healthy(A), { ok: true, status: 200, deploy: A, render: true, objects: 1 });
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
    const behind = { ...base, health: healthy(B) };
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
    const v = verdict({ ...base, errorsLastHour: 2, tailLastAt: base.now - TAIL_SILENT_SECONDS - 1, githubReachable: false });
    assert.equal(v.ok, true);
    assert.deepEqual(v.alerts.map((a) => a.code), ['errors', 'tail_silent', 'github_unreachable']);
    assert.deepEqual(verdict({ ...base, tailLastAt: null }).alerts, []);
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
