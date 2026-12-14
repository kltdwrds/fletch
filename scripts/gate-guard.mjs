#!/usr/bin/env node
// gate-guard (D-0033): the blocking check that holds the gates. A pull request may change the gates,
// the graders and the test count only once the `gate-change` label is on it after a second check (D-0045); without the label this fails,
// so such a PR never goes green and never auto-merges. It reads git alone (no install, no import of the tree under
// test), so the workflow (.github/workflows/gate-guard.yml) runs the base branch's copy of this file against the diff.
//
//   node scripts/gate-guard.mjs --base <ref> [--head <ref>] [--gate-change]
//
// --base and --head may also come from GATE_GUARD_BASE and GATE_GUARD_HEAD (head defaults to HEAD), and the label
// from GATE_CHANGE=true. The diff is `git diff --no-renames --name-status <base>...<head>` (from the merge base, so
// main moving on is not the PR's change; a rename is its old path deleted and its new one added). Committed trees only:
// an uncommitted change is not seen. It fails, naming each reason, when the diff
//   (a) adds, modifies or deletes a gate (PROTECTED.gates); a tsconfig*.json counts only when it is deleted or its
//       strictness changes (STRICT_KEYS: the strict family, `extends`, `include`, `exclude`, `files`);
//   (b) modifies or deletes a file under test/evals/, a planted*.test.ts or a grader or oracle (PROTECTED.frozen);
//       adding one is fine;
//   (c) lowers the number of test cases: `it(` and `test(` calls (with `.each` and the like, but never `.skip` or
//       `.todo`, and never inside a comment) across every *.test.* file, counted at the base and at the head;
//   (d) changes or deletes a gate's npm script in a package.json (GATED_SCRIPTS: `check`, `lint`, `typecheck`, ...),
//       or the git hooks it installs (`simple-git-hooks`); adding a script is fine.
// Exit 0: no reason, or reasons and the label. Exit 1: reasons and no label. Exit 2: bad usage or a git error, which
// is a failure too; it never passes blind.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** The label that, after a second check by another thread (D-0045), lets a pull request change gates, graders or the test count. */
export const LABEL = 'gate-change';

/**
 * The protected set. `gates`: any change fails (a tsconfig*.json only on deletion or a strictness change). `frozen`:
 * a modification or deletion fails, an added file is fine.
 */
export const PROTECTED = {
  gates: [
    // The harness checks, this guard, and the tests that hold their wiring.
    'scripts/check-*.mjs',
    'scripts/gate-guard.mjs',
    'scripts/gate-guard.test.mjs',
    // The second check that lets the label count (D-0045), and the tests that hold it.
    'scripts/gate-check.mjs',
    'scripts/gate-check.test.mjs',
    'scripts/gates.test.mjs',
    // The secret and privacy scans, their patterns, the privacy denylist and identity list, and the only folder
    // where a fake secret may live.
    'scripts/scans.ts',
    'scripts/lib/secret-patterns.ts',
    'scripts/privacy-denylist.txt',
    'test/fixtures/people.json',
    'test/fixtures/fake-secrets/**',
    // The git hooks.
    'scripts/pre-commit.ts',
    'scripts/pre-push.mjs',
    // CI, and the test that pins tier 2's workflow and what it calls (D-0046).
    '.github/workflows/**',
    'scripts/tier2-workflow.test.mjs',
    // The test runner's config and the hermetic lane it sets up (no credential, deny-all network).
    '**/vitest.config.*',
    '**/vitest.*.config.*',
    '**/vitest.workspace.*',
    'test/support/hermetic.setup.ts',
    'test/support/env-guard.ts',
    'test/support/hermetic-network.ts',
    'test/support/network-interceptor.ts',
    'test/support/probes/**',
    // The setup every test file runs, and the fakes and shims it installs.
    'test/support/*.setup.ts',
    'test/support/vendors/**',
    // Lint and types.
    'biome.json',
    'biome.jsonc',
    '**/tsconfig*.json',
    // Claude Code's settings and hooks.
    '.claude/settings.json',
    '.claude/hooks/**',
  ],
  frozen: [
    'test/evals/**',
    '**/planted*.test.ts',
    // The graders: the task and scenario cores that grade every run, the tier-2 runner and its command line (what a
    // tier-2 run plays, D-0046), and any grader or oracle file.
    'test/support/task.ts',
    'test/support/scenario.ts',
    'test/support/evals.ts',
    'scripts/evals/runner.ts',
    'scripts/evals.ts',
    '**/*grader*',
    '**/*oracle*',
  ],
};

/** tsconfig compiler options (and top-level keys) whose change is a strictness change. */
export const STRICT_KEYS = [
  'strict',
  'noImplicitAny',
  'strictNullChecks',
  'strictFunctionTypes',
  'strictBindCallApply',
  'strictPropertyInitialization',
  'strictBuiltinIteratorReturn',
  'noImplicitThis',
  'useUnknownInCatchVariables',
  'alwaysStrict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noImplicitReturns',
  'noImplicitOverride',
  'noFallthroughCasesInSwitch',
  'noPropertyAccessFromIndexSignature',
  'noUnusedLocals',
  'noUnusedParameters',
  'noUncheckedSideEffectImports',
  'allowUnreachableCode',
  'allowUnusedLabels',
  'skipLibCheck',
  'checkJs',
  'noEmitOnError',
];
const STRICT_TOP = ['extends', 'include', 'exclude', 'files', 'references'];

