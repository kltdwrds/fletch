import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { withEpisode } from './trunk-watch-issue.mjs';
import { ERRORS_GRACE_MS, fileVerdict, GRACE_MS, judge, main, readVerdict, WATCHER_DOWN } from './ops-verdict.mjs';

// The ops watcher's verdict as trunk-watch issues, against a fake gh that keeps its issues (open and closed), comments,
// authors, reopens and closes, so a sequence of verdicts shows what a person would see: one issue a cause for its whole
// life, one comment an outage, closed only when a verdict shows the cause is off.
const REPO = 'kltdwrds/fletch';
const MAIN = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const BOT = 'github-actions';
const T0 = Date.parse('2026-12-10T08:00:00Z');
const at = (ms) => new Date(T0 + ms).toISOString();

function verdict({ now = 0, alerts = [], signedIn = { ok: true, commit: MAIN, same_code_as_staging: true }, ...rest } = {}) {
  return {
    ok: !alerts.some((a) => ['staging_down', 'front_door', 'deploy_late'].includes(a.code)),
    state: alerts.length ? 'red' : 'green',
    checked_at: at(now),
    main: { commit: MAIN },
    staging: { commit: MAIN, healthy: true, front_door: true, serves_main: true },
    alerts,
    failures: { last_hour: 3, last_24h: 5, by_kind_24h: { exception: 3 } },
    tail: { last_event_at: at(now) },
    signed_in: { checked_at: at(now), failed_step: null, ...signedIn },
    ...rest,
  };
}

function fakeGh({ fail = [] } = {}) {
  const s = { issues: [], next: 300, calls: [], fail };
  s.io = {
    exec: (_file, args, { input } = {}) => {
      const what = args.slice(0, 2).join(' ');
      s.calls.push(what);
      const [a, b, n] = args;
      if (fail.includes(what) || fail.includes(`${what} ${n}`)) return { status: 1, stdout: '', stderr: 'boom' };
      if (a === 'issue' && b === 'list') {
        const state = args[args.indexOf('--state') + 1];
        // As gh does: only the fields --json names, and an issue's comments up to its first 100.
        const fields = args[args.indexOf('--json') + 1].split(',');
        const pick = (i) => Object.fromEntries(fields.map((f) => [f, f === 'comments' ? i.comments.slice(0, 100) : i[f]]));
        return { status: 0, stdout: JSON.stringify(s.issues.filter((i) => state === 'all' || i.state === 'OPEN').map(pick)), stderr: '' };
      }
      if (a === 'issue' && b === 'create') s.issues.push({ number: s.next++, state: 'OPEN', author: { login: BOT }, title: args[args.indexOf('--title') + 1], body: input, comments: [] });
      const issue = s.issues.find((i) => String(i.number) === n);
      if (a === 'issue' && b === 'view') return { status: 0, stdout: JSON.stringify({ body: issue.body }), stderr: '' };
      if (a === 'issue' && b === 'comment') issue.comments.push({ author: { login: BOT }, body: input });
      if (a === 'issue' && b === 'edit') issue.body = input;
      if (a === 'issue' && b === 'close') issue.state = 'CLOSED';
      if (a === 'issue' && b === 'reopen') issue.state = 'OPEN';
      return { status: 0, stdout: '', stderr: '' };
    },
  };
  return s;
}

const run = (gh, status) => fileVerdict({ repo: REPO, status, io: gh.io }).lines;
const down = (since) => [{ code: 'staging_down', since }];

