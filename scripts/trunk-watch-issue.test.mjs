import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { errorLines, failureKey, fenced, LABEL, parseArgs, quoteFailure, readReport, redact, reportFailure } from './trunk-watch-issue.mjs';

// The trunk watch's failure report against a fake gh, through both steps (`quote` in the failed job, `file` in the job
// that writes issues). The log plants a subdomain, a workers.dev host, setup tokens in each form a log writes them,
// bearer tokens, a secret split by colour codes, an encoded secret and an API token; every test greps all that gh was
// given (argv and stdin) for them, so a value that would reach the public issue fails it.
const SUB = 'planted-sub-9z';
const HOST = `fletch-pv-1.${SUB}.workers.dev`;
const SETUP = 'PLANTED-SETUP-TOKEN-abc123';
const SETUP_ENV = 'plantedSetupEnvValue42';
const SETUP_JSON = 'plantedSetupJsonValue43';
const SETUP_ENC = 'plantedSetupEncValue44';
const BEARER = 'PLANTEDbearerVALUE0123456789';
const BEARER_LOWER = 'plantedlowerbearer9876';
const TOKEN = 'Planted0Cloudflare1Api2Token3Value4Abcde'; // 40 characters, the shape of a Cloudflare API token
const COLOURED = 'colouredSecretValue77';
const ENCODED = 'p@ss/w0rd+key=planted';
const REPO = 'kltdwrds/fletch';
const RUN = `https://github.com/${REPO}/actions/runs/42`;
const SHA = 'c'.repeat(40);
const STEP = 'Deploy main to the staging slot (pnpm preview staging deploy --render)';
const ESC = '\u001b';

const LOG = [
  '2026-12-10T04:55:23.1600906Z $ node scripts/preview.mjs staging deploy --render',
  `2026-12-10T04:55:27.4024509Z preview: deploying fletch-pv-1 at https://${HOST} (this worktree)`,
  ...Array.from({ length: 7 }, (_, i) => `2026-12-10T04:55:2${i}.0000000Z warn: a request failed (retry ${i + 1}), retrying`),
  `2026-12-10T04:55:28.0000000Z curl -H "authorization: Bearer ${BEARER}" https://${HOST}/login?setup=${SETUP}`,
  `2026-12-10T04:55:28.1000000Z authorization: bearer ${BEARER_LOWER} failed`,
  `2026-12-10T04:55:28.2000000Z error: SETUP_TOKEN=${SETUP_ENV} {"setup": "${SETUP_JSON}"} /login%3Fsetup%3D${SETUP_ENC}`,
  `2026-12-10T04:55:28.3000000Z error: CLOUDFLARE_API_TOKEN ${TOKEN} key ${ESC}[36m${COLOURED.slice(0, 8)}${ESC}[0m${COLOURED.slice(8)}`,
  `2026-12-10T04:55:28.4000000Z error: sent ${encodeURIComponent(ENCODED)} and ${Buffer.from(ENCODED).toString('base64')}`,
  `2026-12-10T04:55:37.8533312Z ${ESC}[31mPREVIEW_STAGING_NOT_PROVEN: staging's /health did not name ${SHA}; last: no answer from ${HOST}${ESC}[0m`,
  '2026-12-10T04:55:37.9198410Z ##[error]Process completed with exit code 1.',
].join('\n');
const SECRETS = [SUB, COLOURED, ENCODED];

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

const PLANTED = [SUB, HOST, SETUP, SETUP_ENV, SETUP_JSON, SETUP_ENC, BEARER, BEARER_LOWER, TOKEN, COLOURED, ENCODED, encodeURIComponent(ENCODED), Buffer.from(ENCODED).toString('base64')];
const leaks = (text) => PLANTED.filter((v) => text.includes(v));
/** Both steps, as the workflow runs them: `quote`'s JSON passes through a job output to `file`. */
const report = (gh, extra = {}) => reportFailure({ repo: REPO, workflow: 'deploy-staging', run: RUN, sha: SHA, io: gh.io, ...readReport(JSON.stringify(quoteFailure({ step: STEP, log: LOG, secrets: SECRETS }))), ...extra });

