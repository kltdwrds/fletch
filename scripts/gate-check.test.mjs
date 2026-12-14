import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { authorThreads, KYLE_MARKER, notify, parseArgs, parseCheck, secondCheck, verify } from './gate-check.mjs';

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const BASE = 'c'.repeat(40);
const AUTHOR = 'T-01a25dfa-9cf4-72b7-991f-79ea192fd77c';
const CHECKER = 'T-01a26336-e4d4-75a3-bc9f-f4e01f2f3c5f';
const CHECK = { verdict: 'pass', head: HEAD, checker: `https://ampcode.com/threads/${CHECKER}`, link: 'https://github.com/o/r/actions/runs/1', steps: '1. Open the run.\n2. See the prove step pass.' };
function check(over = {}) {
  const c = { ...CHECK, ...over };
  return [`Gate check: ${c.verdict}`, `Head: ${c.head}`, `Checker: ${c.checker}`, `For Kyle: ${c.link}`, c.steps].join('\n');
}
const authors = new Set([AUTHOR.toLowerCase()]);

describe('[F33] the second check on a gated pull request (D-0045)', () => {
  it('reads a check comment, and nothing from other comments', () => {
    assert.deepEqual(parseCheck(check()), { pass: true, head: HEAD, checker: CHECKER.toLowerCase(), link: 'https://github.com/o/r/actions/runs/1', steps: '1. Open the run.\n2. See the prove step pass.' });
    assert.equal(parseCheck(`Looks good.\n${check()}`), null, 'the verdict must be the first line');
    assert.equal(parseCheck(check({ head: 'abc' })).head, null);
    assert.equal(parseCheck(check({ link: 'javascript:alert(1)' })).link, null);
  });

  it('passes only the owner\'s newest check of this head, by a thread that wrote none of the commits', () => {
    const c = (body, login = 'o') => ({ login, body });
    const run = (comments, a = authors) => secondCheck({ comments, owner: 'o', head: HEAD, authors: a });
    assert.deepEqual([run([c(check())]).ok, run([c(check())]).code], [true, null]);
    assert.equal(run([]).code, 'GATE_CHECK_MISSING');
    assert.equal(run([c(check({ head: OLD }))]).code, 'GATE_CHECK_MISSING', 'a check of an older head does not cover a push');
    assert.equal(run([c(check(), 'someone')]).code, 'GATE_CHECK_MISSING', 'another account\'s comment is not a check');
    assert.equal(run([c(check()), c(check({ verdict: 'fail' }))]).code, 'GATE_CHECK_FAILED', 'a later fail undoes a pass');
    assert.equal(run([c(check({ verdict: 'fail' })), c(check())]).ok, true, 'a later pass after the fix stands');
    assert.equal(run([c(check({ checker: `https://ampcode.com/threads/${AUTHOR}` }))]).code, 'GATE_CHECK_SELF');
    assert.equal(run([c(check({ checker: `https://ampcode.com/threads/${AUTHOR.toUpperCase()}` }))]).code, 'GATE_CHECK_SELF', 'in any letter case');
    assert.equal(run([c(check({ checker: 'me' }))]).code, 'GATE_CHECK_NO_CHECKER');
    assert.equal(run([c(check({ link: 'see the PR' }))]).code, 'GATE_CHECK_NO_LINK');
    assert.equal(run([c(check({ steps: '' }))]).code, 'GATE_CHECK_NO_STEPS');
  });

  it('takes the author threads from every trailer form in the commit messages, and nothing from prose', () => {
    const log = `feat: x\n\nThread: https://ampcode.com/threads/${AUTHOR}\n\nfix: y\n\nAmp-Thread-ID: https://ampcode.com/threads/T-11111111-2222-3333-4444-555555555555\n\ndocs: z mentions ${CHECKER} in prose\n`;
    assert.deepEqual([...authorThreads(log)], [AUTHOR.toLowerCase(), 't-11111111-2222-3333-4444-555555555555']);
  });

  it('verifies against gh and git through io, reading comments past the first page', () => {
    const calls = [];
    const filler = Array.from({ length: 100 }, () => ({ user: { login: 'o' }, body: 'noise' }));
    const io = {
      git: (args) => {
        calls.push(['git', ...args]);
        return `Thread: https://ampcode.com/threads/${AUTHOR}\n`;
      },
      gh: (args) => {
        calls.push(['gh', ...args]);
        return JSON.stringify(args[1].endsWith('page=1') ? filler : [{ user: { login: 'o' }, body: check() }]);
      },
    };
    assert.equal(verify({ repo: 'o/r', pr: '7', base: BASE, head: HEAD, io }).ok, true);
    assert.deepEqual(calls[0], ['git', 'log', '--format=%B', `${BASE}..${HEAD}`]);
    assert.equal(calls.filter((c) => c[0] === 'gh').length, 2);
  });

  it('tells Kyle on one issue: opens it once, then comments, with the check\'s link and steps', () => {
    const issues = [];
    const posted = [];
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return JSON.stringify([{ user: { login: 'o' }, body: check() }]);
        if (args[0] === 'pr') return JSON.stringify({ title: 'fix(ci): `x`\nINJECT', headRefOid: HEAD });
        if (args[1] === 'list') return JSON.stringify(issues);
        if (args[1] === 'create') {
          issues.push({ number: 9, body: input });
          return 'https://github.com/o/r/issues/9\n';
        }
        posted.push({ to: args[2], input });
        return '';
      },
    };
    assert.equal(notify({ repo: 'o/r', pr: '7', sha: HEAD, io }), 9);
    assert.ok(issues[0].body.trimEnd().endsWith(KYLE_MARKER));
    assert.match(issues[0].body, /#7 merged as a{40}: fix\(ci\): {2}x {2}INJECT/);
    assert.match(issues[0].body, /Look at: https:\/\/github\.com\/o\/r\/actions\/runs\/1\n\n1\. Open the run\./);
    assert.equal(notify({ repo: 'o/r', pr: '8', sha: HEAD, io }), 9);
    assert.deepEqual([issues.length, posted.length, posted[0].to], [1, 1, '9']);
  });

  it('still tells Kyle about a gated merge that had no passing check', () => {
    let body = '';
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return '[]';
        if (args[0] === 'pr') return JSON.stringify({ title: 't', headRefOid: HEAD });
        if (args[1] === 'list') return JSON.stringify([{ number: 3, body: `x\n${KYLE_MARKER}` }]);
        body = input;
        return '';
      },
    };
    notify({ repo: 'o/r', pr: '7', sha: HEAD, io });
    assert.match(body, /without a passing second check .*GATE_CHECK_MISSING/);
  });

  it('refuses strange arguments', () => {
    assert.deepEqual(parseArgs(['verify', '--repo', 'o/r', '--pr', '7', '--base', BASE, '--head', HEAD]), { mode: 'verify', repo: 'o/r', pr: '7', base: BASE, head: HEAD });
    assert.equal(parseArgs(['verify', '--repo', 'o/r', '--pr', '7', '--base', BASE, '--base', HEAD]), null);
    assert.equal(parseArgs(['notify', '--repo', 'o/r', '--pr', '7; rm', '--sha', HEAD]), null);
    assert.equal(parseArgs(['notify', '--repo', 'o/r', '--pr', '7', '--sha', 'HEAD']), null);
    assert.equal(parseArgs(['merge']), null);
  });
});