describe('ops verdict: what is a failure, and when', () => {
  it('files a red or warn cause only once it has been listed longer than a deploy takes', () => {
    const since = at(0);
    assert.deepEqual(judge(verdict({ now: GRACE_MS - 1, alerts: down(since) })).due, []);
    assert.deepEqual(judge(verdict({ now: GRACE_MS, alerts: down(since) })).due.map((c) => c.code), ['staging_down']);
    assert.deepEqual(judge(verdict({ now: GRACE_MS, alerts: [{ code: 'tail_silent', since }] })).due.map((c) => c.code), ['tail_silent']);
  });

  it('files errors only when failures kept coming past the hour one failure stays listed', () => {
    const errors = [{ code: 'errors', since: at(0) }];
    assert.deepEqual(judge(verdict({ now: 70 * 60_000, alerts: errors })).due, [], 'one failure lists errors for an hour: a warning, not an issue');
    assert.deepEqual(judge(verdict({ now: ERRORS_GRACE_MS, alerts: errors })).due.map((c) => c.code), ['errors']);
  });

  it('never files a deploy in flight, a lagging signed-in copy, or a code that is not an alert of its own', () => {
    const since = at(0);
    const late = { now: 3 * GRACE_MS };
    assert.deepEqual(judge(verdict({ ...late, alerts: [{ code: 'deploying', since }, { code: 'twin_behind', since }, { code: 'constructor', since }, { code: 'toString', since }] })).listed, []);
    const lagging = verdict({ ...late, alerts: [{ code: 'signed_in', since }], signedIn: { ok: false, commit: OLD, same_code_as_staging: false } });
    assert.deepEqual(judge(lagging).listed, []);
    const onStaging = verdict({ ...late, alerts: [{ code: 'signed_in', since }], signedIn: { ok: false, commit: MAIN, same_code_as_staging: true, failed_step: 'sign_in' } });
    assert.deepEqual(judge(onStaging).due.map((c) => c.code), ['signed_in']);
  });

  it('files a route whose model is gone as red, and a lookup not of staging\'s code as a warning that is never worded as fine', () => {
    const since = at(0);
    const models = { job: { model: 'x', listed: false }, chat: { model: 'y', listed: null }, '@kyle': { model: 'z', listed: false } };
    const routes = (r) => ({ ok: null, checked: false, checked_at: at(0), commit: MAIN, same_code_as_staging: true, last_failed_at: null, models, ...r });
    const late = { now: 3 * GRACE_MS, alerts: [{ code: 'route_model', since }] };
    const due = (r) => judge(verdict({ ...late, routes: r })).due;
    assert.deepEqual(judge(verdict({ ...late })).listed, [], 'a watcher without the lookup is not judged');
    assert.deepEqual(judge(verdict({ ...late, alerts: [...late.alerts, { code: 'staging_down', since }], routes: routes({ ok: false, checked: true }) })).due.map((c) => c.code), ['staging_down'], 'staging down says nothing about its routes');

    const [gone] = due(routes({ ok: false, checked: true }));
    assert.equal(gone.lines[0], `OPS_ROUTE_MODEL: the ops watcher has listed route_model (red) since ${since}`);
    assert.ok(gone.lines.includes(`route models looked up at ${at(0)} on ${MAIN.slice(0, 12)}: retired or gone from Workers AI's catalog for job (x)`), gone.lines.join('\n'));
    const odd = due(routes({ ok: false, checked: true, models: { job: { model: '[x](y)', listed: false } } }))[0];
    assert.ok(odd.lines.some((l) => l.endsWith('catalog for job (model unknown)')), odd.lines.join('\n'));
    assert.ok(!gone.lines.join('\n').includes('@'));

    // Not checked: an older commit's lookup, lookups that keep failing, or none at all. A warning, said as such.
    for (const r of [routes({ commit: OLD, same_code_as_staging: false }), routes({ last_failed_at: at(GRACE_MS) }), { ok: null, checked: false, checked_at: null, commit: null, last_failed_at: at(GRACE_MS), models: null }]) {
      const [c] = due(r);
      assert.equal(c.lines[0], `OPS_ROUTE_MODEL: the ops watcher has listed route_model (warn) since ${since}`, JSON.stringify(r));
      const line = c.lines.find((l) => l.startsWith('route models'));
      assert.ok(line.startsWith("route models not checked on staging's code: last lookup at "), line);
      assert.ok(line.endsWith(`last failed try at ${r.last_failed_at ?? 'unknown'}`), line);
      assert.ok(!line.includes('listed'), line);
    }
    // Checked and fine, or checked with nothing to judge: each says which.
    const fine = { ok: true, checked: true, checked_at: at(0), commit: MAIN, models: { job: { model: 'x', listed: true } } };
    assert.ok(judge(verdict({ now: 0, routes: fine })).due.length === 0);
    const words = (r) => judge(verdict({ now: GRACE_MS, alerts: [{ code: 'staging_down', since }], routes: r })).due[0].lines.find((l) => l.startsWith('route models'));
    assert.equal(words(fine), `route models looked up at ${at(0)} on ${MAIN.slice(0, 12)}: every Workers AI model listed`);
    assert.equal(words({ ...fine, ok: null, models: { chat: { model: 'y', listed: null } } }), `route models looked up at ${at(0)} on ${MAIN.slice(0, 12)}: no route calls a Workers AI model, nothing judged`);
  });

  it("files a failed refresh of the twin as a warning, and leaves its issue alone while staging is down", () => {
    const since = at(0);
    const [c] = judge(verdict({ now: GRACE_MS, alerts: [{ code: 'twin_refresh', since }] })).due;
    assert.equal(c.lines[0], `OPS_TWIN_REFRESH: the ops watcher has listed twin_refresh (warn) since ${since}`);
    assert.ok(judge(verdict({ now: GRACE_MS, alerts: [{ code: 'staging_down', since }] })).unknown.has('twin_refresh'));
  });

  it('files a watcher that does not run main\'s code as a warning', () => {
    const since = at(0);
    const [c] = judge(verdict({ now: GRACE_MS, alerts: [{ code: 'watcher_behind', since }] })).due;
    assert.equal(c.lines[0], `OPS_WATCHER_BEHIND: the ops watcher has listed watcher_behind (warn) since ${since}`);
  });

  it('files a retirement date ahead as a warning naming the route, the model and the date', () => {
    const since = at(0);
    const models = {
      job: { model: '@cf/zai-org/glm-5.3-flash', listed: true, retires: '2026-11-20' },
      caption: { model: '@cf/x/y', listed: true, retires: 'unknown' },
      chat: { model: 'muse-ember-1.1', listed: null, retires: null },
      embedding: { model: '@cf/b/e', listed: true, retires: null },
      '@kyle': { model: '@cf/z', listed: true, retires: '2026-11-20' },
      verifier: { model: '[x](y)', listed: true, retires: '2026-11-20' },
      subagent: { model: '@cf/s', listed: true, retires: '<b>soon</b>' },
    };
    const routes = { ok: true, checked: true, checked_at: at(0), commit: MAIN, same_code_as_staging: true, models };
    const late = { now: 3 * GRACE_MS, alerts: [{ code: 'route_retiring', since }], routes };
    const [c] = judge(verdict(late)).due;
    assert.equal(c.lines[0], `OPS_ROUTE_RETIRING: the ops watcher has listed route_retiring (warn) since ${since}`);
    assert.ok(c.lines.includes(`route models looked up at ${at(0)} on ${MAIN.slice(0, 12)}: every Workers AI model listed; retiring: job (@cf/zai-org/glm-5.3-flash) on 2026-11-20, caption (@cf/x/y) on unknown`), c.lines.join('\n'));
    assert.deepEqual(judge(verdict({ ...late, routes: undefined })).listed, [], 'a watcher without the lookup is not judged');
  });

  it('quotes only what has the shape of a time, a commit or a count', () => {
    const odd = verdict({ now: GRACE_MS, alerts: down(at(0)), main: { commit: '**@kyle** [x](y)' }, failures: { last_hour: '@everyone' } });
    const [c] = judge(odd).due;
    assert.ok(c.lines.some((l) => l.includes('main unknown')) && c.lines.some((l) => l.includes('? in the last hour')));
    assert.ok(!c.lines.join('\n').includes('@'));
  });
});