describe('trunk watch: a failed run becomes one issue', () => {
  it('opens a labelled issue naming the step, the run, the commit and the refusal line, with nothing planted in it', () => {
    const gh = fakeGh();
    const r = report(gh);
    assert.equal(r.action, 'created');
    const create = gh.calls.find((c) => c.argv[1] === 'issue' && c.argv[2] === 'create');
    assert.ok(create, 'an issue was created');
    assert.deepEqual(create.argv.slice(create.argv.indexOf('--label'), create.argv.indexOf('--label') + 2), ['--label', LABEL]);
    assert.equal(create.argv[create.argv.indexOf('--title') + 1], `deploy-staging fails at "${STEP}": PREVIEW_STAGING_NOT_PROVEN`);
    for (const want of [STEP, RUN, SHA, `PREVIEW_STAGING_NOT_PROVEN: staging's /health did not name ${SHA}`, '##[error]Process completed', r.key.marker]) assert.ok(create.input.includes(want), `the body names ${want}`);
    assert.ok(!create.input.includes(ESC), 'colour codes are stripped');
    assert.ok(!/^\d{4}-\d\d-\d\dT/m.test(create.input), 'log stamps are stripped');
    assert.deepEqual(leaks(gh.sent()), []);
  });

  it('comments on the open issue tracking the same step and code instead of opening another', () => {
    const { marker } = failureKey('deploy-staging', STEP, quoteFailure({ step: STEP, log: LOG, secrets: SECRETS }).lines);
    const gh = fakeGh({ open: [{ number: 7, body: 'other' }, { number: 9, body: `old report\n${marker}` }] });
    const r = report(gh);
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

  it('quotes the refusal and the error annotation even after more than six earlier error lines, in log order', () => {
    const lines = errorLines(LOG);
    assert.equal(lines.length, 6);
    assert.match(lines.at(-2), /^PREVIEW_STAGING_NOT_PROVEN: /);
    assert.equal(lines.at(-1), '##[error]Process completed with exit code 1.');
    assert.deepEqual(errorLines('one\ntwo\nthree'), ['one', 'two', 'three'], 'the last lines when none says error');
  });

  it('redacts a secret split by colour codes, its encoded forms, every setup and bearer form, and token-shaped strings, keeping a commit', () => {
    const out = redact(LOG, SECRETS);
    assert.ok(!out.includes(ESC), 'colour codes go before the values are matched');
    assert.deepEqual(leaks(out.replace(new RegExp(`${ESC}\\[[0-9;]*m`, 'g'), '')), [], 'nothing planted shows once colour is gone');
    assert.ok(out.includes(SHA), 'a commit is not a secret');
    assert.equal(redact(`a ${SUB} b ${SUB}x`, [SUB, `${SUB}x`]), 'a *** b ***');
    assert.equal(redact('https://other-thing.someone.workers.dev/x'), 'https://<workers.dev host>/x');
    assert.equal(redact('host x%2Eab%2Eworkers%2Edev'), 'host <workers.dev host>');
  });

  it('redacts a short value only where it stands alone', () => {
    assert.equal(redact('sub ab, about ab.x', ['ab']), 'sub ***, about ***.x');
    assert.equal(redact('a b', ['a']), 'a b', 'a single character is not blanked');
  });

  it('no quoted line can close the code fence and write into the issue', () => {
    const gh = fakeGh();
    const lines = ['error: ```', '## Injected heading', '@someone [click](https://example.com)'];
    reportFailure({ repo: REPO, workflow: 'w', step: 's', lines, run: RUN, sha: SHA, io: gh.io });
    const body = gh.calls.find((c) => c.argv[2] === 'create').input;
    const fence = body.match(/^(`{3,})$/m)[1];
    assert.ok(fence.length > 3, 'the fence is longer than the run of backticks in a line');
    assert.equal(fenced(['x']), '```\nx\n```');
    const inside = body.slice(body.indexOf(fence) + fence.length, body.lastIndexOf(fence));
    assert.ok(inside.includes('## Injected heading'), 'the heading stays inside the fence');
  });

  it('files with no lines when the failed job never quoted, naming setup', () => {
    assert.deepEqual(readReport(''), { step: 'Set up (checkout, pnpm, node or install), or a report GitHub withheld', lines: [] });
    assert.deepEqual(readReport('{"step":"x"}').lines, []);
    const gh = fakeGh();
    reportFailure({ repo: REPO, workflow: 'w', run: RUN, sha: SHA, io: gh.io, ...readReport('') });
    assert.ok(gh.calls.find((c) => c.argv[2] === 'create').input.includes('(the step wrote no output)'));
  });

  it('a gh failure is thrown, never reported as done', () => {
    const lines = ['error: x'];
    assert.throws(() => reportFailure({ repo: REPO, workflow: 'w', step: 's', lines, run: RUN, sha: SHA, io: fakeGh({ fail: ['issue list'] }).io }), /gh issue list/);
    assert.throws(() => reportFailure({ repo: REPO, workflow: 'w', step: 's', lines, run: RUN, sha: SHA, io: fakeGh({ fail: ['issue create'] }).io }), /gh issue create/);
  });

  it('takes quote or file with its flags once each, --redact-env repeated for quote alone, and refuses anything else', () => {
    const q = ['quote', '--step', STEP, '--log', '/tmp/x', '--redact-env', 'A', '--redact-env', 'B'];
    assert.deepEqual(parseArgs(q), { mode: 'quote', step: STEP, log: '/tmp/x', redactEnv: ['A', 'B'] });
    const f = ['file', '--workflow', 'w', '--run', RUN, '--sha', SHA];
    assert.deepEqual(parseArgs(f), { mode: 'file', workflow: 'w', run: RUN, sha: SHA, redactEnv: [] });
    assert.equal(parseArgs(q.slice(0, 3)), null);
    assert.equal(parseArgs([...f, '--redact-env', 'A']), null, 'file holds no secret to redact');
    assert.equal(parseArgs([...f, '--sha', SHA]), null);
    assert.equal(parseArgs(['--step', STEP, '--log', '/tmp/x']), null);
  });
});
