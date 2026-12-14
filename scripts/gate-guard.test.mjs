import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { countCases, globToRegExp, LABEL, PROTECTED, parseArgs, parseJsonc, run, strictness } from './gate-guard.mjs';

// gate-guard over real git: a scratch repository with a base commit on main and a pull request's branch, the guard
// run as the workflow runs it (the script, a base ref, the label flag or not).
const script = fileURLToPath(new URL('./gate-guard.mjs', import.meta.url));
const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const TSCONFIG = '// the Node side\n{\n  "extends": "./tsconfig.base.json",\n  "compilerOptions": { "types": ["node"], "strict": true, },\n  "include": ["src/**/*.ts"]\n}\n';
const BASE = {
  'README.md': 'r\n',
  'src/x.ts': 'export const x = 1;\n',
  'scripts/check-thing.mjs': 'check\n',
  'scripts/scans.ts': 'scan\n',
  '.github/workflows/ci.yml': 'on: pull_request\n',
  '.claude/hooks/guard.mjs': 'hook\n',
  'vitest.config.ts': 'config\n',
  'biome.json': '{}\n',
  'tsconfig.json': TSCONFIG,
  'test/evals/p1/task.task.ts': 'task\n',
  'test/m1/planted-f1.test.ts': 'it("a", () => {});\n',
  'test/m1/a.test.ts': 'it("a", () => {});\nit("b", () => {});\ntest.each([1])("c", () => {});\n',
  'test/support/task.ts': 'grader core\n',
};

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && !k.startsWith('GATE_')));

/** A repository whose main holds BASE (and `base`), and a `pr` branch applying `change` (path → content, null deletes). */
function pr(change, base = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'gate-guard-'));
  dirs.push(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'sam@solo-sam.example');
  git('config', 'user.name', 'Sam Solo');
  const write = (files) => {
    for (const [f, c] of Object.entries(files)) {
      if (c === null) rmSync(path.join(dir, f));
      else {
        mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        writeFileSync(path.join(dir, f), c);
      }
    }
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'c');
  };
  write({ ...BASE, ...base });
  git('checkout', '-q', '-b', 'pr');
  write(change);
  return { dir, git, write };
}

const reasons = (change, base) => run(pr(change, base).dir, { base: 'main', head: 'pr', gateChange: false });

