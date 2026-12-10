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
// the log is redacted before a line is picked (`redact`): colour codes go first, so none can split a value; then each
// --redact-env variable's value (as written, URL-encoded and base64), any workers.dev host, setup and bearer tokens,
// and any long token-shaped string. `file` redacts again before anything leaves. The same failure is the same
// workflow, step and refusal code (`failureKey`), kept as a marker in the issue's body. Every gh call goes through
// `io.exec` with the body on stdin, so the tests (scripts/trunk-watch-issue.test.mjs) see everything that would leave.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LABEL = 'trunk-watch';
/** How many error lines an issue quotes, and how many of the log's last lines stand in when none matched. */
export const ERROR_LINES = 6;
const TAIL_LINES = 10;

/** A terminal control sequence (colour and the like). */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[ -/]*[@-~]`, 'g');
/** A GitHub Actions log prefix: `2026-12-10T04:55:38.6317427Z `. */
const STAMP = /^\d{4}-\d\d-\d\dT[\d:.]+Z\s/;
/** A line that says something failed: a refusal code, an error annotation, or the words. */
const ERROR = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}:|##\[error\]|\berror\b|\bERR!|\bfailed\b|\bnot ok\b/i;
/** A refusal code at the start of a message (`PREVIEW_RENDER_TOKEN: …`), the failure's stable name. */
const CODE = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}):/;
const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * `text` without colour codes, and with every secret value, workers.dev host, setup token, bearer or basic credential
 * and long token-shaped string replaced. A value of four characters or more is replaced wherever it appears, as
 * written, URL-encoded or base64; a shorter one (a short subdomain) only where it stands alone, so it does not blank
 * every word that contains it. A commit's 40 hex characters are kept: they are not secret.
 */
export function redact(text, values = []) {
  let out = String(text).replace(ANSI, '');
  const secrets = values.filter((v) => typeof v === 'string' && v.length >= 2);
  const forms = secrets
    .filter((v) => v.length >= 4)
    .flatMap((v) => [v, encodeURIComponent(v), Buffer.from(v).toString('base64').replace(/=+$/, ''), Buffer.from(v).toString('base64url')])
    .sort((a, b) => b.length - a.length);
  for (const f of new Set(forms)) out = out.split(f).join('***');
  for (const v of secrets.filter((x) => x.length < 4)) out = out.replace(new RegExp(`(?<![A-Za-z0-9])${escapeRe(v)}(?![A-Za-z0-9])`, 'g'), '***');
  return out
    .replace(/[a-z0-9_*-]+(?:(?:\.|%2e)[a-z0-9_*-]+)*(?:\.|%2e)workers(?:\.|%2e)dev\b/gi, '<workers.dev host>')
    .replace(/(setup(?:[_-]?token)?["']?\s*(?:[:=]|%3d)\s*["']?)[^\s&"'`)]+/gi, '$1***')
    .replace(/\b((?:bearer|basic)\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***')
    .replace(/(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[g-zG-Z_-])[A-Za-z0-9_-]{32,}(?![A-Za-z0-9_-])/g, '***');
}

/**
 * The lines that say why the run failed (stamps and colour stripped), at most ERROR_LINES, in log order: a line with a
 * refusal code first, then GitHub's error annotations, then the first other error lines; else the log's last lines.
 */
export function errorLines(log) {
  const lines = String(log)
    .replace(ANSI, '')
    .split('\n')
    .map((l) => l.replace(STAMP, '').trimEnd())
    .filter((l) => l.trim() && !/^##\[(?:group|endgroup)\]/.test(l));
  const rank = (l) => (CODE.test(l) ? 0 : l.includes('##[error]') ? 1 : 2);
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

/**
 * Opens or updates the issue for one failed run, from `quote`'s report (`step`, `lines`), redacted again here.
 * Returns `{ action: 'created' | 'commented', number? , key }`.
 */
export function reportFailure({ repo, workflow, step, lines = [], run, sha, io = realIo }) {
  const clean = lines.map((l) => redact(l));
  const named = redact(step).replace(/[`\n]/g, "'");
  const key = failureKey(workflow, named, clean);
  const quoted = clean.length ? fenced(clean) : '(the step wrote no output)';
  const what = `**Failing step:** \`${named}\`\n**Run:** ${run}\n**Commit:** \`${sha}\`\n\n${quoted}`;
  const open = JSON.parse(gh(io, ['issue', 'list', '--repo', repo, '--label', LABEL, '--state', 'open', '--limit', '100', '--json', 'number,body']) || '[]');
  const tracked = open.find((i) => (i.body ?? '').includes(key.marker));
  if (tracked) {
    gh(io, ['issue', 'comment', String(tracked.number), '--repo', repo, '--body-file', '-'], `Failed again.\n\n${what}`);
    return { action: 'commented', number: tracked.number, key };
  }
  const title = `${workflow} fails at "${named}"${key.code ? `: ${key.code}` : ''}`;
  const body = `\`${workflow}\` failed on main.\n\n${what}\n\nOpened by the workflow's failure job (\`scripts/trunk-watch-issue.mjs\`). A later failure with the same step and code comments here instead of opening another issue.\n\n${key.marker}`;
  gh(io, ['issue', 'create', '--repo', repo, '--label', LABEL, '--title', title, '--body-file', '-'], body);
  return { action: 'created', key };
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
 * `file`'s report: `quote`'s JSON from REPORT, or, when the failed job never reached `quote` (checkout or setup
 * failed, or GitHub dropped an output it judged secret), that step with no lines.
 */
export function readReport(text) {
  try {
    const r = JSON.parse(text);
    if (typeof r?.step === 'string' && Array.isArray(r.lines)) return { step: r.step, lines: r.lines.map(String) };
  } catch {}
  return { step: 'Set up (checkout, pnpm, node or install), or a report GitHub withheld', lines: [] };
}

const USAGE = `usage: node scripts/trunk-watch-issue.mjs quote --step S --log FILE [--redact-env NAME]...
       GITHUB_REPOSITORY=owner/name REPORT=<quote's JSON> node scripts/trunk-watch-issue.mjs file --workflow W --run URL --sha SHA`;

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
    const r = reportFailure({ repo: process.env.GITHUB_REPOSITORY, workflow: args.workflow, run: args.run, sha: args.sha, ...readReport(process.env.REPORT ?? '') });
    console.log(`trunk-watch: ${r.action}${r.number ? ` #${r.number}` : ' an issue'} for ${r.key.marker}`);
  }
}
