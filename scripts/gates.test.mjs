import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

// The wiring of the gates, after qyvr's scripts/gates.test.mjs: a check that nothing runs protects nothing. Each
// check's own test plants a violation; this one fails when a check, a hook or the CI step stops running it.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const pkg = JSON.parse(read('package.json'));
const steps = (script) => script.split('&&').map((s) => s.trim());
const checks = readdirSync(path.join(root, 'scripts')).filter((f) => /^check-.*\.mjs$/.test(f) && !f.endsWith('.test.mjs')).sort();

describe('the gates are wired', () => {
  it('every scripts/check-*.mjs has a test beside it and runs in `pnpm harness`, with both scans', () => {
    assert.ok(checks.length >= 5, checks.join(', '));
    const harness = steps(pkg.scripts.harness);
    for (const c of checks) {
      assert.ok(existsSync(path.join(root, 'scripts', c.replace(/\.mjs$/, '.test.mjs'))), `${c} has no test`);
      assert.ok(harness.includes(`node scripts/${c}`), `${c} is not in pnpm harness`);
    }
    assert.ok(harness.includes('node scripts/scans.ts secret'));
    assert.ok(harness.includes('node scripts/scans.ts privacy'));
  });

  it('check is lint, harness, typecheck; verify is check then the tests', () => {
    assert.deepEqual(steps(pkg.scripts.check), ['pnpm lint', 'pnpm harness', 'pnpm typecheck']);
    assert.deepEqual(steps(pkg.scripts.verify), ['pnpm check', 'pnpm test']);
    assert.match(pkg.scripts.test, /node --test scripts\/\*\.test\.mjs/);
    assert.equal(pkg.scripts.bundle, 'node scripts/bundle.ts');
    for (const gone of ['accept', 'evidence-mirror']) assert.equal(pkg.scripts[gone], undefined, `${gone} is retired`);
  });

  it('the git hooks run the pre-commit scans and the pre-push check', () => {
    assert.equal(pkg.scripts.prepare, 'simple-git-hooks');
    assert.equal(pkg['simple-git-hooks']['pre-commit'], 'node scripts/pre-commit.ts');
    assert.match(pkg['simple-git-hooks']['pre-push'], /node scripts\/pre-push\.mjs/);
  });

  it('the release verifies main; CI runs pnpm verify split into jobs on a code diff, check alone on docs, check and the related tests on contracts', () => {
    const release = read('.github/workflows/release.yml');
    assert.match(release, /^on:\n {2}push:\n {4}branches: \[main\]$/m, 'release.yml no longer runs on every push to main');
    assert.match(release, /^\s+run: pnpm verify$/m);
    assert.doesNotMatch(release, /run: pnpm check$/m);
    const ci = read('.github/workflows/ci.yml');
    assert.match(ci, /^on:\n {2}pull_request:\n\n/m, 'ci.yml runs on pull_request alone (main is the release check job)');
    // CI's code path is pnpm verify's steps run apart: change the test script and ci.yml must change with it.
    assert.equal(pkg.scripts.test, 'node --test scripts/*.test.mjs && QYVR_HERMETIC=1 vitest run');
    const jobs = Object.fromEntries(ci.split(/\n {2}(?=[\w-]+:\n)/).slice(1).map((j) => [j.slice(0, j.indexOf(':')), j]));
    assert.match(jobs.scope ?? '', /^ {6}- name: Classify the diff\n\s+id: scope$/m, 'ci.yml has no scope job classifying the diff');
    for (const out of ['class', 'named']) assert.match(jobs.scope, new RegExp(`^ {6}${out}: \\$\\{\\{ steps\\.scope\\.outputs\\.${out} \\}\\}$`, 'm'), `scope does not pass on ${out}`);
    const steps = (job) => (jobs[job] ?? '').split(/\n {6}- /);
    const gate = (cls) => new RegExp(`^\\s+if: needs\\.scope\\.outputs\\.class ${cls}$`, 'm');
    const step = (job, run) => steps(job).filter((x) => run.test(x));
    const [check] = step('check', /^\s+run: pnpm check$/m);
    const [gateTests] = step('check', /^\s+run: node --test scripts\/\*\.test\.mjs$/m);
    const [related] = step('check', /pnpm exec vitest related --run /);
    assert.ok(check && gateTests && related, 'the check job lost pnpm check, the gate tests or the contract tests');
    assert.doesNotMatch(check, /if:/, 'pnpm check runs on every diff');
    assert.match(gateTests, gate("== 'code'"));
    assert.match(related, gate("== 'contracts'"));
    assert.match(related, /QYVR_HERMETIC: "1"/);
    // The contracts path can bring a browser test, so the check job installs Chromium for it.
    const [chromium] = step('check', /run: pnpm exec playwright-core install/);
    assert.match(chromium ?? '', gate("== 'contracts'"));
    // What accept proved beyond verify: the agent bundles, and the scenarios pass a second run. CI is the proof now.
    const [bundle] = step('check', /^\s+run: pnpm bundle$/m);
    const [scenarios] = step('check', /^\s+run: pnpm exec vitest run test\/scenarios$/m);
    assert.ok(bundle && scenarios, 'the check job lost the dry-run bundle or the scenarios\' second run');
    assert.match(bundle, gate("== 'code'"));
    assert.match(scenarios, gate("== 'code'"));
    assert.match(scenarios, /QYVR_HERMETIC: "1"/);
    assert.doesNotMatch(ci, /Signed-off-by|DCO/, 'the DCO sign-off step is retired');
    assert.ok(!existsSync(path.join(root, '.github/workflows/accept.yml')), 'accept.yml is retired');
    const test = jobs.test ?? '';
    assert.match(test, /^ {4}needs: scope\n/m);
    assert.match(test, /^ {4}if: needs\.scope\.outputs\.class == 'code'$/m);
    assert.match(test, /^ {8}shard: \[1, 2, 3\]$/m);
    assert.match(test, /QYVR_HERMETIC: "1"\n\s+run: pnpm exec vitest run --shard=\$\{\{ matrix\.shard \}\}\/3$/m);
    // The status job runs whatever its needs did (a failed test must not skip it); scripts/ci-classify.test.mjs runs
    // its script.
    assert.match(jobs.ci ?? '', /^ {4}needs: \[scope, check, test\]$/m, 'no single status over the jobs');
    assert.match(jobs.ci ?? '', /^ {4}if: \$\{\{ !cancelled\(\) \}\}$/m, 'the status job is skipped when a job it needs fails');
  });

  it('gate-guard runs from the base branch on every event that can change its verdict, and trusts only the owner\'s fresh label', () => {
    const wf = read('.github/workflows/gate-guard.yml');
    assert.match(wf, /^on:\n {2}pull_request_target:\n {4}types: \[opened, synchronize, reopened, labeled, unlabeled\]$/m, 'a pull request must not run its own copy of the check');
    assert.match(wf, /^ {2}gate-guard:\n {4}name: gate-guard\n/m, 'the job id and name are gate-guard, for a required check');
    assert.match(wf, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n {10}fetch-depth: 0\n {10}persist-credentials: false/, 'the base is checked out, with the merge base');
    assert.match(wf, /refs\/pull\/\$PR\/head:refs\/remotes\/pr\/head/, 'the head is fetched as data');
    assert.match(wf, /\[ "\$ACTION" = synchronize \][\s\S]*-X DELETE "repos\/\$REPO\/issues\/\$PR\/labels\/gate-change"/, 'a new push takes the label off');
    assert.match(wf, /if \[ "\$who" = "\$OWNER" \]; then ok=true/, 'only the owner\'s label counts');
    assert.match(wf, /^ +node scripts\/gate-guard\.mjs --base "\$BASE" --head refs\/remotes\/pr\/head "\$\{flags\[@\]\}"$/m);
    assert.doesNotMatch(wf, /pnpm (?:install|exec|run)|npm (?:ci|install)/, 'nothing from the head runs');
    assert.ok(existsSync(path.join(root, 'scripts/gate-guard.mjs')));
    assert.doesNotMatch(pkg.scripts.harness, /gate-guard/, 'gate-guard needs a pull request base, so it is not in pnpm harness');
  });

  it('Claude Code runs the hook guard, the handoff hook and the session start', () => {
    const settings = JSON.parse(read('.claude/settings.json'));
    const commands = (event) => (settings.hooks[event] ?? []).flatMap((h) => h.hooks.map((x) => ({ matcher: h.matcher, command: x.command })));
    assert.ok(commands('PreToolUse').some((h) => h.matcher === 'Bash' && h.command.includes('.claude/hooks/no-hook-bypass.mjs')));
    assert.ok(commands('PostToolUse').some((h) => h.command.includes('.claude/hooks/handoff.mjs')));
    assert.ok(commands('SessionStart').some((h) => h.command.includes('.claude/hooks/handoff.mjs')));
    assert.ok(commands('SessionStart').some((h) => h.command.includes('.claude/hooks/session-start.mjs')));
    assert.ok(settings.autoCompactWindow > 0, 'the handoff hook needs a window');
    for (const f of ['no-hook-bypass.mjs', 'handoff.mjs', 'session-start.mjs']) assert.ok(existsSync(path.join(root, '.claude/hooks', f)), f);
  });
});