describe('ops verdict: one issue a cause for its whole life, closed only when a verdict shows it off', () => {
  it('opens one issue, stays quiet while the same outage lasts, closes when it clears, and reopens it when it returns', () => {
    const gh = fakeGh();
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) })), ['staging_down: created']);
    const [issue] = gh.issues;
    assert.match(issue.title, /^ops-watcher fails at "alert staging_down": OPS_STAGING_DOWN$/);
    assert.ok(issue.body.includes(`main ${MAIN.slice(0, 12)}`) && issue.body.includes('in the last hour'));
    assert.deepEqual(run(gh, verdict({ now: 2 * GRACE_MS, alerts: down(at(0)) })), ['staging_down: unchanged #300'], 'the same outage is not reported again');
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS })), ['closed #300']);
    assert.equal(issue.state, 'CLOSED');
    assert.match(issue.comments.at(-1).body, /^Cleared: the ops watcher's verdict at `[^`]+` shows staging_down is off \(state `green`;/);

    assert.deepEqual(run(gh, verdict({ now: 5 * GRACE_MS, alerts: down(at(4 * GRACE_MS)) })), ['staging_down: reopened #300']);
    assert.deepEqual([gh.issues.length, issue.state], [1, 'OPEN'], 'the same issue, reopened: never a second one');
    assert.deepEqual(run(gh, verdict({ now: 6 * GRACE_MS, alerts: down(at(4 * GRACE_MS)) })), ['staging_down: unchanged #300']);
  });

  it('reports a route_model warning again when it turns red, with no new since', () => {
    const gh = fakeGh();
    const alerts = [{ code: 'route_model', since: at(0) }];
    const routes = { ok: null, checked: false, checked_at: at(0), commit: OLD, same_code_as_staging: false, last_failed_at: null, models: { job: { model: 'x', listed: true } } };
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts, routes })), ['route_model: created']);
    assert.deepEqual(run(gh, verdict({ now: 2 * GRACE_MS, alerts, routes })), ['route_model: unchanged #300']);
    const red = { ...routes, ok: false, checked: true, commit: MAIN, same_code_as_staging: true, models: { job: { model: 'x', listed: false } } };
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS, alerts, routes: red })), ['route_model: commented #300']);
    assert.match(gh.issues[0].comments.at(-1).body, /listed route_model \(red\)[\s\S]*catalog for job \(x\)/);
    assert.deepEqual(run(gh, verdict({ now: 4 * GRACE_MS, alerts, routes: red })), ['route_model: unchanged #300']);
  });

  it('keeps an issue whose cause the verdict cannot judge: hidden by staging_down or github_unreachable, or a signed-in run off staging', () => {
    const gh = fakeGh();
    const since = at(0);
    const failing = { ok: false, commit: MAIN, same_code_as_staging: true };
    const three = [{ code: 'front_door', since }, { code: 'deploy_late', since }, { code: 'signed_in', since }];
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts: three, signedIn: failing })), ['front_door: created', 'deploy_late: created', 'signed_in: created']);
    // Staging is down: the watcher no longer looks at the front door or the deploy's lag, and lists neither.
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS + 1, alerts: [...down(at(GRACE_MS)), { code: 'signed_in', since }], signedIn: failing })), ['signed_in: unchanged #302']);
    // Staging is back with GitHub unreachable (no lag judged), and the signed-in copy lags staging after a deploy.
    const masked = verdict({ now: GRACE_MS + 2, alerts: [{ code: 'github_unreachable', since: at(GRACE_MS) }], signedIn: { ok: true, commit: OLD, same_code_as_staging: false } });
    assert.deepEqual(run(gh, masked), ['closed #300'], 'front_door is judged again and is off; deploy_late and signed_in are not judged');
    assert.deepEqual(gh.issues.map((i) => i.state), ['CLOSED', 'OPEN', 'OPEN']);
    // Both judged again and off: closed.
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS + 3 })), ['closed #301', 'closed #302']);
  });

  it('closes only its own issues: another workflow\'s trunk-watch issue stays open', () => {
    const gh = fakeGh();
    gh.issues.push({ number: 9, state: 'OPEN', author: { login: BOT }, title: 'deploy-staging fails', body: '<!-- trunk-watch: deploy-staging | Deploy | PREVIEW_STAGING_NOT_PROVEN -->', comments: [] });
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS })), []);
    assert.equal(gh.issues[0].state, 'OPEN');
  });

  it('never closes the issue of an alert the watcher still lists, though this copy of the script does not file it', () => {
    // An older copy of this script ran beside main's for hours and closed every twin_refresh issue it did not know.
    const gh = fakeGh();
    gh.issues.push({ number: 9, state: 'OPEN', author: { login: BOT }, title: 'ops-watcher fails at "alert newer_code": OPS_NEWER_CODE', body: 'filed by a newer copy\n\n<!-- trunk-watch: ops-watcher | alert newer_code | OPS_NEWER_CODE -->', comments: [] });
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts: [{ code: 'newer_code', since: at(0) }] })), []);
    assert.equal(gh.issues[0].state, 'OPEN');
    assert.deepEqual(run(gh, verdict({ now: 2 * GRACE_MS })), ['closed #9']);
  });

  it("no comment can quiet the next outage's report, whoever wrote it", () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    const next = at(2 * GRACE_MS);
    for (const login of ['someone', BOT]) gh.issues[0].comments.push({ author: { login }, body: `<!-- trunk-watch-episode: staging_down:${next} -->` });
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS, alerts: down(next) })), ['staging_down: commented #300']);
  });

  it('an issue a person opened, or one past 100 comments, is reported once an outage however long it lasts', () => {
    const gh = fakeGh();
    const marker = '<!-- trunk-watch: ops-watcher | alert staging_down | OPS_STAGING_DOWN -->';
    gh.issues.push({ number: 7, state: 'OPEN', author: { login: 'kyle' }, title: 'staging is down', body: `Seen by hand.\n\n${marker}`, comments: [] });
    gh.issues.push({ number: 8, state: 'OPEN', author: { login: BOT }, title: 'tail', body: '<!-- trunk-watch: ops-watcher | alert tail_silent | OPS_TAIL_SILENT -->', comments: Array.from({ length: 120 }, () => ({ author: { login: 'someone' }, body: 'still?' })) });
    const alerts = [...down(at(0)), { code: 'tail_silent', since: at(0) }];
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts })), ['staging_down: commented #7', 'tail_silent: commented #8']);
    for (const n of [2, 3, 4]) assert.deepEqual(run(gh, verdict({ now: n * GRACE_MS, alerts })), ['staging_down: unchanged #7', 'tail_silent: unchanged #8']);
    assert.deepEqual(gh.issues.map((i) => i.comments.length), [1, 121]);
    assert.ok(gh.issues[0].body.startsWith('Seen by hand.') && gh.issues[0].body.endsWith(marker), "the person's words and the marker stay where they were");
  });

  it('an outage whose recording fails on every run is never reported twice, and each run says what it did', () => {
    const gh = fakeGh({ fail: ['issue edit'] });
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    gh.issues[0].state = 'CLOSED';
    const next = down(at(2 * GRACE_MS));
    const lines = [3, 4, 5, 6].map((k) => run(gh, verdict({ now: k * GRACE_MS, alerts: next })));
    assert.deepEqual(gh.issues[0].comments, [], 'no comment while the outage cannot be recorded');
    assert.equal(gh.calls.filter((c) => c === 'issue reopen').length, 1, 'reopened once');
    assert.match(lines[0][0], /^staging_down: failed \(reopened #300; then `gh issue edit` exited 1\)$/);
    assert.match(lines[1][0], /^staging_down: failed \(`gh issue edit` exited 1\)$/);
    // The edit works again: the outage is reported once, and only once.
    gh.fail.length = 0;
    assert.deepEqual(run(gh, verdict({ now: 7 * GRACE_MS, alerts: next })), ['staging_down: commented #300']);
    assert.deepEqual(run(gh, verdict({ now: 8 * GRACE_MS, alerts: next })), ['staging_down: unchanged #300']);
    assert.equal(gh.issues[0].comments.length, 1);
  });

  it('a comment that fails after the outage is recorded is logged as recorded, and not posted again', () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    gh.fail.push('issue comment');
    const next = down(at(2 * GRACE_MS));
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS, alerts: next })), ['staging_down: failed (recorded the outage in #300; then `gh issue comment` exited 1)']);
    gh.fail.length = 0;
    assert.deepEqual(run(gh, verdict({ now: 4 * GRACE_MS, alerts: next })), ['staging_down: unchanged #300']);
  });

  it("the record keeps a person's edit made since the listing, and a person's line that looks like a record", () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    const issue = gh.issues[0];
    const exec = gh.io.exec;
    gh.io.exec = (file, args, o) => {
      // A person edits the body between the listing and the record, in CRLF, quoting a record line of their own.
      if (args[1] === 'view') issue.body = issue.body.replace('ops-watcher` failed on main.', 'ops-watcher` failed on main.\r\nKyle: looking.\r\n<!-- trunk-watch-episode: mine -->\r\n');
      return exec(file, args, o);
    };
    run(gh, verdict({ now: 3 * GRACE_MS, alerts: down(at(2 * GRACE_MS)) }));
    assert.match(issue.body, /Kyle: looking\.\n<!-- trunk-watch-episode: mine -->/);
    assert.equal(withEpisode(issue.body, 'x').match(/trunk-watch-episode: mine/g).length, 1);
    assert.deepEqual(run(gh, verdict({ now: 4 * GRACE_MS, alerts: down(at(2 * GRACE_MS)) })), ['staging_down: unchanged #300']);
  });

  it('a cause listed again, still inside its grace, keeps its open issue: only a cause shown off is closed', () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    assert.deepEqual(run(gh, verdict({ now: 2 * GRACE_MS, alerts: down(at(2 * GRACE_MS - 1)) })), []);
    assert.equal(gh.issues[0].state, 'OPEN');
  });

  it('one failed issue call does not stop the others, and is counted', () => {
    const gh = fakeGh({ fail: ['issue create'] });
    const r = fileVerdict({ repo: REPO, status: verdict({ now: GRACE_MS, alerts: [{ code: 'tail_silent', since: at(0) }, { code: 'errors', since: at(-ERRORS_GRACE_MS) }] }), io: gh.io });
    assert.equal(r.failed, 2);
    assert.equal(gh.calls.filter((c) => c === 'issue create').length, 2, 'the second cause is still tried');
    const closing = fakeGh({ fail: ['issue comment 300'] });
    for (const n of [300, 301]) closing.issues.push({ number: n, state: 'OPEN', author: { login: BOT }, body: `<!-- trunk-watch: ops-watcher | alert ${n === 300 ? 'errors' : 'tail_silent'} | x -->`, comments: [] });
    const c = fileVerdict({ repo: REPO, status: verdict({ now: GRACE_MS }), io: closing.io });
    assert.deepEqual([c.failed, closing.issues.map((i) => i.state)], [1, ['OPEN', 'CLOSED']]);
  });

  it('a dry run files and closes nothing', () => {
    const gh = fakeGh();
    assert.deepEqual(fileVerdict({ repo: REPO, status: verdict({ now: GRACE_MS, alerts: [{ code: 'tail_silent', since: at(0) }] }), io: gh.io, dryRun: true }).lines, ['tail_silent: would file']);
    assert.deepEqual(gh.calls, []);
  });
});