/** A test file, whose `it(` and `test(` calls are counted. */
export const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
/** A test case: `it(` or `test(`, optionally through modifiers (`it.each(`), never a method `.test(`. */
const CASE = /(?<![\w$.])(?:it|test)((?:\.[A-Za-z]+)*)\s*\(/g;
/** Modifiers that make a call no running case: a skipped or to-do test does not count. */
const NOT_RUN = /\.(?:skip|todo|skipIf)\b/;
/** The npm scripts that are gates: a change to one, or its deletion, is a gate change. */
export const GATED_SCRIPTS = /^(?:check|verify|test|harness|lint|typecheck|bundle|prepare)(?::|$)/;

/** A glob over repository paths as a RegExp: `**` any depth, `*` within one segment; `**\/` may match nothing. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

const matchers = (globs) => globs.map((g) => ({ glob: g, re: globToRegExp(g) }));
const GATES = matchers(PROTECTED.gates);
const FROZEN = matchers(PROTECTED.frozen);
const firstMatch = (list, file) => list.find((m) => m.re.test(file))?.glob ?? null;
export const isTsconfig = (file) => /(?:^|\/)tsconfig[^/]*\.json$/.test(file);

/** Text without its `//` and `/* */` comments (a URL's `//` inside a string is cut too; that only lowers a count). */
export const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');

/** Count of running test cases in one file's text. */
export const countCases = (text) => [...stripComments(text).matchAll(CASE)].filter((m) => !NOT_RUN.test(m[1])).length;

/** The gated npm scripts and the hook config of a package.json, as comparable JSON; a parse failure throws. */
export function gatedScripts(text) {
  const json = JSON.parse(text);
  const scripts = Object.entries(json.scripts ?? {}).filter(([k]) => GATED_SCRIPTS.test(k));
  return { scripts: Object.fromEntries(scripts), hooks: JSON.stringify(json['simple-git-hooks'] ?? null) };
}

/** JSON with comments and trailing commas, as tsconfig allows. Throws on anything else. */
export function parseJsonc(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      const end = /"(?:[^"\\]|\\.)*"/y;
      end.lastIndex = i;
      const m = end.exec(text);
      if (!m) throw new Error('unterminated string');
      out += m[0];
      i += m[0].length - 1;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      if (close < 0) throw new Error('unterminated comment');
      i = close + 1;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

/** The strictness of a tsconfig: its STRICT_KEYS compiler options and its STRICT_TOP keys, as comparable JSON. */
export function strictness(text) {
  const json = parseJsonc(text);
  const opts = json.compilerOptions ?? {};
  const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));
  return JSON.stringify({ top: pick(json, STRICT_TOP), compilerOptions: pick(opts, STRICT_KEYS) });
}

/**
 * The reasons a diff fails, as strings. `changes` is `[{status, file}]` (status A, M, D or T, no renames); `show(ref,
 * file)` reads a file at a ref; `cases(ref)` is `{total, files: Map<file, count>}` for a ref.
 */
