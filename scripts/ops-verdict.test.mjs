import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileVerdict, GRACE_MS, judge } from './ops-verdict.mjs';

// The ops watcher's verdict as trunk-watch issues, against a fake gh that keeps its issues, comments and closes, so a
// sequence of verdicts shows what a person would see: one issue a cause, one comment an outage, closed when it clears.
const REPO = 'kltdwrds/fletch';
const MAIN = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const T0 = Date.parse('2026-12-10T08:00:00Z');
const at = (ms) => new Date(T0 + ms).toISOString();

function verdict({ now = 0, alerts = [], signedIn = { ok: true, commit: MAIN, same_code_as_staging: true } } = {}) {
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
  };
}

function fakeGh() {
  const s = { issues: [], next: 300, calls: [] };
  s.io = {
    exec: (_file, args, { input } = {}) => {
      s.calls.push(args.slice(0, 2).join(' '));
      const [a, b, n] = args;
      if (a === 'issue' && b === 'list') return { status: 0, stdout: JSON.stringify(s.issues.filter((i) => i.state === 'open')), stderr: '' };
      if (a === 'issue' && b === 'create') s.issues.push({ number: s.next++, state: 'open', title: args[args.indexOf('--title') + 1], body: input, comments: [] });
      const issue = s.issues.find((i) => String(i.number) === n);
      if (a === 'issue' && b === 'comment') issue.comments.push({ body: input });
      if (a === 'issue' && b === 'close') issue.state = 'closed';
      return { status: 0, stdout: '', stderr: '' };
    },
  };
  return s;
}

const run = (gh, status) => fileVerdict({ repo: REPO, status, io: gh.io });

describe('ops verdict: what is a failure, and when', () => {
  it('files a red or warn cause only once it has been listed longer than a deploy takes', () => {
    const since = at(0);
    assert.deepEqual(judge(verdict({ now: GRACE_MS - 1, alerts: [{ code: 'staging_down', since }] })).due, []);
    assert.deepEqual(judge(verdict({ now: GRACE_MS, alerts: [{ code: 'staging_down', since }] })).due.map((c) => c.code), ['staging_down']);
    assert.deepEqual(judge(verdict({ now: GRACE_MS, alerts: [{ code: 'errors', since }] })).due.map((c) => c.code), ['errors']);
  });

  it('never files a deploy in flight, a lagging signed-in copy, or a signed-in failure on another commit than staging', () => {
    const since = at(0);
    const late = { now: 3 * GRACE_MS };
    assert.deepEqual(judge(verdict({ ...late, alerts: [{ code: 'deploying', since }, { code: 'twin_behind', since }] })).listed, []);
    const lagging = verdict({ ...late, alerts: [{ code: 'signed_in', since }], signedIn: { ok: false, commit: OLD, same_code_as_staging: false } });
    assert.deepEqual(judge(lagging).listed, []);
    const onStaging = verdict({ ...late, alerts: [{ code: 'signed_in', since }], signedIn: { ok: false, commit: MAIN, same_code_as_staging: true, failed_step: 'sign_in' } });
    assert.deepEqual(judge(onStaging).due.map((c) => c.code), ['signed_in']);
  });
});

describe('ops verdict: one issue a cause, one comment an outage, closed when it clears', () => {
  it('opens one issue, stays quiet while the same outage lasts, comments on a new outage, and closes when cleared', () => {
    const gh = fakeGh();
    const first = [{ code: 'staging_down', since: at(0) }];
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS, alerts: first })), ['staging_down: created']);
    const [issue] = gh.issues;
    assert.match(issue.title, /^ops-watcher fails at "alert staging_down": OPS_STAGING_DOWN$/);
    assert.ok(issue.body.includes(`main ${MAIN.slice(0, 12)}`) && issue.body.includes('in the last hour'));
    assert.deepEqual(run(gh, verdict({ now: 2 * GRACE_MS, alerts: first })), ['staging_down: unchanged #300'], 'the same outage is not reported again');
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS, alerts: [] })), ['closed #300']);
    assert.equal(issue.state, 'closed');
    assert.match(issue.comments.at(-1).body, /^Cleared: .* no longer lists staging_down/);

    // It returns: a new issue (the old one is closed), and a further outage while it is open comments once.
    const again = [{ code: 'staging_down', since: at(4 * GRACE_MS) }];
    assert.deepEqual(run(gh, verdict({ now: 5 * GRACE_MS, alerts: again })), ['staging_down: created']);
    assert.equal(gh.issues.filter((i) => i.state === 'open').length, 1);
  });

  it('a new outage of a cause whose issue is still open comments once, and a second cause gets its own issue', () => {
    const gh = fakeGh();
    run(gh, verdict({ now: GRACE_MS, alerts: [{ code: 'errors', since: at(0) }] }));
    // The watcher dropped `errors` for one check and listed it again: a new `since` while the issue stayed open.
    const both = [{ code: 'errors', since: at(2 * GRACE_MS) }, { code: 'front_door', since: at(2 * GRACE_MS) }];
    assert.deepEqual(run(gh, verdict({ now: 3 * GRACE_MS, alerts: both })), ['errors: commented #300', 'front_door: created']);
    assert.deepEqual(run(gh, verdict({ now: 4 * GRACE_MS, alerts: both })), ['errors: unchanged #300', 'front_door: unchanged #301']);
    assert.equal(gh.issues[0].comments.length, 1);
  });

  it('closes only its own issues: another workflow\'s trunk-watch issue stays open', () => {
    const gh = fakeGh();
    gh.issues.push({ number: 9, state: 'open', title: 'deploy-staging fails', body: '<!-- trunk-watch: deploy-staging | Deploy | PREVIEW_STAGING_NOT_PROVEN -->', comments: [] });
    assert.deepEqual(run(gh, verdict({ now: GRACE_MS })), []);
    assert.equal(gh.issues[0].state, 'open');
  });

  it('a dry run files and closes nothing', () => {
    const gh = fakeGh();
    assert.deepEqual(fileVerdict({ repo: REPO, status: verdict({ now: GRACE_MS, alerts: [{ code: 'tail_silent', since: at(0) }] }), io: gh.io, dryRun: true }), ['tail_silent: would file']);
    assert.deepEqual(gh.calls, []);
  });
});