describe('ops verdict: no fresh verdict judges nothing and files watcher_down', () => {
  const answer = (status, body) => async () => ({ ok: status === 200, status, json: async () => body });
  const read = (get) => readVerdict('https://ops.example/status', { fetch: get, wait: async () => {} });

  it('reads a fresh verdict, and refuses one that is stale, unknown, not a 200, or shapeless', async () => {
    assert.ok((await read(answer(200, verdict()))).status);
    assert.match((await read(answer(200, verdict({ state: 'stale' })))).problem, /stale/);
    assert.match((await read(answer(200, { ok: false, state: 'unknown', note: 'no check has run yet' }))).problem, /without a verdict|unknown/);
    assert.match((await read(answer(500, verdict()))).problem, /answered 500/, 'a 500 that carries alerts is still no verdict');
    assert.match((await read(answer(200, verdict({ checked_at: '<b>now</b>' })))).problem, /no check time/);
    const page = async () => ({ ok: true, status: 200, json: async () => JSON.parse('<html>a page that is not the watcher</html>') });
    const notJson = (await read(page)).problem;
    assert.match(notJson, /something other than JSON/);
    assert.doesNotMatch(notJson, /html|page/, "nothing of the answer's body reaches the issue");
    assert.match((await read(async () => Promise.reject(new Error('getaddrinfo ENOTFOUND <b>x</b>')))).problem, /\(could not be reached\)$/);
    const slow = async () => ({ ok: true, status: 200, json: async () => Promise.reject(new DOMException('timed out', 'TimeoutError')) });
    assert.match((await read(slow)).problem, /no whole answer in 30 s/);
    let tries = 0;
    const flaky = async (...a) => (++tries < 3 ? Promise.reject(new Error('reset')) : answer(200, verdict())(...a));
    assert.ok((await read(flaky)).status, 'a blip is asked again');
  });

  it('with no verdict, files watcher_down once an outage and closes nothing; a fresh verdict closes it', async () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: down(at(0)) }));
    const io = gh.io;
    const env = { GITHUB_REPOSITORY: REPO };
    const logs = [];
    const quiet = { env, io, wait: async () => {}, log: (l) => logs.push(l), error: () => {} };
    assert.equal(await main([], { ...quiet, fetch: answer(200, verdict({ state: 'stale' })) }), 0);
    assert.equal(await main([], { ...quiet, fetch: answer(503, {}) }), 0);
    const watcher = gh.issues.find((i) => i.title.includes(WATCHER_DOWN));
    assert.deepEqual([watcher.state, watcher.comments.length, gh.issues[0].state], ['OPEN', 0, 'OPEN'], 'one report an outage; staging_down is not judged');
    assert.match(logs.at(-1), /^ops-verdict: no verdict: the watcher did not answer with a verdict \(answered 503\); watcher_down: unchanged #301$/);
    assert.equal(await main([], { ...quiet, fetch: answer(200, verdict({ now: 3 * GRACE_MS })) }), 0);
    assert.deepEqual(gh.issues.map((i) => i.state), ['CLOSED', 'CLOSED']);
  });

  it('exits 1 when an issue call failed, and 2 without a repository', async () => {
    const quiet = { wait: async () => {}, log: () => {}, error: () => {} };
    assert.equal(await main([], { ...quiet, env: { GITHUB_REPOSITORY: REPO }, io: fakeGh({ fail: ['issue list'] }).io, fetch: answer(503, {}) }), 1);
    assert.equal(await main([], { ...quiet, env: {}, io: fakeGh().io, fetch: answer(200, verdict()) }), 2);
  });
});

