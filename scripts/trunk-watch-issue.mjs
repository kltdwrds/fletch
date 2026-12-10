#!/usr/bin/env node
// A failed run on main becomes one tracked issue (the trunk watch): opens a `trunk-watch` issue naming the workflow,
// the failing step and the run's first error lines, or comments on the open one that already tracks the same failure,
// so a red main never needs a person to notice it first. A workflow calls it in a step that runs on failure:
//
//   node scripts/trunk-watch-issue.mjs --workflow deploy-staging --step "<step name>" --log <file> \
//     --run <run url> --sha <commit> [--redact-env NAME]...
//
// The issue is public, and a log is not: GitHub masks a secret in the run's log but not in a file the step wrote. So
// every line quoted is redacted first: the value of each --redact-env variable, any workers.dev host, a setup link's
// token, and anything that looks like a bearer token (`redact`). The same failure is the same workflow, step and
// refusal code (`failureKey`), kept as a marker in the issue's body. Every gh call goes through `io.exec` with the body
// on stdin, so the tests (scripts/trunk-watch-issue.test.mjs) see everything that would leave.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LABEL = 'trunk-watch';
/** How many error lines an issue quotes, and how many of the log's last lines stand in when none matched. */
export const ERROR_LINES = 6;
const TAIL_LINES = 10;

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
/** A GitHub Actions log prefix: `2026-12-10T04:55:38.6317427Z `. */
const STAMP = /^\d{4}-\d\d-\d\dT[\d:.]+Z\s/;
/** A line that says something failed: a refusal code, an error annotation, or the words. */
const ERROR = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}:|##\[error\]|\berror\b|\bERR!|\bfailed\b|\bnot ok\b/i;
/** A refusal code at the start of a message (`PREVIEW_RENDER_TOKEN: …`), the failure's stable name. */
const CODE = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}):/;

/** `text` with every secret value, workers.dev host, setup token and bearer token replaced. */
export function redact(text, values = []) {
  let out = String(text);
  for (const v of values.filter((x) => typeof x === 'string' && x.length >= 4).sort((a, b) => b.length - a.length)) out = out.split(v).join('***');
  return out
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9*-]+)*\.workers\.dev\b/gi, '<workers.dev host>')
    .replace(/([?&]setup=)[^\s&"')]+/g, '$1***')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/g, '$1***');
}

/** The log's first error lines (stamps and colour stripped), else its last lines; never more than ERROR_LINES. */
export function errorLines(log) {
  const lines = String(log)
    .replace(ANSI, '')
    .split('\n')
    .map((l) => l.replace(STAMP, '').trimEnd())
    .filter((l) => l.trim() && !/^##\[(?:group|endgroup)\]/.test(l));
  const hits = lines.filter((l) => ERROR.test(l));
  return (hits.length ? hits : lines.slice(-TAIL_LINES)).slice(0, ERROR_LINES);
}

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
 * Opens or updates the issue for one failed run. `log` is the run's captured output; `secrets` the values to redact.
 * Returns `{ action: 'created' | 'commented', number? , key }`.
 */
export function reportFailure({ repo, workflow, step, log, run, sha, secrets = [], io = realIo }) {
  const lines = errorLines(redact(log, secrets));
  const key = failureKey(workflow, step, lines);
  const quoted = lines.length ? `\`\`\`\n${lines.join('\n')}\n\`\`\`` : '(the step wrote no output)';
  const what = `**Failing step:** \`${step}\`\n**Run:** ${run}\n**Commit:** \`${sha}\`\n\n${quoted}`;
  const open = JSON.parse(gh(io, ['issue', 'list', '--repo', repo, '--label', LABEL, '--state', 'open', '--limit', '100', '--json', 'number,body']) || '[]');
  const tracked = open.find((i) => (i.body ?? '').includes(key.marker));
  if (tracked) {
    gh(io, ['issue', 'comment', String(tracked.number), '--repo', repo, '--body-file', '-'], `Failed again.\n\n${what}`);
    return { action: 'commented', number: tracked.number, key };
  }
  const title = `${workflow} fails at "${step}"${key.code ? `: ${key.code}` : ''}`;
  const body = `\`${workflow}\` failed on main.\n\n${what}\n\nOpened by the workflow's failure step (\`scripts/trunk-watch-issue.mjs\`). A later failure with the same step and code comments here instead of opening another issue.\n\n${key.marker}`;
  gh(io, ['issue', 'create', '--repo', repo, '--label', LABEL, '--title', title, '--body-file', '-'], body);
  return { action: 'created', key };
}

/** The flags: --workflow, --step, --log, --run, --sha once each, --redact-env repeatable. */
export function parseArgs(argv) {
  const out = { redactEnv: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) return null;
    if (flag === '--redact-env') out.redactEnv.push(value);
    else if (['--workflow', '--step', '--log', '--run', '--sha'].includes(flag)) out[flag.slice(2)] = value;
    else return null;
  }
  return out.workflow && out.step && out.log && out.run && out.sha ? out : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args || !process.env.GITHUB_REPOSITORY) {
    console.error('usage: GITHUB_REPOSITORY=owner/name node scripts/trunk-watch-issue.mjs --workflow W --step S --log FILE --run URL --sha SHA [--redact-env NAME]...');
    process.exit(2);
  }
  let log = '';
  try {
    log = readFileSync(args.log, 'utf8');
  } catch {
    log = '';
  }
  const r = reportFailure({ repo: process.env.GITHUB_REPOSITORY, ...args, log, secrets: args.redactEnv.map((n) => process.env[n]) });
  console.log(`trunk-watch: ${r.action}${r.number ? ` #${r.number}` : ' an issue'} for ${r.key.marker}`);
}
