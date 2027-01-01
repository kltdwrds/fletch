import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { authorThreads, checkerLabel, commitThreads, fenced, KYLE_MARKER, KYLE_TITLE, linkOf, MAX_LINK, MAX_STEPS, notify, parseArgs, parseCheck, secondCheck, verify } from './gate-check.mjs';
import { PROTECTED } from './gate-guard.mjs';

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
const authors = new Set([AUTHOR]);
/** The pull request's commits as GitHub lists them: one by the author thread unless given. */
const AUTHORED = [{ sha: 'd'.repeat(40), commit: { message: `feat: x\n\nThread: https://ampcode.com/threads/${AUTHOR}` } }];
/** A fake `gh api` for notify: the pull request's commits, or its comments. */
const api = (args, commentsList, commits = AUTHORED) => JSON.stringify(/\/pulls\/\d+\/commits/.test(args[1]) ? commits : commentsList.map((c) => ({ created_at: BEFORE, ...c })));
/** When the fake pull request merged, and a time before it. */
const MERGED = '2026-12-14T20:00:00Z';
const BEFORE = '2026-12-14T19:00:00Z';

describe('[F33] the second check on a gated pull request (D-0045)', () => {
  it('reads a check comment, and nothing from other comments', () => {
    assert.deepEqual(parseCheck(check()), { pass: true, head: HEAD, checker: CHECKER, link: 'https://github.com/o/r/actions/runs/1', steps: '1. Open the run.\n2. See the prove step pass.' });
    assert.equal(parseCheck(`Looks good.\n${check()}`), null, 'the verdict must be the first line');
    assert.equal(parseCheck(check({ head: 'abc' })).head, null);
    assert.equal(parseCheck(check({ link: 'javascript:alert(1)' })).link, null);
    for (const link of ['https://a.example/<b>x</b>', 'https://a.example/x)', 'https://a.example/[x]', 'https://a.example/"x', "https://a.example/'x", 'https://a.example/`x', 'https://a.example/ x']) {
      assert.equal(parseCheck(check({ link })).link, null, link);
    }
    assert.equal(parseCheck(check({ link: 'https://a.example/p?q=1&r=%20#s' })).link, 'https://a.example/p?q=1&r=%20#s');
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
    assert.deepEqual([...authorThreads(log)], [AUTHOR, 'T-11111111-2222-3333-4444-555555555555']);
  });

  it('verifies against gh and git through io, reading comments past the first page', () => {
    const calls = [];
    const filler = Array.from({ length: 100 }, () => ({ user: { login: 'o' }, body: 'noise' }));
    const io = {
      git: (args) => {
        calls.push(['git', ...args]);
        return `${HEAD}\0feat: x\n\nThread: https://ampcode.com/threads/${AUTHOR}\n\x1e\n`;
      },
      gh: (args) => {
        calls.push(['gh', ...args]);
        return JSON.stringify(args[1].endsWith('page=1') ? filler : [{ user: { login: 'o' }, body: check() }]);
      },
    };
    assert.equal(verify({ repo: 'o/r', pr: '7', base: BASE, head: HEAD, io }).ok, true);
    assert.deepEqual(calls[0], ['git', 'log', '--format=%H%x00%B%x1e', `${BASE}..${HEAD}`]);
    assert.equal(calls.filter((c) => c[0] === 'gh').length, 2);
  });

  it('judges the commits\' own threads in verify, so a self-check or an unnamed author fails on the path gate-guard runs', () => {
    const at = (log) => ({ git: () => log, gh: () => JSON.stringify([{ user: { login: 'o' }, body: check() }]) });
    const commit = (sha, body) => `${sha}\0${body}\n\x1e\n`;
    const by = (t) => `feat: x\n\nThread: https://ampcode.com/threads/${t}`;
    const run = (log) => verify({ repo: 'o/r', pr: '7', base: BASE, head: HEAD, io: at(log) }).code;
    assert.equal(run(commit(HEAD, by(AUTHOR))), null);
    assert.equal(run(commit(OLD, by(AUTHOR)) + commit(HEAD, by(CHECKER))), 'GATE_CHECK_SELF', 'the checker wrote one of the commits');
    assert.equal(run(commit(OLD, by(AUTHOR)) + commit(HEAD, 'fix: by hand')), 'GATE_CHECK_AUTHOR_UNKNOWN', 'one commit names no thread');
    assert.equal(run(''), 'GATE_CHECK_AUTHOR_UNKNOWN', 'no commits');
  });

  it('tells Kyle on one issue: opens it once, then comments, with the check\'s link and steps', () => {
    const issues = [];
    const posted = [];
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, [{ user: { login: 'o' }, body: check() }]);
        if (args[0] === 'pr') return JSON.stringify({ title: 'fix(ci): `x`\nINJECT', headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return JSON.stringify(issues);
        if (args[1] === 'create') {
          issues.push({ number: 9, title: KYLE_TITLE, author: { login: 'app/github-actions' }, body: input });
          return 'https://github.com/o/r/issues/9\n';
        }
        posted.push({ to: args[2], input });
        return '';
      },
    };
    assert.equal(notify({ repo: 'o/r', pr: '7', sha: HEAD, io }), 9);
    assert.ok(issues[0].body.trimEnd().endsWith(KYLE_MARKER));
    assert.match(issues[0].body, /#7 merged as a{40}: `fix\(ci\): {2}x {2}INJECT`\n/);
    assert.ok(issues[0].body.includes('Look at: <https://github.com/o/r/actions/runs/1>\n\nSteps, as the check gave them:\n\n```text\n1. Open the run.\n2. See the prove step pass.\n```'), issues[0].body);
    assert.equal(notify({ repo: 'o/r', pr: '8', sha: HEAD, io }), 9);
    assert.deepEqual([issues.length, posted.length, posted[0].to], [1, 1, '9']);
  });

  /** A notify over one check comment and a PR whose head is HEAD, merged as `sha`; returns the body it posted. */
  const told = (body, { sha = OLD, title = 't', listed = null, commits = AUTHORED } = {}) => {
    let posted = '';
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, body === null ? [] : [{ user: { login: 'o' }, body }], commits);
        if (args[0] === 'pr') return JSON.stringify({ title, headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return JSON.stringify(listed ?? []);
        posted = input;
        return 'https://github.com/o/r/issues/2\n';
      },
    };
    const n = notify({ repo: 'o/r', pr: '7', sha, io });
    return { posted, n };
  };

  it('judges the check on the PR head, not the merge commit, with the guard\'s own verdict', () => {
    assert.match(told(check(), { sha: OLD }).posted, /Checked by the thread its check names/, 'the merge commit is not the head the check named');
    const noChecker = told(check({ checker: 'me' })).posted;
    assert.match(noChecker, /without a passing second check .*GATE_CHECK_NO_CHECKER/);
    assert.doesNotMatch(noChecker, /threads\/null|Checked by/);
    assert.match(told(check({ steps: '' })).posted, /GATE_CHECK_NO_STEPS/);
  });

  it('shows the check\'s steps and link inert: no mention, image, link, HTML, fake line or broken fence renders', () => {
    const hostile = ['@kltdwrds look', '![x](https://evil.example/i.png)', '[#12 merged](https://evil.example)', '<details><summary>x</summary>', '````', '~~~', '#7 merged as abc: fake', '`````` inside'].join('\n');
    const { posted } = told(check({ steps: hostile }));
    const fence = '```````';
    assert.ok(posted.includes(`${fence}text\n${hostile}\n${fence}`), posted);
    const outside = posted.replace(`${fence}text\n${hostile}\n${fence}`, '');
    assert.equal(outside.split('\n').filter((l) => l.startsWith('#7 merged')).length, 1, 'outside the fence, only the real line opens with it');
    assert.equal(fenced('a ``` b'), '````text\na ``` b\n````');
    assert.equal(fenced('plain'), '```text\nplain\n```');
    // A link with markup in it is no link at all, so the notice says the check did not pass.
    assert.match(told(check({ link: 'https://a.example/<b>x</b>' })).posted, /GATE_CHECK_NO_LINK/);
  });

  it('keeps the whole notice under GitHub\'s comment limit, however long the steps or the title', () => {
    const { posted } = told(check({ steps: 'x'.repeat(200_000) }), { title: 'y'.repeat(10_000) });
    assert.ok(posted.length < 65_536, String(posted.length));
    assert.match(posted, new RegExp(`cut at ${MAX_STEPS} characters`));
    assert.ok(posted.includes(`: \`${'y'.repeat(200)}\`\n`), 'the title is cut at 200');
    assert.ok(!posted.includes('y'.repeat(201)));
    // A new issue carries the same notice inside its intro, still under the limit.
    assert.ok(told(check({ steps: 'x'.repeat(200_000) }), { listed: [] }).posted.length < 65_536);
  });

  it('fits every notice under GitHub\'s 65,536 limit, also with the longest link and steps that are all backticks', () => {
    const link = `https://a.example/${'x'.repeat(MAX_LINK - 'https://a.example/'.length)}`;
    assert.equal(linkOf(link), link);
    assert.equal(linkOf(`${link}x`), null, 'one character past MAX_LINK is no link');
    for (const steps of ['`'.repeat(200_000), `${'`'.repeat(MAX_STEPS - 1)}a`, '~'.repeat(200_000)]) {
      for (const listed of [null, []]) {
        const { posted } = told(check({ link, steps }), { title: '`'.repeat(10_000), listed });
        assert.ok(posted.includes(`Look at: <${link}>`), 'the link is told whole');
        assert.ok(posted.length < 65_536, String(posted.length));
      }
    }
  });

  it('says checked only when the guard would pass it on that head, authors included', () => {
    // A newer owner comment on the same head naming one of the PR's own threads as checker: a self-check, not told as checked.
    const self = told(`${check()}\n`, { commits: AUTHORED }).posted;
    assert.match(self, /Checked by/);
    const late = check({ checker: `https://ampcode.com/threads/${AUTHOR}`, link: 'https://b.example/other' });
    const io = (list, commits = AUTHORED) => ({
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, list, commits);
        if (args[0] === 'pr') return JSON.stringify({ title: 't', headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return '[]';
        io.posted = input;
        return 'https://github.com/o/r/issues/2\n';
      },
    });
    const both = io([{ user: { login: 'o' }, body: check() }, { user: { login: 'o' }, body: late }]);
    notify({ repo: 'o/r', pr: '7', sha: OLD, io: both });
    assert.match(io.posted, /without a passing second check .*GATE_CHECK_SELF/);
    assert.doesNotMatch(io.posted, /b\.example|Checked by/);
    // A commit on the pull request that names no thread: its author cannot be told from the checker.
    const unnamed = io([{ user: { login: 'o' }, body: check() }], [...AUTHORED, { sha: 'e'.repeat(40), commit: { message: 'fix: by hand' } }]);
    notify({ repo: 'o/r', pr: '7', sha: OLD, io: unnamed });
    assert.match(io.posted, /GATE_CHECK_AUTHOR_UNKNOWN/);
    // The commits are read from the pull request, every page.
    const pages = [];
    const paged = io([{ user: { login: 'o' }, body: check() }]);
    const gh = paged.gh;
    paged.gh = (args, input) => {
      if (args[0] === 'api' && /\/pulls\/7\/commits/.test(args[1])) {
        pages.push(args[1]);
        return JSON.stringify(/page=1$/.test(args[1]) ? Array.from({ length: 100 }, () => AUTHORED[0]) : [{ sha: 'e'.repeat(40), commit: { message: 'x' } }]);
      }
      return gh(args, input);
    };
    notify({ repo: 'o/r', pr: '7', sha: OLD, io: paged });
    assert.deepEqual([pages.length, /GATE_CHECK_AUTHOR_UNKNOWN/.test(io.posted)], [2, true]);
  });

  it('tells apart Duet threads as well as Amp threads, since fletch left Amp (D-0052)', () => {
    const DUET_AUTHOR = 'cmsg_01YFn73Mt4CZ83R5y3thi1Kr1eLEYgKXDCX4LUqKzssqUr';
    const DUET_CHECKER = 'cmsg_01YFn73Mt4CZ83R5y3thi1KrZZZZZZZZZZZZZZZZZZZZ';
    const log = `feat: x\n\nThread: ${DUET_AUTHOR}\n\nfix: y\n\nThread: https://x.example/${DUET_CHECKER}, CMSG_AAAAAAAAAAAAAAAAAAAA\n`;
    assert.deepEqual([...authorThreads(log)], [DUET_AUTHOR, DUET_CHECKER, 'cmsg_AAAAAAAAAAAAAAAAAAAA'], 'every id on a trailer line, as written');
    const run = (checker, a) => secondCheck({ comments: [{ login: 'o', body: check({ checker }) }], owner: 'o', head: HEAD, authors: authorThreads(a.map((t) => `Thread: ${t}`).join('\n')), unmarked: [] });
    assert.equal(run(DUET_CHECKER, [DUET_AUTHOR]).ok, true, 'another Duet thread checks a Duet thread');
    assert.equal(run(CHECKER, [DUET_AUTHOR]).ok, true, 'an Amp thread still checks');
    assert.equal(run(DUET_AUTHOR, [DUET_AUTHOR]).code, 'GATE_CHECK_SELF');
    assert.equal(run(DUET_AUTHOR.toLowerCase(), [DUET_AUTHOR]).code, 'GATE_CHECK_SELF', 'in any letter case');
    // A Claude thread also has a session id that cannot be tied to its cmsg_ id, so a session id is no thread here:
    // the author cannot pass its own work by signing the check with its session.
    assert.equal(run('cse_012VnHfcjVBzYLPhEMWD2Kng', [DUET_AUTHOR]).code, 'GATE_CHECK_NO_CHECKER', 'a cse_ session id is no checker');
    assert.equal(run('session_012VnHfcjVBzYLPhEMWD2Kng', [DUET_AUTHOR]).code, 'GATE_CHECK_NO_CHECKER', 'a session_ id is no checker');
    assert.equal(run(DUET_CHECKER, ['cse_012VnHfcjVBzYLPhEMWD2Kng']).code, 'GATE_CHECK_AUTHOR_UNKNOWN', 'a commit naming only a session names no thread');
    for (const cut of [`${DUET_AUTHOR.slice(0, 30)}…`, `${DUET_AUTHOR.slice(0, 30)}...`, `${DUET_AUTHOR.slice(0, 30)}-${DUET_AUTHOR.slice(30)}`, `${DUET_AUTHOR.slice(0, 30)}\u212A`]) {
      assert.equal(run(cut, [DUET_AUTHOR]).code, 'GATE_CHECK_NO_CHECKER', `an id cut short is no id: ${cut}`);
    }
    assert.equal(run(DUET_AUTHOR.slice(0, 24), [DUET_AUTHOR]).code, 'GATE_CHECK_SELF', 'an id that starts another may be the same thread');
    assert.equal(run(DUET_CHECKER, [`${DUET_AUTHOR.slice(0, 30)}…`]).code, 'GATE_CHECK_AUTHOR_UNKNOWN', 'a commit whose id is cut short names no thread');
    assert.equal(run('cmsg_short', [DUET_AUTHOR]).code, 'GATE_CHECK_NO_CHECKER', 'too short to be an id');
    assert.equal(run(`xcmsg_${DUET_AUTHOR.slice(5)}`, [DUET_AUTHOR]).code, 'GATE_CHECK_NO_CHECKER', 'inside a longer word is no id');
    assert.equal(parseCheck(check({ checker: `CMSG_${DUET_CHECKER.slice(5)}` })).checker, DUET_CHECKER, 'the id keeps its own case');
    assert.equal(checkerLabel(CHECKER), `<https://ampcode.com/threads/${CHECKER}>`);
    assert.equal(checkerLabel(DUET_CHECKER), `\`${DUET_CHECKER}\``, 'no link for an id with no public page');
  });

  it('shows Kyle a Duet checker by its real id, in its own case', () => {
    const DUET = 'cmsg_01YFn73Mt4CZ83R5y3thi1KrZZZZZZZZZZZZZZZZZZZZ';
    const line = told(check({ checker: DUET })).posted.split('\n').find((l) => l.startsWith('Checked by'));
    assert.ok(line.startsWith(`Checked by the thread its check names, \`${DUET}\`. `), line);
  });

  it('gives Kyle a checker link that opens the checking thread, however the check wrote its id', () => {
    for (const written of [CHECKER, CHECKER.toUpperCase().replace('T-', 't-'), `${CHECKER};`, `see https://ampcode.com/threads/${CHECKER.toUpperCase()}.`]) {
      const line = told(check({ checker: written })).posted.split('\n').find((l) => l.startsWith('Checked by'));
      // An autolink in angle brackets: GitHub ends it at `>`, so no punctuation after it joins the URL.
      assert.ok(line.startsWith(`Checked by the thread its check names, <https://ampcode.com/threads/${CHECKER}>. `), `${written}: ${line}`);
    }
    // The same thread written in another case is still the author: a self-check.
    const upper = `https://ampcode.com/threads/T-${AUTHOR.slice(2).toUpperCase()}`;
    assert.equal(secondCheck({ comments: [{ login: 'o', body: check({ checker: upper }) }], owner: 'o', head: HEAD, authors, unmarked: [] }).code, 'GATE_CHECK_SELF');
  });

  it('counts only checks posted by the merge, and reads every commit GitHub lists', () => {
    const with_ = (list, view = { title: 't', headRefOid: HEAD, mergedAt: MERGED }, commits = AUTHORED) => {
      let posted = '';
      notify({
        repo: 'o/r',
        pr: '7',
        sha: OLD,
        io: {
          git: () => '',
          gh: (args, input) => {
            if (args[0] === 'api') return /\/commits/.test(args[1]) ? JSON.stringify(commits.slice((Number(/[?&]page=(\d+)/.exec(args[1])[1]) - 1) * 100).slice(0, 100)) : JSON.stringify(list);
            if (args[0] === 'pr') return JSON.stringify(view);
            if (args[1] === 'list') return '[]';
            posted = input;
            return 'https://github.com/o/r/issues/2\n';
          },
        },
      });
      return posted;
    };
    const c = (created_at) => ({ user: { login: 'o' }, body: check(), ...(created_at ? { created_at } : {}) });
    assert.match(with_([c(BEFORE)]), /Checked by/);
    assert.match(with_([c(MERGED)]), /Checked by/, 'posted in the merge\'s second');
    assert.match(with_([c('2026-12-14T20:00:01Z')]), /GATE_CHECK_MISSING/, 'a pass posted after the merge');
    assert.match(with_([c(null)]), /GATE_CHECK_MISSING/, 'a comment with no time');
    assert.match(with_([c(BEFORE)], { title: 't', headRefOid: HEAD }), /GATE_CHECK_MISSING/, 'a merge with no time');
    // GitHub lists at most 250 commits of a pull request: with that many, some may be unread, so the author is unknown.
    const many = (n) => Array.from({ length: n }, () => AUTHORED[0]);
    assert.match(with_([c(BEFORE)], undefined, many(249)), /Checked by/);
    assert.match(with_([c(BEFORE)], undefined, many(250)), /GATE_CHECK_AUTHOR_UNKNOWN/);
    assert.match(with_([c(BEFORE)], undefined, [...many(249), { sha: 'e'.repeat(40), commit: { message: 'x' } }]), /GATE_CHECK_AUTHOR_UNKNOWN/, 'the third page is read');
  });

  it('takes a link only when its host is the host it reads as', () => {
    // Joined at run time, so the privacy scan does not read a userinfo link as an email address.
    const AT = '@';
    for (const ok of ['https://github.com/kltdwrds/fletch/pull/307', 'https://a.example:8443/x?y=1#z', 'https://A.Example/x']) assert.equal(linkOf(ok), ok, ok);
    for (const bad of [
      `https://github.com:443${AT}evil.example/kltdwrds/fletch/pull/307`,
      `https://github.com${AT}evil.example/`,
      `https://user:pass${AT}a.example/`,
      'https://a.example:99999999/',
      'https://localhost/',
      'https:///a.example/',
      'http://a.example/',
      'javascript:alert(1)',
      'ftp://a.example/',
      'ftp://a.example.com/x',
      'httpsx://a.example/',
      `https://a.example${AT}b.example/`,
      'https://a.example.@b/',
      'https://a.example/x y',
      'https://a.example"/',
      'https://a.example/<b>x</b>',
      'https://a.example/(x)',
      '',
      null,
    ]) {
      assert.equal(linkOf(bad), null, String(bad));
    }
    assert.match(told(check({ link: `https://github.com:443${AT}evil.example/kltdwrds/fletch/pull/307` })).posted, /GATE_CHECK_NO_LINK/);
  });

  it('still tells Kyle about a gated merge that had no passing check', () => {
    let body = '';
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, []);
        if (args[0] === 'pr') return JSON.stringify({ title: 't', headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return JSON.stringify([{ number: 3, title: KYLE_TITLE, author: { login: 'app/github-actions' }, body: `x\n${KYLE_MARKER}` }]);
        body = input;
        return '';
      },
    };
    notify({ repo: 'o/r', pr: '7', sha: HEAD, io });
    assert.match(body, /without a passing second check .*GATE_CHECK_MISSING/);
  });

  it('fails when a commit names no thread, or none does: its author cannot be told from the checker', () => {
    const log = (...bodies) => bodies.map((b, i) => `${String(i).repeat(40)}\0${b}\n\x1e\n`).join('');
    const marked = `feat: x\n\nThread: https://ampcode.com/threads/${AUTHOR}`;
    assert.deepEqual(commitThreads(log(marked, 'fix: y, written by hand')), { authors: new Set([AUTHOR]), unmarked: ['111111111111'] });
    const run = (l) => secondCheck({ comments: [{ login: 'o', body: check() }], owner: 'o', head: HEAD, ...commitThreads(l) });
    assert.equal(run(log(marked)).ok, true);
    assert.equal(run(log(marked, 'fix: y')).code, 'GATE_CHECK_AUTHOR_UNKNOWN');
    assert.equal(run(log('fix: y')).code, 'GATE_CHECK_AUTHOR_UNKNOWN');
    assert.equal(run('').code, 'GATE_CHECK_AUTHOR_UNKNOWN', 'no commits at all');
  });

  it("tells Kyle only on the issue the workflow's bot opened, never on a look-alike someone else wrote", () => {
    const made = [];
    const commented = [];
    const look = { number: 4, title: KYLE_TITLE, author: { login: 'someone' }, body: `capture\n${KYLE_MARKER}` };
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, [{ user: { login: 'o' }, body: check() }]);
        if (args[0] === 'pr') return JSON.stringify({ title: 't', headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return JSON.stringify([look, { ...look, number: 5, author: { login: 'app/github-actions' }, title: 'Other' }]);
        if (args[1] === 'create') {
          made.push(input);
          return 'https://github.com/o/r/issues/12\n';
        }
        commented.push(args[2]);
        return '';
      },
    };
    assert.equal(notify({ repo: 'o/r', pr: '7', sha: HEAD, io }), 12);
    assert.deepEqual([made.length, commented], [1, []]);
    // The bot's own issue without the marker, and one by a plain `github-actions` login, are not Kyle's either.
    const found = (issue) => {
      const io2 = { ...io, gh: (args, input) => (args[1] === 'list' ? JSON.stringify([issue]) : io.gh(args, input)) };
      return notify({ repo: 'o/r', pr: '7', sha: HEAD, io: io2 });
    };
    const bot = { number: 6, title: KYLE_TITLE, author: { login: 'app/github-actions' }, body: `x\n${KYLE_MARKER}` };
    assert.equal(found(bot), 6);
    assert.equal(found({ ...bot, author: { login: 'github-actions[bot]' } }), 6);
    assert.equal(found({ ...bot, body: 'x' }), 12, 'no marker');
    assert.equal(found({ ...bot, body: `${KYLE_MARKER}\nmore` }), 12, 'the marker not last');
    assert.equal(found({ ...bot, author: { login: 'github-actions' } }), 12, 'a login a person could hold');
    // Two of the bot's issues (two merges at once each opened one): every notice goes to the older.
    const two = { ...io, gh: (args, input) => (args[1] === 'list' ? JSON.stringify([{ ...bot, number: 9 }, bot, { ...bot, number: 7 }]) : io.gh(args, input)) };
    assert.equal(notify({ repo: 'o/r', pr: '7', sha: HEAD, io: two }), 6);
  });

  it('quotes the title inert: no mention, link or HTML in it reaches Kyle live', () => {
    let body = '';
    const io = {
      git: () => '',
      gh: (args, input) => {
        if (args[0] === 'api') return api(args, []);
        if (args[0] === 'pr') return JSON.stringify({ title: 'ok @kltdwrds [look](https://evil.example) <img src=x> `y`', headRefOid: HEAD, mergedAt: MERGED });
        if (args[1] === 'list') return '[]';
        body = input;
        return 'https://github.com/o/r/issues/2\n';
      },
    };
    notify({ repo: 'o/r', pr: '7', sha: HEAD, io });
    const line = body.split('\n').find((l) => l.startsWith('#7 merged'));
    assert.equal(line, `#7 merged as ${HEAD}: \`ok @kltdwrds [look](https://evil.example) <img src=x>  y \``);
    assert.equal((body.match(/@kltdwrds/g) ?? []).length, 1, 'only inside the code span');
  });

  it('tells Kyle only after a gated merge into main, running main\'s own script with no write but issues', () => {
    const wf = readFileSync(new URL('../.github/workflows/gate-notify.yml', import.meta.url), 'utf8');
    assert.match(wf, /^on:\n {2}pull_request_target:\n {4}types: \[closed\]\n/m);
    assert.match(wf, /^ {4}if: github\.event\.pull_request\.merged && github\.event\.pull_request\.base\.ref == 'main' && contains\(github\.event\.pull_request\.labels\.\*\.name, 'gate-change'\)$/m);
    assert.match(wf, /^ {10}ref: main$/m, 'main\'s script, never the head\'s or another base\'s');
    assert.doesNotMatch(wf, /head\.(?:sha|ref)|pull_request\.base\.ref }}/);
    assert.match(wf, /^permissions:\n {2}contents: read\n\n/m);
    assert.match(wf, /^ {4}permissions:\n {6}contents: read\n {6}issues: write\n {6}pull-requests: read\n {4}steps:/m);
    assert.equal((wf.match(/: write/g) ?? []).length, 1, 'issues: write is the only write');
    assert.match(wf, /run: node scripts\/gate-check\.mjs notify --repo "\$REPO" --pr "\$PR" --sha "\$SHA"$/m);
    // Exactly three steps: main's checkout without credentials, node, the notice; nothing else runs as the bot.
    const steps = wf.split(/^ {4}steps:\n/m)[1];
    assert.equal((steps.match(/^ {6}- /gm) ?? []).length, 3);
    assert.match(steps, /^ {6}- uses: actions\/checkout@v7\n {8}with:\n {10}ref: main\n {10}persist-credentials: false\n/m);
    assert.match(steps, /^ {6}- uses: actions\/setup-node@v7\n/m);
    assert.match(steps, /^ {6}- name: Tell Kyle \(scripts\/gate-check\.mjs\)\n/m);
    assert.match(steps, /^ {10}sparse-checkout: \|\n {12}scripts\/gate-check\.mjs\n {10}sparse-checkout-cone-mode: false\n/m, 'only main\'s script is checked out');
  });

  it('is wired into gate-guard, and held by it', () => {
    const wf = readFileSync(new URL('../.github/workflows/gate-guard.yml', import.meta.url), 'utf8');
    const second = wf.split('- name: Second check')[1]?.split('- name:')[0] ?? '';
    assert.match(second, /if: steps\.label\.outputs\.ok == 'true'/);
    assert.match(wf, /^ {4}name: gate-guard\n(?: {4}#.*\n)* {4}if: github\.event\.pull_request\.base\.ref == 'main'\n/m, 'only a pull request into main');
    assert.match(second, /HEAD=\$\(git rev-parse refs\/remotes\/pr\/head\)/, 'the check judges the head the guard judges');
    assert.match(second, /if node scripts\/gate-check\.mjs verify --repo "\$REPO" --pr "\$PR" --base "\$BASE" --head "\$HEAD"; then\n\s+echo "ok=true" >> "\$GITHUB_OUTPUT"\n\s+else\n\s+echo "ok=false" >> "\$GITHUB_OUTPUT"\n\s+fi/);
    assert.match(wf, /GATE_CHANGE: \$\{\{ steps\.label\.outputs\.ok == 'true' && steps\.second\.outputs\.ok == 'true' \}\}/);
    assert.match(wf, /--head refs\/remotes\/pr\/head "\$\{flags\[@\]\}"/);
    for (const f of ['scripts/gate-check.mjs', 'scripts/gate-check.test.mjs']) assert.ok(PROTECTED.gates.includes(f), f);
    // Base code only: one checkout, of the base, and the head fetched as data; nothing else checks out or fetches.
    assert.equal((wf.match(/uses: actions\/checkout@/g) ?? []).length, 1);
    assert.match(wf, /- uses: actions\/checkout@v7\n {8}with:\n {10}ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n/);
    assert.equal((wf.match(/git (?:fetch|checkout|switch|restore|show|worktree)/g) ?? []).length, 1, 'one git fetch');
    assert.match(wf, /run: git fetch --no-tags origin "\+refs\/pull\/\$PR\/head:refs\/remotes\/pr\/head"\n/);
  });

  it('refuses strange arguments', () => {
    assert.deepEqual(parseArgs(['verify', '--repo', 'o/r', '--pr', '7', '--base', BASE, '--head', HEAD]), { mode: 'verify', repo: 'o/r', pr: '7', base: BASE, head: HEAD });
    assert.equal(parseArgs(['verify', '--repo', 'o/r', '--pr', '7', '--base', BASE, '--base', HEAD]), null);
    assert.equal(parseArgs(['notify', '--repo', 'o/r', '--pr', '7; rm', '--sha', HEAD]), null);
    assert.equal(parseArgs(['notify', '--repo', 'o/r', '--pr', '7', '--sha', 'HEAD']), null);
    assert.equal(parseArgs(['merge']), null);
  });
});