// The workflow that runs this script: a read that hangs never stops the chain, the chain's token alone starts runs,
// one variable turns both off, and a dispatch that keeps failing ends red so its issue is filed.
describe('[F19] ops-verdict workflow: the chain and its off switch', () => {
  const wf = readFileSync(new URL('../.github/workflows/ops-verdict.yml', import.meta.url), 'utf8');
  const job = (name) => {
    const at = wf.indexOf(`\n  ${name}:\n`);
    assert.ok(at >= 0, name);
    const rest = wf.slice(at + 1);
    const end = rest.slice(1).search(/\n {2}(?:[a-z-]+:\n|#)/);
    return end < 0 ? rest : rest.slice(0, end + 1);
  };

  /** The `run: |` block of a job's first such step, as bash would read it. */
  const block = (j) => {
    const lines = j.split(/^ {8}run: \|\n/m)[1].split('\n');
    const end = lines.findIndex((l) => l !== '' && !l.startsWith(' '.repeat(10)));
    return (end < 0 ? lines : lines.slice(0, end)).map((l) => l.slice(10)).join('\n');
  };
  /** Runs `script` under bash with `bin` first on PATH (set inside the script: the orb's gh wrapper puts itself first). */
  const bash = (bin, script, env = {}) => {
    const r = spawnSync('bash', ['-e', '-c', `PATH="${bin}:$PATH"\n${script}`], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
    if (r.error || r.status === null) throw r.error ?? new Error(r.stderr);
    return r;
  };

  it('starts on the cron, on a dispatch and after each deploy of main', () => {
    const on = wf.split(/^on:\n/m)[1].split(/^\S/m)[0];
    assert.match(on, /^ {2}schedule:\n {4}- cron: "\*\/10 \* \* \* \*"$/m);
    assert.match(on, /^ {2}workflow_dispatch:$/m, 'the chain starts its successor by dispatch');
    assert.match(on, /^ {2}workflow_run:\n {4}workflows: \[deploy-staging\]\n {4}types: \[completed\]\n {4}branches: \[main\]$/m, 'a deploy restarts a chain that died');
  });

  it('turns the read and the chain off with one variable, on main alone', () => {
    for (const name of ['read', 'chain']) {
      assert.match(job(name), /^ {4}if: github\.ref == 'refs\/heads\/main' && vars\.OPS_VERDICT != 'off'$/m, name);
    }
    assert.match(job('chain-stopped'), /^ {4}needs: chain$/m);
  });

  it('keeps the read and the chain apart: no wait between them, and only the chain can start runs', () => {
    const read = job('read');
    const chain = job('chain');
    assert.doesNotMatch(chain, /^ {4}needs:/m, 'the chain never waits on the read');
    assert.doesNotMatch(read, /actions: write/);
    assert.match(chain, /^ {4}permissions:\n {6}actions: write\n {4}steps:/m, 'the chain holds actions: write and nothing else');
    assert.doesNotMatch(wf.split('\njobs:')[0], /actions: write|issues: write/, 'nothing is granted to every job');
    const group = (j) => /^ {6}group: (.+)$/m.exec(j)?.[1];
    assert.notEqual(group(read), group(chain));
    assert.equal(group(read), 'ops-verdict-read');
    assert.equal(group(chain), 'ops-verdict-chain');
    const limit = (j, re) => Number(re.exec(j)?.[1]);
    assert.ok(limit(read, /^ {8}timeout-minutes: (\d+)$/m) < limit(read, /^ {4}timeout-minutes: (\d+)$/m), 'a hung read ends on its own limit');
    // The chain's step ends before its job does, so a step that runs long fails (and files) rather than reading as a
    // cancelled job; and it has room for the longest wait to the mark, three tries and the gaps between them.
    const [step, whole] = [limit(chain, /^ {8}timeout-minutes: (\d+)$/m), limit(chain, /^ {4}timeout-minutes: (\d+)$/m)];
    assert.ok(step > 0 && whole > 0, 'the chain has both limits');
    assert.ok(step < whole, 'the step limit is below the job limit');
    assert.ok(step * 60 >= 600 + 2 * 20 + 3 * 60, 'the step can wait a whole ten minutes and still try three times');
    for (const j of [read, chain]) assert.match(j, /^ {6}cancel-in-progress: false$/m, 'a new run never cancels a running read or chain');
  });

  it('files the stopped chain with issues: write and a read of the runs, nothing more, whenever the chain ends badly', () => {
    const stopped = job('chain-stopped');
    assert.match(stopped, /^ {4}if: always\(\) && \(needs\.chain\.result == 'failure' \|\| needs\.chain\.result == 'cancelled'\)$/m);
    assert.match(stopped, /^ {4}permissions:\n {6}contents: read\n {6}issues: write\n {6}actions: read\n {4}steps:/m);
    assert.doesNotMatch(stopped, /write\n(?! {4}steps:)[\s\S]*actions: write|actions: write/);
    const gated = stopped.split(/^ {6}- /m).slice(2);
    assert.equal(gated.length, 3, 'checkout, node and the filing step');
    for (const s of gated) assert.match(s, /if: steps\.chain\.outputs\.stopped == 'true'$/m, 'nothing is filed while another run carries the chain');
    // The look-up's id is what the gates read, and its own run id is what it leaves out: either wrong files nothing.
    const lookup = stopped.split(/^ {6}- /m)[1];
    assert.match(lookup, /^ {8}id: chain$/m);
    assert.match(lookup, /^ {10}RUN_ID: \$\{\{ github\.run_id \}\}$/m);
    assert.match(gated[2], /trunk-watch-issue\.mjs file --workflow ops-verdict/);
  });

  it('counts the chain stopped only when no other run of it on main is still queued or running', () => {
    const script = block(job('chain-stopped'));
    const dir = mkdtempSync(path.join(tmpdir(), 'ops-verdict-'));
    try {
      const bin = path.join(dir, 'bin');
      mkdirSync(bin);
      // A gh that prints $IDS, one id a line, as `gh run list --jq` would, or fails when $FAIL is set; and logs its args.
      writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\necho "$*" > "${dir}/args"\n[ -z "$FAIL" ] || exit 1\nprintf '%s' "$IDS"\n`, { mode: 0o755 });
      const stopped = (ids, fail = '') => {
        const out = path.join(dir, 'out');
        writeFileSync(out, '');
        bash(bin, script, { GH_TOKEN: 'x', REPO: 'kltdwrds/fletch', RUN_ID: '42', GITHUB_OUTPUT: out, IDS: ids, FAIL: fail });
        return readFileSync(out, 'utf8').trim();
      };
      assert.equal(stopped('42\n'), 'stopped=true', 'only this run is unfinished');
      assert.equal(stopped(''), 'stopped=true');
      assert.equal(stopped('42\n43\n'), 'stopped=false', 'a newer run carries the chain on');
      assert.equal(stopped('4242\n'), 'stopped=false', 'an id is matched whole');
      assert.equal(stopped('42\n', '1'), 'stopped=true', 'a list that fails counts as stopped');
      // The fake prints what the filter would; the filter itself is pinned here: unfinished runs of this workflow on main.
      const asked = 'run list --repo kltdwrds/fletch --workflow ops-verdict.yml --branch main --limit 20 --json databaseId,status --jq .[] | select(.status != "completed") | .databaseId';
      assert.equal(readFileSync(path.join(dir, 'args'), 'utf8').trim(), asked);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('dispatches one successor, tries three times, and ends red when every try fails', () => {
    const script = job('chain').split(/^ {8}run: \|\n/m)[1].split('\n').map((l) => l.slice(10)).join('\n');
    const dir = mkdtempSync(path.join(tmpdir(), 'ops-verdict-'));
    try {
      const bin = path.join(dir, 'bin');
      mkdirSync(bin);
      // A sleep that returns at once and logs how long it was asked for, a clock 123 s past a ten-minute mark, and a gh
      // that fails its first `fails` calls, logging each.
      writeFileSync(path.join(bin, 'sleep'), `#!/bin/sh\necho "$1" >> "${dir}/slept"\n`, { mode: 0o755 });
      writeFileSync(path.join(bin, 'date'), '#!/bin/sh\necho 1797278523\n', { mode: 0o755 });
      writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\necho "$*" >> "${dir}/calls"\nn=$(wc -l < "${dir}/calls")\n[ "$n" -gt "$FAILS" ]\n`, { mode: 0o755 });
      const run = (fails) => {
        rmSync(path.join(dir, 'calls'), { force: true });
        rmSync(path.join(dir, 'slept'), { force: true });
        const r = spawnSync('bash', ['-e', '-c', `PATH="${bin}:$PATH"\n${script}`], { encoding: 'utf8', env: { PATH: process.env.PATH, FAILS: String(fails), REPO: 'kltdwrds/fletch', GH_TOKEN: 'x' } });
        if (r.error || r.status === null) throw r.error ?? new Error(r.stderr);
        return { code: r.status, calls: readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n') };
      };
      const once = run(0);
      assert.deepEqual([once.code, once.calls], [0, ['workflow run ops-verdict.yml --repo kltdwrds/fletch --ref main']]);
      assert.equal(1797278523 % 600, 123);
      assert.deepEqual(readFileSync(path.join(dir, 'slept'), 'utf8').trim().split('\n'), ['477'], 'it waits for the next mark, not a fixed ten minutes');
      assert.deepEqual([run(2).code, run(2).calls.length], [0, 3]);
      assert.deepEqual([run(3).code, run(3).calls.length], [1, 3]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
