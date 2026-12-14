#!/usr/bin/env node
// A failed run on main becomes one tracked issue (the trunk watch): opens a `trunk-watch` issue naming the workflow,
// the failing step and the lines of the run's log that say why, or comments on the open one that already tracks the
// same failure, so a red main never needs a person to notice it first. It runs in two steps, so the job that holds the
// secrets never holds a token that can write issues:
//
//   node scripts/trunk-watch-issue.mjs quote --step "<step name>" --log <file> [--redact-env NAME]...
//     in the failed job, on failure: prints one line of JSON, the step and its redacted lines, for a job output;
//   REPORT=<that JSON> node scripts/trunk-watch-issue.mjs file --workflow W --run <run url> --sha <commit>
//     in a job of its own with `issues: write` alone: opens or comments on the issue.
//
// The issue is public, and a log is not: GitHub masks a secret in the run's log but not in a file the step wrote. So
// the log is redacted before a line is picked (`redact`): control sequences go first, so none can split a value; then
// each --redact-env variable's value in any letter case (as written, URL-encoded, base64, or broken across lines),
// any base64 run that decodes to one of them or a workers.dev host, any workers.dev host however its dots are escaped,
// setup tokens, authorization values, token fields, and any long token-shaped string. `file` redacts again before
// anything leaves. Each step logs to its own file and `quote` reads the failed step's alone, so an earlier step's
// lines never stand in for the failure. The same failure is the same workflow, step and refusal code (`failureKey`),
// kept as a marker on the body's last line. Every gh call goes through `io.exec` with the body on stdin, so the tests
// (scripts/trunk-watch-issue.test.mjs) see everything that would leave.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LABEL = 'trunk-watch';
/** How many error lines an issue quotes, and how many of the log's last lines stand in when none matched. */
export const ERROR_LINES = 6;
const TAIL_LINES = 10;
/**
 * The most characters an issue quotes from one line. With ERROR_LINES lines and a step name capped alike, a body stays
 * under 8,000 characters, far below GitHub's 65,536, so one huge log line cannot stop the issue being filed.
 */
export const LINE_CHARS = 500;
const cap = (l) => (l.length > LINE_CHARS ? `${l.slice(0, LINE_CHARS)}… (${l.length - LINE_CHARS} more characters)` : l);

/**
 * Terminal control: ESC and C1 CSI sequences (colour, cursor), OSC strings, two-byte escapes such as ESC ( B, any
 * other C0 or C1 control character but tab and newline. A carriage return becomes a newline.
 */
const [ESC, CSI, BEL] = [0x1b, 0x9b, 0x07].map((c) => String.fromCharCode(c));
const CONTROL = new RegExp(
  `${ESC}\\[[0-9;?]*[ -/]*[@-~]|${CSI}[0-9;?]*[ -/]*[@-~]|${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)?|${ESC}[ -/]*[0-~]?|[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f-\\x9f]`,
  'g',
);
const plain = (text) => String(text).replace(/\r\n?/g, '\n').replace(CONTROL, '');
/** A dot however a log escapes it: `\.`, `%2e`, `%252e` (and deeper), full-width and ideographic dots. */
const DOTS = /\\\.|%(?:25)*2e|[\uff0e\u3002\uff61]/gi;
/** A GitHub Actions log prefix: `2026-12-10T04:55:38.6317427Z `. */
const STAMP = /^\d{4}-\d\d-\d\dT[\d:.]+Z\s/;
/** A line that says something failed: a refusal code or the words. */
const ERROR = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}:|\berror\b|\bERR!|\bfailed\b|\bnot ok\b/i;
/** A refusal code at the start of a message (`PREVIEW_RENDER_TOKEN: …`), the failure's stable name. */
const CODE = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}):/;
/** An email address (bounded, so a huge line is not scanned again from every character), the domain ending in letters so `wrangler@4.149.0` and `actions/checkout@v7` are not one. */
const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,24}\b/g;
/** A Cloudflare account id: 32 hex characters standing alone (a commit's 40 are not one). */
const ACCOUNT_ID = '[0-9a-f]{32}';
const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * `text` without colour codes, and with every secret value, workers.dev host, setup token, bearer or basic credential,
 * email address, account name and id, and long token-shaped string replaced. Account names are caught where wrangler
 * prints them: beside an account id in its table or its list of accounts, and after `account name` or `"account"`. A value of four characters or more is replaced wherever it appears, as
 * written, URL-encoded or base64; a shorter one (a short subdomain) only where it stands alone, so it does not blank
 * every word that contains it. A commit's 40 hex characters are kept: they are not secret.
 */