describe('gate-guard', () => {
  it('pins the label and names every protected path in one constant', () => {
    assert.equal(LABEL, 'gate-change');
    for (const g of ['scripts/check-*.mjs', 'scripts/gate-guard.mjs', 'scripts/scans.ts', 'scripts/lib/secret-patterns.ts', 'scripts/privacy-denylist.txt', 'scripts/pre-commit.ts', 'scripts/pre-push.mjs', '.github/workflows/**', 'scripts/tier2-workflow.test.mjs', 'biome.json', '**/tsconfig*.json', '.claude/settings.json', '.claude/hooks/**']) {
      assert.ok(PROTECTED.gates.includes(g), g);
    }
    for (const g of ['test/evals/**', '**/planted*.test.ts', 'scripts/evals/runner.ts', 'scripts/evals.ts', '**/*grader*', '**/*oracle*']) assert.ok(PROTECTED.frozen.includes(g), g);
  });

  it('matches globs by segment, with ** at any depth', () => {
    assert.ok(globToRegExp('scripts/check-*.mjs').test('scripts/check-decisions.mjs'));
    assert.ok(!globToRegExp('scripts/check-*.mjs').test('scripts/lib/check-x.mjs'));
    assert.ok(globToRegExp('**/planted*.test.ts').test('planted.test.ts'));
    assert.ok(globToRegExp('**/planted*.test.ts').test('test/evals/p2/planted-f9.test.ts'));
    assert.ok(globToRegExp('.github/workflows/**').test('.github/workflows/a/b.yml'));
    assert.ok(!globToRegExp('biome.json').test('biomeXjson'));
  });

  it('counts running it( and test( calls, never a skipped, a to-do, a commented-out one or a method .test(', () => {
    assert.equal(countCases('it("a", f);\ntest("b", f);\nit.each([1])("c", f);\ntest.skip("d", f);\nit.todo("e");\n'), 3);
    assert.equal(countCases('// it("x", f);\n/* test("y", f); */\nit("z", f); // it("w")\n'), 1);
    assert.equal(countCases('/x/.test(s); RE.test(s); edit("a"); submit(); describe("d", f);\n'), 0);
  });

  it('reads tsconfig JSON with comments and trailing commas, and compares strictness only', () => {
    assert.deepEqual(parseJsonc('// c\n{ "a": "//not a comment", /* b */ "c": [1,], }\n'), { a: '//not a comment', c: [1] });
    assert.equal(strictness(TSCONFIG), strictness(TSCONFIG.replace('["node"]', '["node", "vitest"]')));
    assert.notEqual(strictness(TSCONFIG), strictness(TSCONFIG.replace('"strict": true', '"strict": false')));
    assert.notEqual(strictness(TSCONFIG), strictness(TSCONFIG.replace('"include"', '"exclude": ["src/x.ts"],\n  "include"')));
  });

  it('passes a product change that adds tests', () => {
    assert.deepEqual(reasons({ 'src/x.ts': 'export const x = 2;\n', 'test/m1/b.test.ts': 'it("new", () => {});\n' }), []);
  });

  it('(a) fails any change to a gate: a check, the scans, a workflow, a hook, the vitest and biome config', () => {
    const r = reasons({
      'scripts/check-thing.mjs': 'weaker\n',
      'scripts/scans.ts': null,
      '.github/workflows/ci.yml': 'on: push\n',
      '.github/workflows/merge.yml': 'auto-merge\n',
      '.claude/hooks/guard.mjs': null,
      'vitest.config.ts': 'config, looser\n',
      'biome.json': '{"linter":{"enabled":false}}\n',
    });
    const files = r.map((x) => x.split(' ')[2]);
    assert.deepEqual(files.sort(), ['.claude/hooks/guard.mjs,', '.github/workflows/ci.yml,', '.github/workflows/merge.yml,', 'biome.json,', 'scripts/check-thing.mjs,', 'scripts/scans.ts,', 'vitest.config.ts,'].sort());
    assert.ok(r.every((x) => x.startsWith('(a) ')));
  });

  it('(a) fails a tsconfig strictness change or deletion, not another edit or a new tsconfig', () => {
    assert.deepEqual(reasons({ 'tsconfig.json': TSCONFIG.replace('["node"]', '["node", "vitest"]'), 'tsconfig.extra.json': '{}\n' }), []);
    assert.match(reasons({ 'tsconfig.json': TSCONFIG.replace('"strict": true', '"strict": false') })[0], /^\(a\) changes the strictness of tsconfig\.json/);
    assert.match(reasons({ 'tsconfig.json': TSCONFIG.replace('"include"', '"exclude": ["src"],\n  "include"') })[0], /strictness of tsconfig\.json/);
    assert.match(reasons({ 'tsconfig.json': null })[0], /^\(a\) deletes tsconfig\.json/);
    assert.match(reasons({ 'tsconfig.json': '{ not json' })[0], /strictness of tsconfig\.json/);
  });

  it('(b) fails a modified or deleted eval, planted test or grader, and passes an added one', () => {
    const r = reasons({ 'test/evals/p1/task.task.ts': 'looser\n', 'test/support/task.ts': 'looser\n', 'test/m1/planted-f1.test.ts': 'it("a", () => {});\n// edited\n' });
    assert.equal(r.length, 3);
    assert.ok(r.every((x) => x.startsWith('(b) ')));
    assert.deepEqual(reasons({ 'test/evals/p1/new.task.ts': 'task\n', 'test/evals/p2/planted.test.ts': 'it("x", () => {});\n', 'test/m1/x-oracle.ts': 'new\n' }), []);
    assert.match(reasons({ 'test/m1/planted-f1.test.ts': null, 'test/m1/c.test.ts': 'it("1", f);\nit("2", f);\n' })[0], /^\(b\) deletes test\/m1\/planted-f1\.test\.ts/);
  });

  it('(b) counts a moved frozen file as deleted, rename detection or not', () => {
    const r = reasons({ 'test/evals/p1/task.task.ts': null, 'test/evals/p9/task.task.ts': 'task\n' });
    assert.deepEqual(r, ['(b) deletes test/evals/p1/task.task.ts, a frozen test or grader (test/evals/**); add a new file instead']);
  });

  it('(c) fails a lower test count, naming the files that lost cases', () => {
    const r = reasons({ 'test/m1/a.test.ts': 'it("a", () => {});\n' });
    assert.deepEqual(r, ['(c) lowers the test cases from 4 to 2 (test/m1/a.test.ts -2)']);
    assert.deepEqual(reasons({ 'test/m1/a.test.ts': 'it("a", () => {});\n', 'test/m1/b.test.ts': 'it("x", f);\nit("y", f);\n' }), []);
  });

  it('(d) fails a changed or deleted gate script or hook config in a package.json, and passes a new or other script', () => {
    const pkg = (scripts, hooks = { 'pre-commit': 'x' }) => `${JSON.stringify({ scripts, 'simple-git-hooks': hooks })}\n`;
    const base = { 'package.json': pkg({ check: 'pnpm lint', typecheck: 'tsc', dev: 'node dev' }) };
    assert.deepEqual(reasons({ 'package.json': pkg({ check: 'pnpm lint', typecheck: 'true', dev: 'node dev' }) }, base), [
      '(d) modifies package.json: changes the gate scripts typecheck',
    ]);
    assert.deepEqual(reasons({ 'package.json': pkg({ check: 'pnpm lint', typecheck: 'tsc' }, {}) }, base), [
      '(d) modifies package.json: changes the gate scripts simple-git-hooks',
    ]);
    assert.deepEqual(reasons({ 'package.json': pkg({ check: 'pnpm lint', typecheck: 'tsc', dev: 'node dev2', 'lint:fix': 'b' }) }, base), []);
  });

  it('judges from the merge base, so main moving on is not the pull request\'s change', () => {
    const repo = pr({ 'src/x.ts': 'export const x = 3;\n' });
    repo.git('checkout', '-q', 'main');
    repo.write({ 'scripts/check-thing.mjs': 'changed on main\n', 'test/m1/a.test.ts': '' });
    assert.deepEqual(run(repo.dir, { base: 'main', head: 'pr', gateChange: false }), []);
  });

  it('takes its base, head and label from flags or the environment, and refuses no base', () => {
    assert.deepEqual(parseArgs(['--base', 'abc'], {}), { base: 'abc', head: 'HEAD', gateChange: false });
    assert.deepEqual(parseArgs(['--base', 'abc', '--head', 'def', '--gate-change'], {}), { base: 'abc', head: 'def', gateChange: true });
    assert.deepEqual(parseArgs([], { GATE_GUARD_BASE: 'b', GATE_GUARD_HEAD: 'h', GATE_CHANGE: 'true' }), { base: 'b', head: 'h', gateChange: true });
    assert.equal(parseArgs(['--base', 'b'], { GATE_CHANGE: 'false' }).gateChange, false);
    assert.throws(() => parseArgs([], {}), /no base/);
    assert.throws(() => parseArgs(['--base'], {}), /incomplete argument/);
    assert.throws(() => parseArgs(['--base', 'b', '--label'], {}), /unknown/);
  });

  it('as a script: exits 0 on a clean diff, 1 on a gate change, 0 with the label, 2 on a base not in the clone', () => {
    const go = (dir, ...args) => spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: 'utf8' });
    const clean = pr({ 'src/x.ts': 'export const x = 4;\n' });
    const ok = go(clean.dir, '--base', 'main', '--head', 'pr');
    assert.equal(ok.status, 0);
    assert.match(ok.stdout, /gate-guard: PASS \(main\.\.\.pr: no gate/);
    const gate = pr({ 'scripts/check-thing.mjs': 'weaker\n' });
    const bad = go(gate.dir, '--base', 'main', '--head', 'pr');
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /gate-guard: \(a\) modifies scripts\/check-thing\.mjs, a gate/);
    assert.match(bad.stderr, /gate-guard: FAIL \(1 reason\(s\) above\)/);
    const labelled = go(gate.dir, '--base', 'main', '--head', 'pr', '--gate-change');
    assert.equal(labelled.status, 0);
    assert.match(labelled.stdout, /\(a\) modifies scripts\/check-thing\.mjs/);
    assert.match(labelled.stdout, /PASS \(1 reason\(s\) above; the pull request carries the gate-change label\)/);
    const viaEnv = spawnSync(process.execPath, [script, '--base', 'main', '--head', 'pr'], { cwd: gate.dir, env: { ...env, GATE_CHANGE: 'true' }, encoding: 'utf8' });
    assert.equal(viaEnv.status, 0);
    const missing = go(gate.dir, '--base', 'f'.repeat(40), '--head', 'pr');
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /is not a commit here/);
    assert.equal(go(gate.dir).status, 2);
  });
});
