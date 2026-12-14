import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GRACE_HOURS, MARKER, main, owed, RULE_SINCE } from './retro-owed.mjs';

// Retros owed against a fake gh that keeps issues and comments, so a sequence of runs shows what a reader sees.
const HOUR = 3600_000;
const T0 = Date.parse(RULE_SINCE);
const NOW = T0 + 100 * HOUR;
const at = (h) => new Date(T0 + h * HOUR).toISOString();
const pr = (number, mergedH, comments = []) => ({ number, title: `change ${number}`, mergedAt: at(mergedH), comments: comments.map((body) => ({ body })) });

function fakeGh(prs) {
  const s = { prs, issues: [], calls: [], fail: [] };
  s.io = {
    exec: (args, input) => {
      const what = args.slice(0, 2).join(' ');
      s.calls.push(what);
      if (s.fail.includes(what)) return { status: 1, stdout: '' };
      const n = args[2];
      const issue = s.issues.find((i) => String(i.number) === n);
      if (what === 'pr list') return { status: 0, stdout: JSON.stringify(s.prs) };
      if (what === 'issue list') return { status: 0, stdout: JSON.stringify(s.issues.filter((i) => i.state === 'OPEN').map(({ number, body }) => ({ number, body }))) };
      if (what === 'issue create') s.issues.push({ number: 400 + s.issues.length, state: 'OPEN', body: input, comments: [] });
      if (what === 'issue edit') issue.body = input;
      if (what === 'issue comment') issue.comments.push(input);
      if (what === 'issue close') issue.state = 'CLOSED';
      return { status: 0, stdout: '' };
    },
  };
  return s;
}
const run = (gh, now = NOW) => {
  const lines = [];
  const code = main([], { env: { GITHUB_REPOSITORY: 'o/r' }, io: gh.io, now, log: (l) => lines.push(l) });
  return { code, line: lines.at(-1) };
};

describe('retros owed: which merged PRs owe one', () => {
  it('owes a PR merged since the rule, past the grace, with no comment starting Retro:', () => {
    const prs = [
      pr(1, -1),
      pr(2, 1),
      pr(3, 2, ['**Retro:**\n- Shipped: x']),
      pr(4, 3, ['looks good', 'not a Retro: line at the start']),
      pr(5, 100 - GRACE_HOURS + 1),
      pr(6, 4, ['  Retro: shipped']),
    ];
    assert.deepEqual(owed(prs, NOW).map((p) => p.number), [2, 4], 'before the rule, with a retro, or inside the grace: not owed');
    assert.deepEqual(owed([pr(7, 100 - GRACE_HOURS)], NOW).map((p) => p.number), [7], 'exactly at the grace it is owed');
  });
});

describe('retros owed: one issue keeps them visible', () => {
  it('opens one issue, names each PR that joins, drops one whose retro is posted, and closes when none is owed', () => {
    const gh = fakeGh([pr(10, 1)]);
    assert.deepEqual(run(gh), { code: 0, line: 'retro-owed: 1 owed (#10); issue created' });
    const [issue] = gh.issues;
    assert.match(issue.body, /^- #10 change 10 \(merged /m);
    assert.equal(issue.body.trimEnd().split('\n').at(-1), MARKER);
    assert.deepEqual(run(gh), { code: 0, line: 'retro-owed: 1 owed (#10); issue unchanged #400' });
    gh.prs.push(pr(11, 2));
    assert.equal(run(gh).line, 'retro-owed: 2 owed (#10 #11); issue updated #400');
    assert.deepEqual(issue.comments, ['Now owed: #11.'], 'a PR that joins is named where a comment notifies');
    gh.prs[0].comments.push({ body: 'Retro: shipped' });
    assert.equal(run(gh).line, 'retro-owed: 1 owed (#11); issue updated #400');
    assert.equal(issue.comments.length, 1, 'a PR leaving the list is no news');
    gh.prs[1].comments.push({ body: 'Retro: shipped' });
    assert.equal(run(gh).line, 'retro-owed: 0 owed (none); issue closed #400');
    assert.equal(issue.state, 'CLOSED');
    assert.deepEqual(run(gh), { code: 0, line: 'retro-owed: 0 owed (none); issue unchanged' });
    assert.equal(gh.issues.length, 1);
  });

  it("leaves another trunk-watch issue alone, even one that quotes the marker before its last line", () => {
    const gh = fakeGh([pr(12, 1)]);
    gh.issues.push({ number: 9, state: 'OPEN', body: `quoting ${MARKER}\n\n<!-- trunk-watch: deploy-staging | Deploy | X -->`, comments: [] });
    run(gh);
    assert.equal(gh.issues.length, 2);
    assert.equal(gh.issues[0].comments.length, 0);
  });

  it('a failed gh call exits 1 and says so; a dry run reads only; a bad argument exits 2', () => {
    const gh = fakeGh([pr(13, 1)]);
    gh.fail.push('issue create');
    assert.deepEqual(run(gh), { code: 1, line: 'retro-owed: failed (`gh issue create` exited 1)' });
    const dry = fakeGh([pr(13, 1)]);
    const lines = [];
    assert.equal(main(['--dry-run'], { env: { GITHUB_REPOSITORY: 'o/r' }, io: dry.io, now: NOW, log: (l) => lines.push(l) }), 0);
    assert.deepEqual(dry.calls, ['pr list']);
    assert.equal(lines[0], 'retro-owed: 1 owed (#13); issue dry run');
    assert.equal(main(['--repo'], { env: { GITHUB_REPOSITORY: 'o/r' }, io: dry.io, log: () => {} }), 2);
    assert.equal(main([], { env: {}, io: dry.io, log: () => {} }), 2);
  });
});
