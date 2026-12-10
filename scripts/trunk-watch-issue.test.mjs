import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { errorLines, failureKey, LABEL, parseArgs, redact, reportFailure } from './trunk-watch-issue.mjs';

// The trunk watch's failure report against a fake gh. Each log plants a subdomain, a workers.dev host, a setup link and
// a bearer token; every test greps all that gh was given (argv and stdin) for them, so a value that would reach the
// public issue fails it.
const SUB = 'planted-sub-9z';
const HOST = `fletch-pv-1.${SUB}.workers.dev`;
const SETUP = 'PLANTED-SETUP-TOKEN-abc123';
const BEARER = 'PLANTEDbearerVALUE0123456789';
const REPO = 'kltdwrds/fletch';
const RUN = `https://github.com/${REPO}/actions/runs/42`;
const SHA = 'c'.repeat(40);
const STEP = 'Deploy main to the staging slot (pnpm preview staging deploy --render)';

const LOG = [
  '2026-12-10T04:55:23.1600906Z $ node scripts/preview.mjs staging deploy --render',
  `2026-12-10T04:55:27.4024509Z preview: deploying fletch-pv-1 at https://${HOST} (this worktree)`,
  `2026-12-10T04:55:28.0000000Z curl -H "authorization: Bearer ${BEARER}" https://${HOST}/login?setup=${SETUP}`,
  `2026-12-10T04:55:37.8533312Z \u001b[31mPREVIEW_STAGING_NOT_PROVEN: staging's /health did not name ${SHA}; last: no answer from ${HOST}\u001b[0m`,
  '2026-12-10T04:55:37.9198410Z ##[error]Process completed with exit code 1.',
].join('\n');

function fakeGh({ open = [], fail = [] } = {}) {
  const s = { calls: [] };
  s.io = {
    exec: (file, args, { input } = {}) => {
      s.calls.push({ argv: [file, ...args], input });
      const key = args.slice(0, 2).join(' ');
      if (fail.includes(key)) return { status: 1, stdout: '', stderr: 'planted failure' };
      if (key === 'issue list') return { status: 0, stdout: JSON.stringify(open), stderr: '' };
      return { status: 0, stdout: '', stderr: '' };
    },
  };
  s.sent = () => s.calls.map((c) => `${c.argv.join(' ')}\n${c.input ?? ''}`).join('\n');
  return s;
}

const leaks = (text) => [SUB, HOST, SETUP, BEARER].filter((v) => text.includes(v));

describe('trunk watch: a failed run becomes one issue', () => {
  it('opens a labelled issue naming the step, the run, the commit and the first error lines, with nothing planted in it', () => {
    const gh = fakeGh();
    const r = reportFailure({ repo: REPO, workflow: 'deploy-staging', step: STEP, log: LOG, run: RUN, sha: SHA, secrets: [SUB], io: gh.io });
    assert.equal(r.action, 'created');
    const create = gh.calls.find((c) => c.argv[1] === 'issue' && c.argv[2] === 'create');
    assert.ok(create, 'an issue was created');
    assert.deepEqual(create.argv.slice(create.argv.indexOf('--label'), create.argv.indexOf('--label') + 2), ['--label', LABEL]);
    assert.equal(create.argv[create.argv.indexOf('--title') + 1], `deploy-staging fails at "${STEP}": PREVIEW_STAGING_NOT_PROVEN`);
    for (const want of [STEP, RUN, SHA, `PREVIEW_STAGING_NOT_PROVEN: staging's /health did not name ${SHA}`, r.key.marker]) assert.ok(create.input.includes(want), `the body names ${want}`);
    assert.ok(!create.input.includes('\u001b'), 'colour codes are stripped');
    assert.ok(!/^\d{4}-\d\d-\d\dT/m.test(create.input), 'log stamps are stripped');
    assert.deepEqual(leaks(gh.sent()), []);
  });

  it('comments on the open issue tracking the same step and code instead of opening another', () => {
    const { marker } = failureKey('deploy-staging', STEP, errorLines(LOG));
    const gh = fakeGh({ open: [{ number: 7, body: 'other' }, { number: 9, body: `old report\n${marker}` }] });
    const r = reportFailure({ repo: REPO, workflow: 'deploy-staging', step: STEP, log: LOG, run: RUN, sha: SHA, secrets: [SUB], io: gh.io });
    assert.deepEqual([r.action, r.number], ['commented', 9]);
    assert.ok(!gh.calls.some((c) => c.argv[2] === 'create'));
    const comment = gh.calls.find((c) => c.argv[2] === 'comment');
    assert.equal(comment.argv[3], '9');
    assert.ok(comment.input.includes(RUN) && comment.input.includes(STEP));
    assert.deepEqual(leaks(gh.sent()), []);
  });

  it('a different code at the same step, or the same code at another step, is another failure', () => {
    const lines = errorLines(LOG);
    const a = failureKey('deploy-staging', STEP, lines);
    assert.equal(a.code, 'PREVIEW_STAGING_NOT_PROVEN');
    assert.notEqual(failureKey('deploy-staging', STEP, ['PREVIEW_RENDER_TOKEN: no containers']).marker, a.marker);
    assert.notEqual(failureKey('deploy-staging', 'Check (pnpm check)', lines).marker, a.marker);
    assert.notEqual(failureKey('release', STEP, lines).marker, a.marker);
    assert.equal(failureKey('deploy-staging', STEP, ['plain words']).code, null);
  });

  it('redacts the secret values even where no pattern would catch them, longest first', () => {
    assert.equal(redact(`a ${SUB} b ${SUB}x`, [SUB, `${SUB}x`]), 'a *** b ***');
    assert.equal(redact('short ab', ['ab']), 'short ab', 'a value under four characters is not a secret worth blanking text for');
    assert.equal(redact(`https://other-thing.someone.workers.dev/x`), 'https://<workers.dev host>/x');
  });

  it('quotes the last lines when no line says error, and at most six lines', () => {
    assert.deepEqual(errorLines('one\ntwo\nthree'), ['one', 'two', 'three']);
    const many = Array.from({ length: 20 }, (_, i) => `step ${i} failed`).join('\n');
    assert.equal(errorLines(many).length, 6);
    assert.equal(errorLines(many)[0], 'step 0 failed');
  });

  it('a gh failure is thrown, never reported as done', () => {
    assert.throws(() => reportFailure({ repo: REPO, workflow: 'w', step: 's', log: LOG, run: RUN, sha: SHA, io: fakeGh({ fail: ['issue list'] }).io }), /gh issue list/);
    assert.throws(() => reportFailure({ repo: REPO, workflow: 'w', step: 's', log: LOG, run: RUN, sha: SHA, io: fakeGh({ fail: ['issue create'] }).io }), /gh issue create/);
  });

  it('takes every flag once and --redact-env repeated, and refuses a missing one', () => {
    const args = ['--workflow', 'w', '--step', STEP, '--log', '/tmp/x', '--run', RUN, '--sha', SHA, '--redact-env', 'A', '--redact-env', 'B'];
    assert.deepEqual(parseArgs(args), { workflow: 'w', step: STEP, log: '/tmp/x', run: RUN, sha: SHA, redactEnv: ['A', 'B'] });
    assert.equal(parseArgs(args.slice(2)), null);
    assert.equal(parseArgs([...args, '--other', 'x']), null);
  });
});