export function redact(text, values = []) {
  let out = plain(text).replace(DOTS, '.').replace(/%40/gi, '@');
  const secrets = values.filter((v) => typeof v === 'string' && v.length >= 2);
  const forms = secrets
    .filter((v) => v.length >= 4)
    .flatMap((v) => [v, encodeURIComponent(v), Buffer.from(v).toString('base64').replace(/=+$/, ''), Buffer.from(v).toString('base64url')])
    .sort((a, b) => b.length - a.length);
  // A long value may be broken across lines or by spaces; a short one only matches whole.
  const pattern = (f) => (f.length >= 8 ? [...f].map(escapeRe).join('\\s*') : escapeRe(f));
  for (const f of new Set(forms)) out = out.replace(new RegExp(pattern(f), 'gi'), '***');
  for (const v of secrets.filter((x) => x.length < 4)) out = out.replace(new RegExp(`(?<![A-Za-z0-9])${escapeRe(v)}(?![A-Za-z0-9])`, 'gi'), '***');
  const lower = secrets.map((v) => v.toLowerCase());
  return out
    .replace(EMAIL, '<email>')
    .replace(new RegExp(`([│|]\\s*)[^│|\\n]+?(\\s*[│|]\\s*${ACCOUNT_ID}\\s*[│|])`, 'gi'), '$1<account>$2')
    .replace(new RegExp(`\`[^\`\\n]+(\`\\s*:\\s*\`${ACCOUNT_ID}\`)`, 'gi'), '`<account>$1')
    .replace(/("account"\s*:\s*\{[^}]*?"name"\s*:\s*")[^"]*/gi, '$1<account>')
    .replace(/(account[ _-]?name["'`]?\s*[:=]\s*["'`]?)[^"'`\n,]+/gi, '$1<account>')
    .replace(new RegExp(`(?<![0-9a-f])${ACCOUNT_ID}(?![0-9a-f])`, 'gi'), '***')
    .replace(/[A-Za-z0-9+/_-]{12,}={0,2}/g, (run) => (decodesToSecret(run, lower) ? '***' : run))
    .replace(/(?<![a-z0-9_*.-])[a-z0-9_*-]+(?:\.[a-z0-9_*-]+)*\.workers\.dev\b/gi, '<workers.dev host>')
    .replace(/(setup(?:[ _-]?token)?["']?\s*(?:[:=]|%3d)\s*["']?)[^\s&"'`),]+/gi, '$1***')
    .replace(/(--setup[_-]?token(?:\s*=\s*|\s+))[^\s&"'`),]+/gi, '$1***')
    .replace(/(authorization["']?\s*[:=]\s*["']?[A-Za-z-]+\s+)[^\s"',]+/gi, '$1***')
    .replace(/\b((?:bearer|basic)\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***')
    .replace(/\b(token\s+)([A-Za-z0-9._~+/=-]{8,})/gi, (m, word, value) => (/\d/.test(value) ? `${word}***` : m))
    .replace(/("[A-Za-z_]*token"\s*:\s*")[^"]*/gi, '$1***')
    .replace(/(?<![A-Za-z_])([A-Za-z_]*token=)[^\s&"'`),]+/gi, '$1***')
    .replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{32,}/g, (run) => (/\d/.test(run) && /[g-zG-Z_-]/.test(run) ? '***' : run));
}

/** Whether a base64 run, read from any of its first four characters, decodes to text holding a secret or a workers.dev host. */
function decodesToSecret(run, lower) {
  const body = run.replace(/=+$/, '');
  for (let i = 0; i < 4; i++) {
    for (const enc of ['base64', 'base64url']) {
      const text = Buffer.from(body.slice(i), enc).toString('latin1').toLowerCase().replace(DOTS, '.');
      if (text.includes('workers.dev') || lower.some((v) => v.length >= 4 && text.includes(v))) return true;
    }
  }
  return false;
}

/**
 * The lines that say why the step failed (stamps and control stripped, each capped at LINE_CHARS), at most
 * ERROR_LINES, in log order: lines with a refusal code first, then the first other error lines; else the log's last
 * lines. (The runner's own `##[error]Process completed…` line is never in a step's tee'd file, so it is not ranked.)
 */
export function errorLines(log) {
  const lines = plain(log)
    .split('\n')
    .map((l) => cap(l.replace(STAMP, '').trimEnd()))
    .filter((l) => l.trim() && !/^##\[(?:group|endgroup)\]/.test(l));
  const rank = (l) => (CODE.test(l) ? 0 : 1);
  const hits = lines.map((l, i) => ({ l, i })).filter(({ l }) => ERROR.test(l));
  if (!hits.length) return lines.slice(-TAIL_LINES).slice(0, ERROR_LINES);
  return hits
    .sort((a, b) => rank(a.l) - rank(b.l) || a.i - b.i)
    .slice(0, ERROR_LINES)
    .sort((a, b) => a.i - b.i)
    .map(({ l }) => l);
}

/** A code fence longer than any run of backticks in `lines`, so no quoted line can close it. */
export function fenced(lines) {
  const longest = Math.max(2, ...lines.map((l) => Math.max(0, ...(l.match(/`+/g) ?? []).map((m) => m.length))));
  const fence = '`'.repeat(longest + 1);
  return `${fence}\n${lines.join('\n')}\n${fence}`;
}

/** What `quote` hands the job that files: the step and the redacted lines that say why it failed. */
export const quoteFailure = ({ step, log, secrets = [] }) => ({ step, lines: errorLines(redact(log, secrets)) });

/** The failure's identity: workflow, step and the first refusal code in its lines (or none). */
export function failureKey(workflow, step, lines) {
  const code = lines.map((l) => CODE.exec(l)?.[1]).find(Boolean) ?? null;
  return { code, marker: `<!-- trunk-watch: ${workflow} | ${step} | ${code ?? 'no code'} -->` };
}

/** The real io: gh with no shell, the body only ever on stdin. */
export const realIo = {
  exec: (file, args, { input } = {}) => {
    const r = spawnSync(file, args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return { status: r.error ? 127 : r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  },
};

function gh(io, args, input) {
  const r = io.exec('gh', args, input === undefined ? {} : { input });
  if (r.status !== 0) throw new Error(`trunk-watch: \`gh ${args.slice(0, 2).join(' ')}\` exited ${r.status}`);
  return r.stdout;
}

/** The marker of an episode: one outage of a standing cause (scripts/ops-verdict.mjs), so it is reported once. */
const episodeMarker = (episode) => `<!-- trunk-watch-episode: ${String(episode).replace(/[^\w:.+-]/g, '')} -->`;
const EPISODE_LINE = /^<!-- trunk-watch-episode: [\w:.+-]* -->$/;
/** A body's lines, CRLF or LF, with trailing space trimmed. */
const linesOf = (body) => (body ?? '').trimEnd().split(/\r?\n/);
/**
 * The episode a body records: the line this script writes two above the marker, never a line elsewhere, so a person's
 * words that happen to match one count for nothing. The body is the only place an episode counts as reported: only
 * the issue's author or a maintainer can edit it, never a commenter, and gh lists a body whole, where it lists an
 * issue's first 100 comments only.
 */
export function episodeIn(body) {
  const l = linesOf(body);
  const at = l.length - 3;
  return at >= 0 && MARKER.test(l.at(-1).trim()) && l[at + 1].trim() === '' && EPISODE_LINE.test(l[at].trim()) ? l[at].trim() : null;
}
/** The body with `episode` recorded in that one place, replacing the one recorded before, and the rest kept as it was. */
export function withEpisode(body, episode) {
  const l = linesOf(body);
  const marker = MARKER.test(l.at(-1)?.trim() ?? '') ? l.pop().trim() : null;
  if (episodeIn([...l, marker ?? ''].join('\n')) !== null && marker !== null) l.splice(-2, 2);
  while (l.length && l.at(-1).trim() === '') l.pop();
  return [...l, '', episodeMarker(episode), '', ...(marker === null ? [] : [marker])].join('\n').replace(/^\n/, '');
}
/** How many trunk-watch issues are read, open and closed alike, by both reportFailure and closeResolved. */
export const ISSUE_LIMIT = 1000;
/** The marker's parts: workflow, step and code, as failureKey writes them on the body's last line. */
const MARKER = /^<!-- trunk-watch: (.+?) \| (.+?) \| (.+?) -->$/;
const lastLine = (body) => linesOf(body).at(-1).trim();
/** gh says OPEN or CLOSED; a listing that names no state lists open issues. */
const isOpen = (i) => String(i.state ?? 'OPEN').toUpperCase() === 'OPEN';

/**
 * Opens or updates the issue for one failed run, from `quote`'s report (`step`, `lines`), redacted again here.
 * With `episode` (a standing cause's start, such as an alert's `since`), an issue that already reports that episode
 * is left alone, so a cause seen on every run is one comment per outage, not one per run. A cause whose issue was closed
 * reopens that issue rather than opening another.
 * Returns `{ action: 'created' | 'commented' | 'reopened' | 'unchanged', number? , key }`.
 */
export function reportFailure({ repo, workflow, step, lines = [], run, sha, episode = null, io = realIo }) {
  // Redacted again, capped, and with no HTML comment opener, so no quoted line can carry a marker of either kind.
  const clean = lines.slice(0, ERROR_LINES).map((l) => cap(redact(l)).replaceAll('<!--', '<!- -'));
  const named = cap(redact(step)).replace(/[`\n]/g, "'").replaceAll('<!--', '<!- -');
  const key = failureKey(workflow, named, clean);
  const quoted = clean.length ? fenced(clean) : `(no lines quoted: the job failed before it could quote the step's log, or GitHub withheld the quote; the run's log has it)`;
  const what = `**Failing step:** \`${named}\`\n**Run:** ${run}\n**Commit:** \`${sha}\`\n\n${quoted}`;
  const issues = JSON.parse(gh(io, ['issue', 'list', '--repo', repo, '--label', LABEL, '--state', 'all', '--limit', String(ISSUE_LIMIT), '--json', 'number,state,body']) || '[]');
  // The marker counts only as the body's last line, where this script writes it. One cause keeps one issue for its
  // whole life: the open one, or else the latest closed one, reopened.
  const mine = issues.filter((i) => lastLine(i.body) === key.marker).sort((a, b) => b.number - a.number);
  const tracked = mine.find(isOpen) ?? mine[0];
  if (tracked && isOpen(tracked) && episode !== null && episodeIn(tracked.body) === episodeMarker(episode)) return { action: 'unchanged', number: tracked.number, key };
  // What this call did so far, said when a later gh call fails, so a partial report is logged as what it is.
  const done = [];
  const call = (what, args, input) => {
    try {
      const out = gh(io, args, input);
      if (what) done.push(what);
      return out;
    } catch (e) {
      const why = e.message.replace(/^trunk-watch: /, '');
      throw new Error(done.length ? `${done.join(', ')}; then ${why}` : why);
    }
  };
  const n = tracked && String(tracked.number);
  // An outage is recorded in the body before it is reported, and reported only once recorded, so an edit that keeps
  // failing posts nothing at all (the run goes red, saying what it did): never a second report. The body is read again
  // just before the edit, so a person's edit in the meantime is kept.
  const record = () => {
    if (episode === null) return;
    const now = JSON.parse(call(null, ['issue', 'view', n, '--repo', repo, '--json', 'body']) || '{}').body ?? tracked.body;
    call(`recorded the outage in #${n}`, ['issue', 'edit', n, '--repo', repo, '--body-file', '-'], withEpisode(now, episode));
  };
  if (tracked && !isOpen(tracked)) {
    call(`reopened #${n}`, ['issue', 'reopen', n, '--repo', repo]);
    record();
    call(null, ['issue', 'comment', n, '--repo', repo, '--body-file', '-'], `Failed again, so reopened.\n\n${what}`);
    return { action: 'reopened', number: tracked.number, key };
  }
  if (tracked) {
    record();
    call(null, ['issue', 'comment', n, '--repo', repo, '--body-file', '-'], `Failed again.\n\n${what}`);
    return { action: 'commented', number: tracked.number, key };
  }
  const title = `${workflow} fails at "${named}"${key.code ? `: ${key.code}` : ''}`;
  const opened = `\`${workflow}\` failed on main.\n\n${what}\n\nOpened by the workflow's failure job (\`scripts/trunk-watch-issue.mjs\`). A later failure with the same step and code comments here, reopening this issue if it was closed, instead of opening another.\n\n${key.marker}`;
  const body = episode === null ? opened : withEpisode(opened, episode);
  gh(io, ['issue', 'create', '--repo', repo, '--label', LABEL, '--title', title, '--body-file', '-'], body);
  return { action: 'created', key };
}

/**
 * Closes each open issue of `workflow` whose cause has cleared: `failing(step, code)` says whether the cause its marker
 * names still fails. Each gets `note` (text, or a function of the step and code) as a comment first. Returns the
 * numbers closed. With `onError`, a gh call that fails for one issue is handed to it and the rest are still closed.
 */
export function closeResolved({ repo, workflow, failing, note, io = realIo, onError = null }) {
  const open = JSON.parse(gh(io, ['issue', 'list', '--repo', repo, '--label', LABEL, '--state', 'open', '--limit', String(ISSUE_LIMIT), '--json', 'number,body']) || '[]');
  const closed = [];
  for (const i of open) {
    const m = MARKER.exec(lastLine(i.body));
    if (!m || m[1] !== workflow || failing(m[2], m[3] === 'no code' ? null : m[3])) continue;
    try {
      gh(io, ['issue', 'comment', String(i.number), '--repo', repo, '--body-file', '-'], redact(typeof note === 'function' ? note(m[2], m[3]) : note));
      gh(io, ['issue', 'close', String(i.number), '--repo', repo]);
      closed.push(i.number);
    } catch (e) {
      if (!onError) throw e;
      onError(i.number, e);
    }
  }
  return closed;
}

const FLAGS = { quote: ['--step', '--log'], file: ['--workflow', '--run', '--sha'] };

/** `quote` or `file`, then its flags once each (--redact-env repeatable, `quote` only); null when any is missing or strange. */
export function parseArgs(argv) {
  const [mode, ...rest] = argv;
  const want = FLAGS[mode];
  if (!want) return null;
  const out = { mode, redactEnv: [] };
  for (let i = 0; i < rest.length; i += 2) {
    const [flag, value] = [rest[i], rest[i + 1]];
    if (value === undefined) return null;
    if (flag === '--redact-env' && mode === 'quote') out.redactEnv.push(value);
    else if (want.includes(flag) && !(flag.slice(2) in out)) out[flag.slice(2)] = value;
    else return null;
  }
  return want.every((f) => out[f.slice(2)]) ? out : null;
}

/**
 * `file`'s report: `quote`'s JSON from REPORT; or, when there is none (the failed job never reached `quote`, or GitHub
 * withheld an output it judged secret), the failed step the job named in its own output (STEP), with no lines.
 */
export function readReport(text, step) {
  try {
    const r = JSON.parse(text);
    if (typeof r?.step === 'string' && Array.isArray(r.lines)) return { step: r.step, lines: r.lines.map(String) };
  } catch {}
  return { step: step || 'Set up (checkout, pnpm, node or install)', lines: [] };
}

const USAGE = `usage: node scripts/trunk-watch-issue.mjs quote --step S --log FILE [--redact-env NAME]...
       GITHUB_REPOSITORY=owner/name REPORT=<quote's JSON> [STEP=<failed step>] node scripts/trunk-watch-issue.mjs file --workflow W --run URL --sha SHA`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args || (args.mode === 'file' && !process.env.GITHUB_REPOSITORY)) {
    console.error(USAGE);
    process.exit(2);
  }
  if (args.mode === 'quote') {
    let log = '';
    try {
      log = readFileSync(args.log, 'utf8');
    } catch {}
    console.log(JSON.stringify(quoteFailure({ step: args.step, log, secrets: args.redactEnv.map((n) => process.env[n]) })));
  } else {
    const r = reportFailure({ repo: process.env.GITHUB_REPOSITORY, workflow: args.workflow, run: args.run, sha: args.sha, ...readReport(process.env.REPORT ?? '', process.env.STEP) });
    console.log(`trunk-watch: ${r.action}${r.number ? ` #${r.number}` : ' an issue'} for ${r.key.marker}`);
  }
}
