#!/usr/bin/env node
// Retros owed: every PR merged since the retro rule (docs/loop/RETRO.md) ends with a comment starting `Retro:`. A PR
// merged more than GRACE_HOURS ago without one is owed, and owed PRs are kept visible as one trunk-watch issue: its
// body lists them, a comment names each PR that joins the list, and it closes when none is owed. The hourly ops check
// runs it (docs/runbooks/ops-watcher.md); it can also run by hand:
//
//   GITHUB_REPOSITORY=owner/name node scripts/retro-owed.mjs [--dry-run]
//
// Exits 0 when every gh call worked (owed or not), 1 when one failed, 2 on a usage error. Prints one line.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** When the rule took effect: the merge of the PR that wrote it (#296). */
export const RULE_SINCE = '2026-12-14T04:42:00Z';
/** How long after its merge a PR has to post its retro: time to check staging and write five lines. */
export const GRACE_HOURS = 24;
export const LABEL = 'trunk-watch';
export const MARKER = '<!-- trunk-watch: retros | owed | RETRO_OWED -->';
/** A retro comment starts `Retro:`, bold or not. */
const RETRO = /^\s*(?:\*\*)?Retro:/i;

/** The real io: gh with no shell, a body only ever on stdin. */
export const realIo = {
  exec: (args, input) => {
    const r = spawnSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return { status: r.error ? 127 : r.status, stdout: r.stdout ?? '' };
  },
};

function gh(io, args, input) {
  const r = io.exec(args, input);
  if (r.status !== 0) throw new Error(`\`gh ${args.slice(0, 2).join(' ')}\` exited ${r.status}`);
  return r.stdout;
}

/** The merged PRs that owe a retro at `now`, oldest first: merged since the rule, past the grace, with no retro comment. */
export function owed(prs, now) {
  const due = now - GRACE_HOURS * 3600_000;
  return prs
    .filter((p) => p.mergedAt && Date.parse(p.mergedAt) >= Date.parse(RULE_SINCE) && Date.parse(p.mergedAt) <= due)
    .filter((p) => !(p.comments ?? []).some((c) => RETRO.test(c.body ?? '')))
    .map((p) => ({ number: p.number, title: String(p.title ?? '').replace(/[\r\n`]/g, ' ').slice(0, 120), mergedAt: p.mergedAt }))
    .sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt));
}

/** The issue's body: the list, what a retro is, and the marker as its last line. */
export function body(list) {
  const rows = list.map((p) => `- #${p.number} ${p.title} (merged ${p.mergedAt.slice(0, 16).replace('T', ' ')}Z)`);
  return [
    `These PRs merged more than ${GRACE_HOURS} hours ago with no \`Retro:\` comment. The thread that shipped each one owes it: five lines on the PR, as \`docs/loop/RETRO.md\` says (Shipped, Proof on staging, Not proven yet, Cost, Loop change).`,
    '',
    ...rows,
    '',
    'Kept by `scripts/retro-owed.mjs`: a PR leaves the list once its retro is posted, and the issue closes when none is owed.',
    '',
    MARKER,
  ].join('\n');
}

/** Brings the issue in line with what is owed. Returns what it did: 'created', 'updated', 'closed' or 'unchanged'. */
export function reconcile({ repo, list, io = realIo }) {
  const open = JSON.parse(gh(io, ['issue', 'list', '--repo', repo, '--label', LABEL, '--state', 'open', '--limit', '1000', '--json', 'number,body']) || '[]');
  const issue = open.find((i) => (i.body ?? '').trimEnd().split(/\r?\n/).at(-1).trim() === MARKER);
  if (!issue) {
    if (!list.length) return { action: 'unchanged' };
    gh(io, ['issue', 'create', '--repo', repo, '--label', LABEL, '--title', 'trunk-watch: merged PRs owe their retro', '--body-file', '-'], body(list));
    return { action: 'created' };
  }
  const n = String(issue.number);
  if (!list.length) {
    gh(io, ['issue', 'comment', n, '--repo', repo, '--body-file', '-'], 'Every PR merged since the rule has its retro. Closing; this reopens as a new issue when one is owed again.');
    gh(io, ['issue', 'close', n, '--repo', repo]);
    return { action: 'closed', number: issue.number };
  }
  const next = body(list);
  if (issue.body.replace(/\r\n/g, '\n').trimEnd() === next) return { action: 'unchanged', number: issue.number };
  const listed = new Set([...issue.body.matchAll(/^- #(\d+) /gm)].map((m) => Number(m[1])));
  gh(io, ['issue', 'edit', n, '--repo', repo, '--body-file', '-'], next);
  // A body edit notifies nobody: a PR that joins the list is named in a comment, so its owner hears of it.
  const joined = list.filter((p) => !listed.has(p.number));
  if (joined.length) gh(io, ['issue', 'comment', n, '--repo', repo, '--body-file', '-'], `Now owed: ${joined.map((p) => `#${p.number}`).join(', ')}.`);
  return { action: 'updated', number: issue.number };
}

export function main(argv, { env = process.env, io = realIo, now = Date.now(), log = console.log } = {}) {
  const dryRun = argv.includes('--dry-run');
  const repo = env.GITHUB_REPOSITORY;
  if (!repo || argv.some((a) => a !== '--dry-run')) {
    log('usage: GITHUB_REPOSITORY=owner/name node scripts/retro-owed.mjs [--dry-run]');
    return 2;
  }
  try {
    const search = `merged:>=${RULE_SINCE.slice(0, 16)}`;
    const prs = JSON.parse(gh(io, ['pr', 'list', '--repo', repo, '--state', 'merged', '--search', search, '--limit', '500', '--json', 'number,title,mergedAt,comments']) || '[]');
    const list = owed(prs, now);
    const names = list.length ? list.map((p) => `#${p.number}`).join(' ') : 'none';
    const r = dryRun ? { action: 'dry run' } : reconcile({ repo, list, io });
    log(`retro-owed: ${list.length} owed (${names}); issue ${r.action}${r.number ? ` #${r.number}` : ''}`);
    return 0;
  } catch (e) {
    log(`retro-owed: failed (${e.message})`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