export function findReasons({ changes, show, cases, base, head }) {
  const reasons = [];
  for (const { status, file } of changes) {
    const verb = { A: 'adds', M: 'modifies', D: 'deletes', T: 'changes the type of' }[status] ?? `changes (${status})`;
    const gate = firstMatch(GATES, file);
    if (gate && isTsconfig(file)) {
      if (status === 'D') reasons.push(`(a) deletes ${file}, a TypeScript config`);
      else if (status !== 'A') {
        let same = false;
        try {
          same = strictness(show(base, file)) === strictness(show(head, file));
        } catch {
          // Unparseable on either side: treated as a strictness change, never as none.
        }
        if (!same) reasons.push(`(a) changes the strictness of ${file} (${[...STRICT_TOP, 'compilerOptions'].join(', ')} strict flags)`);
      }
      continue;
    }
    if (gate) {
      reasons.push(`(a) ${verb} ${file}, a gate (${gate})`);
      continue;
    }
    if (/(?:^|\/)package\.json$/.test(file) && status !== 'A') {
      let lost = [];
      try {
        const was = gatedScripts(show(base, file));
        const now = status === 'D' ? { scripts: {}, hooks: 'null' } : gatedScripts(show(head, file));
        lost = Object.entries(was.scripts).filter(([k, v]) => now.scripts[k] !== v).map(([k]) => k);
        if (was.hooks !== now.hooks) lost.push('simple-git-hooks');
      } catch {
        lost = ['(unparseable)'];
      }
      if (lost.length) reasons.push(`(d) ${verb} ${file}: changes the gate scripts ${lost.join(', ')}`);
      continue;
    }
    const frozen = firstMatch(FROZEN, file);
    if (frozen && status !== 'A') reasons.push(`(b) ${verb} ${file}, a frozen test or grader (${frozen}); add a new file instead`);
  }
  const was = cases(base);
  const now = cases(head);
  if (now.total < was.total) {
    const lost = [...was.files]
      .map(([f, n]) => [f, n - (now.files.get(f) ?? 0)])
      .filter(([, d]) => d > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const shown = lost.slice(0, 10).map(([f, d]) => `${f} -${d}`).join(', ');
    reasons.push(`(c) lowers the test cases from ${was.total} to ${now.total}${shown ? ` (${shown}${lost.length > 10 ? ', ...' : ''})` : ''}`);
  }
  return reasons;
}

// --- git ------------------------------------------------------------------------------------------------------------

function git(args, cwd, input) {
  // Hooks export GIT_DIR and friends; a child git that targets `cwd` must not inherit them.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  return execFileSync('git', args, { cwd, env, input, maxBuffer: 1024 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
}

/** `[{status, file}]` from base...head, renames as a delete and an add. */
export function changedFiles(cwd, base, head) {
  const fields = git(['diff', '--no-renames', '-z', '--name-status', `${base}...${head}`], cwd).toString('utf8').split('\0');
  const out = [];
  for (let i = 0; i + 1 < fields.length; i += 2) out.push({ status: fields[i][0], file: fields[i + 1] });
  return out;
}

/** The test-case count of every test file at `ref`, read in one `git cat-file --batch`. */
export function caseCounts(cwd, ref) {
  const blobs = git(['ls-tree', '-r', '-z', ref], cwd)
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((l) => {
      const tab = l.indexOf('\t');
      const [, type, sha] = l.slice(0, tab).split(' ');
      return { file: l.slice(tab + 1), type, sha };
    })
    .filter((e) => e.type === 'blob' && TEST_FILE.test(e.file));
  const files = new Map();
  if (blobs.length) {
    const buf = git(['cat-file', '--batch'], cwd, `${blobs.map((b) => b.sha).join('\n')}\n`);
    let at = 0;
    for (const b of blobs) {
      const nl = buf.indexOf(10, at);
      const size = Number(buf.toString('utf8', at, nl).split(' ')[2]);
      files.set(b.file, countCases(buf.toString('utf8', nl + 1, nl + 1 + size)));
      at = nl + 1 + size + 1;
    }
  }
  let total = 0;
  for (const n of files.values()) total += n;
  return { total, files };
}

/** Parses argv and env into `{base, head, gateChange}`, or throws a usage error. */
export function parseArgs(argv, env = process.env) {
  const opts = { base: env.GATE_GUARD_BASE || null, head: env.GATE_GUARD_HEAD || 'HEAD', gateChange: env.GATE_CHANGE === 'true' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--gate-change') opts.gateChange = true;
    else if ((a === '--base' || a === '--head') && argv[i + 1] && !argv[i + 1].startsWith('--')) opts[a.slice(2)] = argv[++i];
    else throw new Error(`unknown or incomplete argument: ${a}`);
  }
  if (!opts.base) throw new Error('no base: pass --base <ref> or set GATE_GUARD_BASE');
  return opts;
}

export function run(cwd, opts) {
  for (const ref of [opts.base, opts.head]) {
    try {
      git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
    } catch {
      throw new Error(`${ref} is not a commit here (fetch with full history)`);
    }
  }
  const memo = new Map();
  const cases = (ref) => {
    if (!memo.has(ref)) memo.set(ref, caseCounts(cwd, ref));
    return memo.get(ref);
  };
  const mergeBase = git(['merge-base', opts.base, opts.head], cwd).toString('utf8').trim();
  return findReasons({
    changes: changedFiles(cwd, opts.base, opts.head),
    show: (ref, file) => git(['show', `${ref}:${file}`], cwd).toString('utf8'),
    cases,
    base: mergeBase,
    head: opts.head,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let opts;
  let reasons;
  try {
    opts = parseArgs(process.argv.slice(2));
    const cwd = git(['rev-parse', '--show-toplevel'], process.cwd()).toString('utf8').trim();
    reasons = run(cwd, opts);
  } catch (err) {
    console.error(`gate-guard: ${err instanceof Error ? err.message : err}`);
    console.error('usage: node scripts/gate-guard.mjs --base <ref> [--head <ref>] [--gate-change]');
    process.exit(2);
  }
  for (const r of reasons) (opts.gateChange ? console.log : console.error)(`gate-guard: ${r}`);
  if (reasons.length === 0) console.log(`gate-guard: PASS (${opts.base}...${opts.head}: no gate, grader or test-count change)`);
  else if (opts.gateChange) console.log(`gate-guard: PASS (${reasons.length} reason(s) above; the pull request carries the ${LABEL} label)`);
  else {
    console.error(`gate-guard: FAIL (${reasons.length} reason(s) above). Only the ${LABEL} label, after a second check by another thread (D-0045, docs/loop/REVIEWER.md), lets this merge.`);
    process.exit(1);
  }
}
