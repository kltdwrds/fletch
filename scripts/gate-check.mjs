#!/usr/bin/env node
// The second check on a gated pull request (D-0045): a pull request that gate-guard holds merges once a thread other
// than the ones that wrote it has checked it and passed it, and Kyle is told afterwards what to look at. Kyle does not
// hold the merge. The check is one comment on the pull request, by the repository's owner, in this shape:
//
//   Gate check: pass                      (or: fail)
//   Head: <the 40-character commit it checked>
//   Checker: https://ampcode.com/threads/T-…   (the checking thread: an Amp thread, or a Duet thread's root
//                                             `cmsg_…` id, D-0052)
//   For Kyle: <a live preview link, or the run that proves it when the change serves no page>
//   <the exact steps to run or check, one or more lines>
//
//   node scripts/gate-check.mjs verify --repo R --pr N --base SHA --head SHA
//     in gate-guard, once the label is trusted: exit 0 when the newest check of this head passed, every commit names
//     its thread on a trailer line (`Thread:`, `Amp-Thread-ID:` or `Amp-Thread:`, anywhere in its message), and the
//     checker is none of them; else exit 1 naming why.
//   node scripts/gate-check.mjs notify --repo R --pr N --sha MERGE_SHA
//     after a gated merge into main: one comment on the open "Gated changes for Kyle" issue that the Actions bot
//     opened (opened when missing), carrying the check's link and steps, so Kyle reads them when he likes. It says
//     checked only on secondCheck's verdict for the PR's head, over the threads the PR's own commits name, as verify
//     judges. The PR's title is quoted in a code span and the steps fenced, so nothing in them renders, links or
//     mentions anyone; the link is the one live link (linkOf), and every notice fits in one comment.
//
// The limit, plainly: every agent posts as the owner's login, so the checker is told apart only by the thread id its
// comment names, set against the ids the commits' trailers name. Both are written by agents. It catches a self-check
// or a stale one made by mistake; it does not stop a thread that lies about which thread it is (D-0045).
// Every gh and git call goes through `io`, so the tests (scripts/gate-check.test.mjs) see all of it.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// A thread that writes or checks: an Amp thread (`T-` then a UUID), or, since fletch left Amp (D-0052), a Duet thread
// by its root message id (`cmsg_` then letters and digits). Only those two: a Claude thread also has a session id
// (`cse_`, `session_`) that nothing here can tie to its `cmsg_` id, so allowing both would let one thread sign as two.
// A `cmsg_` id must end at a space, the end of the line or closing punctuation, so an id cut short (`cmsg_01YF…`,
// `cmsg_01YF...`) or broken by a stray character is no id at all, never a different thread.
const THREAD = /\bT-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\bcmsg_[A-Za-z0-9]{16,64}(?![^\s,;)>\]"'`])/gi;
const AMP = /^T-/i;
/**
 * A thread id as it is shown: an Amp id as in its URL (`T-` then lower-case hex), so its link opens; a Duet id with its
 * prefix in lower case and the rest as written, since that is the real id.
 */
const threadId = (m) => (AMP.test(m) ? `T-${m.slice(2).toLowerCase()}` : `cmsg_${m.slice(5)}`);
/** Every thread id in a line of text. */
const threadsIn = (text) => [...String(text).matchAll(THREAD)].map((m) => threadId(m[0]));
/**
 * Whether two ids may be one thread: equal in any letter case, or one the start of the other, as when one was copied
 * cut short. Each only ever turns a pass into a fail.
 */
const sameThread = (x, y) => {
  const [a, b] = [x.toLowerCase(), y.toLowerCase()];
  return a === b || a.startsWith(b) || b.startsWith(a);
};
/** How Kyle is shown the checker: an Amp thread as its live link, any other thread by its id in a code span. */
export const checkerLabel = (id) => (AMP.test(id) ? `<https://ampcode.com/threads/${id}>` : `\`${id}\``);
const SHA = /^[0-9a-f]{40}$/;
/**
 * Kyle's link: https, then a host of dotted names with nothing before it (no `user@`), an optional port, and a path,
 * query or fragment of URL characters only, none of `<>()[]"'` or a backtick. So the host a reader sees is the host
 * it opens, and as an autolink it can neither close early nor carry markup.
 */
