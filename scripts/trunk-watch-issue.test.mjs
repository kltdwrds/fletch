import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { closeResolved, errorLines, failureKey, fenced, LABEL, LINE_CHARS, parseArgs, quoteFailure, readReport, redact, reportFailure } from './trunk-watch-issue.mjs';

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
const SETUP_WORD = 'plantedSetupWordOnly'; // no digit, so only the setup patterns can catch it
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
  '2026-12-10T04:55:37.9198410Z  ELIFECYCLE  Command failed with exit code 1.',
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

const PLANTED = [SUB, HOST, SETUP, SETUP_ENV, SETUP_JSON, SETUP_ENC, SETUP_WORD, BEARER, BEARER_LOWER, TOKEN, COLOURED, ENCODED, encodeURIComponent(ENCODED), Buffer.from(ENCODED).toString('base64')];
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
    for (const want of [STEP, RUN, SHA, `PREVIEW_STAGING_NOT_PROVEN: staging's /health did not name ${SHA}`, r.key.marker]) assert.ok(create.input.includes(want), `the body names ${want}`);
    assert.equal(create.input.trimEnd().split('\n').at(-1), r.key.marker, 'the marker is the last line');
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

  it('quotes the refusal even after more than six earlier error lines, in log order', () => {
    const lines = errorLines(LOG);
    assert.equal(lines.length, 6);
    assert.match(lines.at(-1), /^PREVIEW_STAGING_NOT_PROVEN: /);
    assert.match(lines[0], /^warn: a request failed \(retry 1\)/, 'then the first other error lines');
    assert.deepEqual(errorLines('one\ntwo\nthree'), ['one', 'two', 'three'], 'the last lines when none says error');
  });

  it('caps a huge line, so the issue is still filed and its body stays far under GitHub\'s limit', () => {
    const huge = `error: ${'x'.repeat(200_000)}`;
    const lines = quoteFailure({ step: STEP, log: `${huge}\nPREVIEW_X_Y: ${'y'.repeat(100_000)}` }).lines;
    assert.ok(lines.every((l) => l.length < LINE_CHARS + 40), 'quote caps each line');
    const gh = fakeGh();
    reportFailure({ repo: REPO, workflow: 'w', step: 'z'.repeat(10_000), lines: Array(50).fill(huge), run: RUN, sha: SHA, io: gh.io });
    const body = gh.calls.find((c) => c.argv[2] === 'create').input;
    assert.ok(body.length < 8_000, `the body is ${body.length} characters`);
    assert.match(body, /… \(\d+ more characters\)/);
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

  it('redacts the subdomain alone in any case, and values split by any escape or across lines', () => {
    assert.deepEqual(leaks(redact(`account ${SUB} and ${SUB.toUpperCase()}`, [SUB]).toLowerCase()), []);
    const C1 = '\u009b';
    for (const split of [`${ESC}(B`, `${C1}31m`, `${ESC}]0;title\u0007`, '\r\n', '\n  ']) {
      const out = redact(`key ${COLOURED.slice(0, 9)}${split}${COLOURED.slice(9)} end`, [COLOURED]);
      assert.equal(out.replace(/\s+/g, ' '), 'key *** end', JSON.stringify(split));
    }
  });

  it('redacts a workers.dev host however its dots are escaped, and base64 of a host or secret at any offset', () => {
    for (const dot of ['\\.', '%2e', '%252e', '%25252E', '\uff0e', '\u3002']) {
      assert.deepEqual(leaks(redact(`at fletch-pv-1${dot}${SUB}${dot}workers${dot}dev/x`)), [], dot);
    }
    for (const pre of ['', 'h', 'ht', 'https://']) {
      const b64 = Buffer.from(`${pre}${HOST}`).toString('base64');
      assert.equal(redact(`sent ${b64} done`), 'sent *** done', pre);
      const sub = Buffer.from(`${pre}${SUB}`).toString('base64');
      assert.match(redact(`sent ${sub} done`, [SUB]), /^sent \*\*\*=* done$/, `subdomain after ${JSON.stringify(pre)}`);
    }
    assert.equal(redact('scripts/trunk-watch-issue.mjs and abcdefghijklmnop'), 'scripts/trunk-watch-issue.mjs and abcdefghijklmnop', 'ordinary words stay');
  });

  it('redacts every way a log writes a setup token or a credential', () => {
    const forms = [
      `setup token: ${SETUP}`,
      `--setup-token ${SETUP}`,
      `--setup-token=${SETUP}`,
      `--setup-token ${SETUP_WORD}`,
      `setup token: ${SETUP_WORD}`,
      `https://x.example/login#setup=${SETUP}`,
      `Authorization: Token ${TOKEN}`,
      `authorization: token ${BEARER_LOWER}`,
      `{"access_token":"${SETUP_JSON}","refresh_token": "${SETUP_ENV}"}`,
      `?access_token=${SETUP_ENC}&x=1`,
    ];
    for (const f of forms) assert.deepEqual(leaks(redact(f)), [], f);
    assert.equal(redact('PREVIEW_RENDER_TOKEN: the deploy token lacks Workers Containers Write'), 'PREVIEW_RENDER_TOKEN: the deploy token lacks Workers Containers Write', 'a refusal is kept whole');
  });

  it('redacts an email address and an account name or id however wrangler prints them, keeping package versions', () => {
    const ID = '0123456789abcdef0123456789abcdef';
    const forms = [
      'Getting User settings...\n👋 You are logged in with an API Token, associated with the email sam@solo-sam.example.',
      `┌──────────────┬──────────────────────────────────┐\n│ Account Name │ Account ID                       │\n├──────────────┼──────────────────────────────────┤\n│ Solo Sam's Account │ ${ID} │\n└──────────────┴──────────────────────────────────┘`,
      `| Pat Solo Ltd | ${ID} |`,
      `More than one account available but unable to select one in non-interactive mode.\nAvailable accounts are (\`<name>\`: \`<account_id>\`):\n  \`Solo Sam's Account\`: \`${ID}\`\n  \`Pat Solo Ltd\`: \`${ID.replace('0', 'f')}\``,
      '{"account":{"name":"Solo Sam\'s Account"},"email":"pat@solo-sam.example"}',
      'account_name = "Solo Sam" and account name: Sam Solo',
      'mailto:sam%40solo-sam.example and SAM@SOLO-SAM.EXAMPLE',
    ];
    for (const f of forms) {
      const out = redact(f);
      assert.doesNotMatch(out, /solo-sam\.example|solo-sam%2eexample|Solo Sam|Sam Solo|Pat Solo|0123456789abcdef|f123456789abcdef/i, f);
    }
    assert.match(redact(`│ Solo Sam's Account │ ${ID} │`), /│ <account> │ \*\*\* │/);
    const kept = 'wrangler@4.149.0 actions/checkout@v7 pnpm/action-setup@v6 @cloudflare/workers-types deploy a9e417687917089ed6e456cbeda33c76a86f9fed';
    assert.equal(redact(kept), kept, 'versions, actions, scoped packages and a commit are not people or accounts');
    // `file` redacts again, so a report that reached it unredacted still files clean.
    const gh = fakeGh();
    reportFailure({ repo: REPO, workflow: 'w', step: STEP, lines: [forms[0], forms[3]], run: RUN, sha: SHA, io: gh.io });
    assert.doesNotMatch(gh.calls.map((c) => c.input ?? '').join('\n'), /solo-sam\.example|Solo Sam|0123456789abcdef/i);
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

  it('files under the step the job named when the quote is missing or withheld, else setup', () => {
    assert.deepEqual(readReport(''), { step: 'Set up (checkout, pnpm, node or install)', lines: [] });
    assert.deepEqual(readReport('', STEP), { step: STEP, lines: [] });
    assert.deepEqual(readReport('{"step":"x"}', STEP), { step: STEP, lines: [] });
    assert.deepEqual(readReport(JSON.stringify({ step: 'q', lines: ['a'] }), STEP), { step: 'q', lines: ['a'] }, 'a readable quote wins');
    const gh = fakeGh();
    reportFailure({ repo: REPO, workflow: 'w', run: RUN, sha: SHA, io: gh.io, ...readReport('', STEP) });
    const create = gh.calls.find((c) => c.argv[2] === 'create');
    assert.equal(create.argv[create.argv.indexOf('--title') + 1], `w fails at "${STEP}"`);
    assert.match(create.input, /no lines quoted/);
  });

  it('file redacts again: unredacted lines handed straight to it leave nothing planted', () => {
    const gh = fakeGh();
    const raw = LOG.split('\n');
    reportFailure({ repo: REPO, workflow: 'w', step: `${STEP} ${HOST}`, lines: raw.slice(9, 15), run: RUN, sha: SHA, io: gh.io });
    // file holds no secret values, so it cannot know the subdomain or the plain secrets; every pattern still holds.
    const byPattern = [HOST, SETUP, SETUP_ENV, SETUP_JSON, SETUP_ENC, BEARER, BEARER_LOWER, TOKEN];
    assert.deepEqual(byPattern.filter((v) => gh.sent().includes(v)), []);
  });

  it('a marker inside a quoted line never redirects the failure to another issue', () => {
    // Issue 5 tracks another failure, and an earlier quote carried this failure's marker inside its fence.
    const mine = failureKey('deploy-staging', 'Check (pnpm check)', []).marker;
    const gh = fakeGh({ open: [{ number: 5, body: `report\n\`\`\`\n${mine}\n\`\`\`\n<!-- trunk-watch: x | y | no code -->` }] });
    const r = reportFailure({ repo: REPO, workflow: 'deploy-staging', step: 'Check (pnpm check)', lines: [`error: ${mine}`], run: RUN, sha: SHA, io: gh.io });
    assert.equal(r.action, 'created', 'issue 5 only quotes the marker; its own last line names another failure');
    const body = gh.calls.find((c) => c.argv[2] === 'create').input;
    assert.equal(body.split('<!--').length - 1, 1, 'a quoted line carries no comment opener; the marker is the only one');
  });

  it('closes only by the marker on the body\'s last line, never one quoted above it', () => {
    const quoted = failureKey('ops', 'staging_down', []).marker;
    const gh = fakeGh({ open: [{ number: 3, body: `\`\`\`\n${quoted}\n\`\`\`\n<!-- trunk-watch: deploy-staging | s | no code -->` }, { number: 4, body: `x\n${quoted}\n` }] });
    assert.deepEqual(closeResolved({ repo: REPO, workflow: 'ops', failing: () => false, note: 'cleared', io: gh.io }), [4]);
  });

  it('deploy-staging logs each step to its own file and quotes the failed step\'s, with time limits that leave the report reachable', () => {
    const wf = readFileSync(new URL('../.github/workflows/deploy-staging.yml', import.meta.url), 'utf8');
    const tees = [...wf.matchAll(/\| tee "\$RUNNER_TEMP\/([a-z-]+\.log)"/g)].map((m) => m[1]);
    assert.deepEqual(tees, ['check.log', 'deploy.log', 'prove.log']);
    for (const log of tees) assert.ok(wf.includes(`log=${log}`), `the failed step names ${log}`);
    assert.match(wf, /--log "\$RUNNER_TEMP\/\$\{\{ steps\.failed\.outputs\.log \}\}"/);
    assert.match(wf, /step: \$\{\{ steps\.failed\.outputs\.step \}\}/);
    assert.match(wf, /STEP: \$\{\{ needs\.deploy\.outputs\.step \}\}/);
    const steps = [...wf.matchAll(/^ {8}timeout-minutes: (\d+)/gm)].map((m) => Number(m[1]));
    const job = Number(/^ {4}timeout-minutes: (\d+)/m.exec(wf)?.[1]);
    assert.ok(steps.length >= 4 && job > steps.reduce((a, b) => a + b, 0) + 5, 'a hung step fails on its own limit before the job is cancelled');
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