const LINK = /^https:\/\/[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?::\d{1,5})?(?:[/?#][A-Za-z0-9\-._~:/?#@!$&*+,;=%]*)?$/;
/**
 * The longest link and steps a notice carries: longer steps are cut, and a longer link is no link. With the title cut
 * at 200, every notice stays under the 65,536 characters GitHub takes in an issue or comment, so Kyle is always told.
 */
export const MAX_LINK = 2_000;
export const MAX_STEPS = 15_000;
/** The marker on the last line of the issue that collects gated merges for Kyle. */
export const KYLE_MARKER = '<!-- gate-check: merged for Kyle -->';
export const KYLE_TITLE = 'Gated changes for Kyle to look at';
/**
 * The logins gh (`app/github-actions`) and the REST API (`github-actions[bot]`) give the Actions bot, the only author of
 * Kyle's issue. No person can hold either: one has a slash, the other brackets.
 */
const BOTS = new Set(['app/github-actions', 'github-actions[bot]']);

/** Kyle's link, or null: at most MAX_LINK characters, in LINK's shape. */
export function linkOf(v) {
  return typeof v === 'string' && v.length <= MAX_LINK && LINK.test(v) ? v : null;
}

/** A comment read as a gate check, or null when it is not one. Fields are trimmed; a missing one is null. */
export function parseCheck(body) {
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
  const first = /^gate check:\s*(pass|fail)\s*$/i.exec(lines[0]?.trim() ?? '');
  if (!first) return null;
  const field = (name) => {
    const i = lines.findIndex((l) => l.trim().toLowerCase().startsWith(`${name}:`));
    return i < 0 ? { i, v: null } : { i, v: lines[i].trim().slice(name.length + 1).trim() || null };
  };
  const head = field('head').v?.toLowerCase() ?? null;
  const kyle = field('for kyle');
  return {
    pass: first[1].toLowerCase() === 'pass',
    head: head && SHA.test(head) ? head : null,
    checker: threadsIn(field('checker').v ?? '')[0] ?? null,
    link: linkOf(kyle.v),
    steps: kyle.i < 0 ? '' : lines.slice(kyle.i + 1).join('\n').trim(),
  };
}

/** The threads that wrote the commits: every thread id on a `Thread:` or `Amp-Thread-ID:` trailer line. */
export function authorThreads(log) {
  const ids = new Set();
  for (const line of String(log).split('\n')) {
    if (!/^\s*(?:thread|amp-thread-id|amp-thread)\s*:/i.test(line)) continue;
    for (const id of threadsIn(line)) ids.add(id);
  }
  return ids;
}

/**
 * Each commit of `git log --format=%H%x00%B%x1e` and its threads: `{ authors, unmarked }`, `unmarked` the commits
 * that name no thread. A commit with no trailer has an author nobody can name, so no checker can be told apart from it.
 */
export function commitThreads(log) {
  const authors = new Set();
  const unmarked = [];
  for (const record of String(log).split('\x1e')) {
    const [sha, body = ''] = record.replace(/^\s+/, '').split('\0');
    if (!sha) continue;
    const mine = authorThreads(body);
    if (mine.size === 0) unmarked.push(sha.slice(0, 12));
    for (const t of mine) authors.add(t);
  }
  return { authors, unmarked };
}

/**
 * Whether the pull request has its second check: `{ ok, code, why, check }`. Only the owner's comments count, and only
 * the newest one that names this head, so a push needs a new check and a later fail undoes a pass. A pull request
 * with a commit that names no thread, or no commit at all, has no author to tell the checker from, and fails.
 */
export function secondCheck({ comments, owner, head, authors, unmarked = [] }) {
  const mine = comments.filter((c) => c.login === owner).map((c) => ({ ...c, check: parseCheck(c.body) }));
  const check = mine.filter((c) => c.check?.head === head.toLowerCase()).at(-1)?.check ?? null;
  const no = (code, why) => ({ ok: false, code, why, check });
  if (!check) return no('GATE_CHECK_MISSING', `no "Gate check:" comment names head ${head.slice(0, 12)}`);
  if (!check.pass) return no('GATE_CHECK_FAILED', 'the newest check of this head says fail');
  if (!check.checker) return no('GATE_CHECK_NO_CHECKER', 'the check names no checking thread on its Checker line');
  if (unmarked.length > 0 || authors.size === 0) {
    return no('GATE_CHECK_AUTHOR_UNKNOWN', unmarked.length ? `commit ${unmarked.join(', ')} names no thread on a Thread: or Amp-Thread-ID: trailer` : 'no commit names its thread');
  }
  if ([...authors].some((a) => sameThread(a, check.checker))) return no('GATE_CHECK_SELF', `the checker ${check.checker} wrote commits on this pull request`);
  if (!check.link) return no('GATE_CHECK_NO_LINK', 'the check gives Kyle no https link on its For Kyle line');
  if (!check.steps) return no('GATE_CHECK_NO_STEPS', 'the check gives Kyle no steps under its For Kyle line');
  return { ok: true, code: null, why: `checked by ${check.checker}`, check };
}

function sh(file, args, input) {
  const r = spawnSync(file, args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${file} ${args.slice(0, 2).join(' ')} exited ${r.status}: ${(r.stderr ?? '').trim().slice(0, 300)}`);
  return r.stdout;
}
const realIo = { gh: (args, input) => sh('gh', args, input), git: (args) => sh('git', args) };

/** Every comment on the pull request, as `{ login, body }`, in order. */
function comments(io, repo, pr) {
  const out = [];
  for (let page = 1; ; page++) {
    const batch = JSON.parse(io.gh(['api', `repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`]));
    out.push(...batch.map((c) => ({ login: c.user?.login ?? '', body: c.body ?? '', at: c.created_at ?? '' })));
    if (batch.length < 100) return out;
  }
}

export function verify({ repo, pr, base, head, io = realIo }) {
  const owner = repo.split('/')[0];
  const { authors, unmarked } = commitThreads(io.git(['log', '--format=%H%x00%B%x1e', `${base}..${head}`]));
  return secondCheck({ comments: comments(io, repo, pr), owner, head, authors, unmarked });
}

/**
 * Text as a fenced block that nothing in it can close: the fence is longer than any run of backticks in the text, and
 * a tilde fence cannot close a backtick one. Nothing inside renders, links or mentions anyone.
 */
export function fenced(text) {
  const run = Math.max(0, ...[...String(text).matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(Math.max(3, run + 1));
  return `${fence}text\n${text}\n${fence}`;
}

/** The pull request's own commits, in `git log --format=%H%x00%B%x1e` shape for commitThreads, read from GitHub. */
function prCommits(io, repo, pr) {
  const out = [];
  for (let page = 1; ; page++) {
    const batch = JSON.parse(io.gh(['api', `repos/${repo}/pulls/${pr}/commits?per_page=100&page=${page}`]));
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}
/** GitHub lists at most this many commits of a pull request; with that many, some may be unread. */
const PR_COMMITS_LISTED = 250;

/** Posts the merged pull request's check to Kyle's issue. Returns the issue number it commented on. */
export function notify({ repo, pr, sha, io = realIo }) {
  const owner = repo.split('/')[0];
  const view = JSON.parse(io.gh(['pr', 'view', String(pr), '--repo', repo, '--json', 'title,headRefOid,mergedAt']));
  // Only comments posted by the merge count: a pass posted after an unchecked merge is not a check of it. A comment or
  // merge with no time counts as after.
  const merged = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(view.mergedAt ?? '') ? view.mergedAt : null;
  const before = comments(io, repo, pr).filter((c) => merged && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(c.at) && c.at <= merged);
  // The verdict gate-guard's verify gives, authors included: the threads the pull request's own commits name, so a
  // check by one of them, or a commit that names none, is never told to Kyle as checked.
  const listed = prCommits(io, repo, pr);
  const { authors, unmarked } = commitThreads(listed.map((c) => `${c.sha}\0${c.commit?.message ?? ''}\x1e`).join(''));
  if (listed.length >= PR_COMMITS_LISTED) unmarked.push(`(more than ${PR_COMMITS_LISTED - 1} commits; GitHub lists no more)`);
  const found = secondCheck({ comments: before, owner, head: view.headRefOid, authors, unmarked });
  // A code span shows its text as it is: no mention, link or HTML in a title reaches Kyle live.
  const title = String(view.title).replace(/[\r\n`]/g, ' ').slice(0, 200);
  // At most 200 title characters, MAX_LINK of link and MAX_STEPS of steps, fenced once: under GitHub's 65,536.
  const lines = [`#${pr} merged as ${sha}: \`${title}\``, ''];
  if (found.ok) {
    const steps = found.check.steps.length > MAX_STEPS ? `${found.check.steps.slice(0, MAX_STEPS)}\n[cut at ${MAX_STEPS} characters: read the rest on the pull request]` : found.check.steps;
    lines.push(`Checked by the thread its check names, ${checkerLabel(found.check.checker)}. Every agent posts as your login, so that name is the thread's own word. Look at: <${found.check.link}>`, '', 'Steps, as the check gave them:', '', fenced(steps));
  } else lines.push(`It merged without a passing second check on its last head (${found.code}). Look at it first.`);
  // Only the issue this workflow's bot opened: an issue anyone else wrote, marker and title included, is not Kyle's.
  const open = JSON.parse(io.gh(['issue', 'list', '--repo', repo, '--state', 'open', '--limit', '500', '--json', 'number,title,body,author']));
  // The oldest such issue, so that if two merges at once each opened one, every later notice goes to the same one.
  // (No concurrency group: GitHub keeps one waiting run per group, so a third merge's notice could be dropped, and a
  // second issue is seen where a dropped notice is not.)
  const issue = open
    .filter((i) => BOTS.has(i.author?.login) && i.title === KYLE_TITLE && String(i.body ?? '').trimEnd().endsWith(KYLE_MARKER))
    .map((i) => i.number)
    .sort((a, b) => a - b)[0];
  if (issue) {
    io.gh(['issue', 'comment', String(issue), '--repo', repo, '--body-file', '-'], lines.join('\n'));
    return issue;
  }
  const intro = `Each gated pull request that merged after its second check is listed here with what to look at. Nothing waits on you; read them when you like (D-0045).\n\n${lines.join('\n')}\n\n${KYLE_MARKER}`;
  const url = io.gh(['issue', 'create', '--repo', repo, '--title', KYLE_TITLE, '--body-file', '-'], intro);
  return Number(/\/issues\/(\d+)/.exec(url)?.[1] ?? 0);
}

/** `verify` or `notify`, then its flags once each; null when any is missing, repeated or strange. */
export function parseArgs(argv) {
  const [mode, ...rest] = argv;
  const want = { verify: ['repo', 'pr', 'base', 'head'], notify: ['repo', 'pr', 'sha'] }[mode];
  if (!want || rest.length !== want.length * 2) return null;
  const out = { mode };
  for (let i = 0; i < rest.length; i += 2) {
    const key = /^--([a-z]+)$/.exec(rest[i])?.[1];
    if (!key || !want.includes(key) || key in out || !rest[i + 1]) return null;
    out[key] = rest[i + 1];
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(out.repo) || !/^\d+$/.test(out.pr)) return null;
  for (const k of ['base', 'head', 'sha']) if (k in out && !SHA.test(out[k])) return null;
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    console.error('usage: gate-check.mjs verify --repo R --pr N --base SHA --head SHA | notify --repo R --pr N --sha SHA');
    process.exit(2);
  }
  try {
    if (args.mode === 'verify') {
      const r = verify(args);
      console.log(`gate-check: ${r.ok ? 'PASS' : `FAIL ${r.code}`}: ${r.why}`);
      process.exit(r.ok ? 0 : 1);
    }
    console.log(`gate-check: told Kyle on issue #${notify(args)}`);
  } catch (e) {
    console.error(`gate-check: ${e instanceof Error ? e.message : e}`);
    process.exit(2);
  }
}
