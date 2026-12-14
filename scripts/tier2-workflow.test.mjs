// D-0046: tier 2 on main spends nothing until Kyle sets its own token, starts only from this repository's own deploy of
// a push to main, plays only commits on main, and stays under its daily caps. These run the workflow's own step
// scripts in bash, so a change to a step is what the test sees.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const wf = readFileSync(path.join(root, '.github/workflows/tier2.yml'), 'utf8');

/** The `run` script of the step with this id, dedented: a block (`run: |`) or a single line. */
function stepRun(id) {
  const lines = wf.split('\n');
  const at = lines.findIndex((l) => new RegExp(`^\\s*(- )?id: ${id}$`).test(l));
  assert.ok(at >= 0, `step ${id}`);
  const r = lines.findIndex((l, i) => i > at && /^\s*run: /.test(l));
  const head = /^(\s*)run: (.*)$/.exec(lines[r]);
  if (head[2] !== '|') return head[2];
  const body = [];
  for (const l of lines.slice(r + 1)) {
    if (l.trim() && l.search(/\S/) <= head[1].length) break;
    body.push(l);
  }
  const indent = Math.min(...body.filter((l) => l.trim()).map((l) => l.search(/\S/)));
  return body.map((l) => l.slice(indent)).join('\n');
}

/** The workflow-level env, as every step sees it. */
const wfEnv = Object.fromEntries([...wf.split('\nconcurrency:')[0].split('\nenv:\n')[1].matchAll(/^ {2}([A-Z_]+): (\S+)$/gm)].map((m) => [m[1], m[2]]));

/**
 * Runs a step's script as Actions would (bash -e), returning its exit code and the outputs it wrote. `bin` names
 * stand-in commands, put first on PATH inside the script so no shell start-up can reach the real ones.
 */
function runStep(id, env, cwd = root, bin = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tier2-'));
  try {
    const out = path.join(dir, 'out');
    mkdirSync(path.join(dir, 'bin'));
    for (const [name, body] of Object.entries(bin)) writeFileSync(path.join(dir, 'bin', name), body, { mode: 0o755 });
    const script = `PATH="${path.join(dir, 'bin')}:$PATH"\n${stepRun(id)}`;
    const r = spawnSync('bash', ['-e', '-c', script], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(dir, 'summary'), ...wfEnv, ...env } });
    let written = '';
    try {
      written = readFileSync(out, 'utf8');
    } catch {}
    return { code: r.status, outputs: Object.fromEntries(written.split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2))), text: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('[F19] tier2 on main (D-0046)', () => {
  it("is off unless tier 2's own token is set, whatever else is", () => {
    const all = { TOKEN_SET: 'true', ACCOUNT_SET: 'true', SUBDOMAIN_SET: 'true' };
    assert.equal(runStep('check', all).outputs.ok, 'true');
    for (const off of [{ TOKEN_SET: 'false' }, { TOKEN_SET: '' }, { ACCOUNT_SET: 'false' }, { SUBDOMAIN_SET: 'false' }]) {
      assert.equal(runStep('check', { ...all, ...off }).outputs.ok, 'false', JSON.stringify(off));
    }
    // The switch is read from tier 2's own secret, never a literal, a variable or evals.yml's token.
    const check = wf.split('- id: check')[1].split('- id:')[0];
    assert.match(check, /^ {10}TOKEN_SET: \$\{\{ secrets\.FLETCH_TIER2_CLOUDFLARE_API_TOKEN != '' \}\}$/m);
    assert.ok(!/vars\.|FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN/.test(wf), 'nothing else turns it on');
    for (const out of ['ok', 'sha']) assert.match(wf, new RegExp(`^ {6}${out}: \\$\\{\\{ steps\\.on-main\\.outputs\\.${out} \\}\\}$`, 'm'), out);
  });

  it('starts nothing once the day has used its smokes or its nightly, and nothing when it cannot count', () => {
    // A gh over a day of runs: `runs` lists run ids, `jobs` each run's jobs with their conclusions.
    const gh = (runs, jobs, fail = false) => `#!/bin/sh\n${fail ? 'exit 1\n' : ''}case "$2" in\n  */workflows/tier2.yml/runs*) printf '%s\\n' ${runs.map((x) => `'${x}'`).join(' ')} ;;\n${Object.entries(jobs).map(([id, n]) => `  */runs/${id}/jobs*) echo ${n} ;;`).join('\n')}\nesac\n`;
    const run = (kind, runs, jobs, fail) => runStep('budget', { KIND: kind, REPO: 'o/r', RUN_ID: '99', GH_TOKEN: 'x' }, root, { gh: gh(runs, jobs, fail) });
    // The stand-in answers the counts the --jq filters would give: smoke jobs not skipped, per run.
    assert.equal(run('smoke', [1, 2, 3], { 1: 1, 2: 0, 3: 1 }).outputs.ok, 'true', 'two smokes so far');
    assert.equal(run('smoke', [1, 2, 3, 4], { 1: 1, 2: 1, 3: 1, 4: 1 }).outputs.ok, 'false', 'four smokes used');
    assert.equal(run('nightly', [], {}).outputs.ok, 'true');
    assert.equal(run('nightly', [5], { 5: 3 }).outputs.ok, 'false', 'one nightly a day');
    const failed = run('smoke', [], {}, true);
    assert.deepEqual([failed.code, failed.outputs.ok], [1, undefined], 'a count that fails spends nothing');
    assert.deepEqual([Number(wfEnv.MAX_SMOKES_PER_DAY), Number(wfEnv.MAX_NIGHTLY_TASKS)], [4, 12]);
    const budget = wf.split('- id: budget')[1].split('- uses:')[0];
    assert.match(budget, /cap=\$MAX_SMOKES_PER_DAY; want='\.name == "smoke"'; else cap=1; want='\(\.name \| startswith\("nightly \("\)\)'/);
    assert.match(budget, /select\(\$want and \.conclusion != \\"skipped\\"\)/);
    assert.match(wf, /- id: on-main\n {8}if: steps\.budget\.outputs\.ok == 'true'/);
  });

  it('every job that reads a slot secret waits for the switch', () => {
    const jobs = wf.split(/\n(?= {2}[a-z-]+:\n)/).slice(1);
    const holding = jobs.filter((j) => /secrets\.FLETCH_TIER2_CLOUDFLARE_API_TOKEN \}\}/.test(j)).map((j) => /^ {2}([a-z-]+):/.exec(j)[1]);
    assert.deepEqual(holding.sort(), ['nightly', 'smoke']);
    for (const name of holding) {
      const job = jobs.find((j) => j.startsWith(`  ${name}:`));
      assert.match(job, /^ {4}if: >?-?\s*\n?\s*needs\.ready\.outputs\.ok == 'true' && /m, `${name} needs the ready job's ok`);
    }
    assert.ok(!/^\s+environment:/m.test(wf), 'no environment: D-0015 holds the secrets at repository level');
  });

  it("starts from a deploy only when it is this repository's own push to main", () => {
    const ready = /\n {2}ready:\n {4}if: >-\n((?: {6}.*\n)+)/.exec(wf)?.[1].replace(/\s+/g, ' ');
    assert.ok(ready, 'the ready job has an if');
    for (const c of ["github.event.workflow_run.conclusion == 'success'", "github.event.workflow_run.event == 'push'", "github.event.workflow_run.head_branch == 'main'", 'github.event.workflow_run.head_repository.full_name == github.repository']) {
      assert.ok(ready.includes(c), c);
    }
    for (const job of ['smoke', 'clusters', 'nightly']) assert.match(wf, new RegExp(`\\n {2}${job}:\\n {4}needs: (ready|\\[ready, [a-z]+\\])\\n`), `${job} needs ready`);
    assert.equal(wf.split('workflow_run.head_sha').length - 1, 1, 'only the ready job reads the deploy\'s commit; later jobs take the one it checked');
  });

  it('plays only a commit on main', () => {
    const repo = mkdtempSync(path.join(tmpdir(), 'tier2-git-'));
    try {
      const git = (...a) => execFileSync('git', ['-c', 'user.name=Sam', '-c', 'user.email=sam@solo-sam.example', ...a], { cwd: repo, encoding: 'utf8' }).trim();
      git('init', '-q', '-b', 'main');
      git('commit', '-q', '--allow-empty', '-m', 'a');
      const a = git('rev-parse', 'HEAD');
      git('commit', '-q', '--allow-empty', '-m', 'b');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
      git('switch', '-q', '-c', 'side', a);
      git('commit', '-q', '--allow-empty', '-m', 'c');
      const side = git('rev-parse', 'HEAD');
      const ok = runStep('on-main', { SHA: a }, repo);
      assert.deepEqual([ok.code, ok.outputs.sha], [0, a]);
      for (const sha of [side, 'f'.repeat(40), `${a.slice(0, 39)}; true`, 'main', '']) {
        const r = runStep('on-main', { SHA: sha }, repo);
        assert.deepEqual([r.code, r.outputs.ok], [1, undefined], JSON.stringify(sha));
      }
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it('plays at most twelve tasks a night, each cluster once, and every cluster within one turn of the days', () => {
    const tasks = (c) => execFileSync('bash', ['-c', `grep -rl 'tier: 2' --include='*.task.ts' test/evals/p${c.slice(1)}-* | wc -l`], { cwd: root, encoding: 'utf8' }).trim() * 1;
    const seen = new Set();
    for (let day = 0; day < 40; day++) {
      const list = JSON.parse(runStep('list', { DAY: String(day) }).outputs.list);
      assert.equal(new Set(list).size, list.length, list.join(' '));
      const total = list.reduce((n, c) => n + tasks(c), 0);
      assert.ok(total > 0 && total <= 12, `day ${day}: ${list.join(' ')} has ${total}`);
      for (const c of list) seen.add(c);
    }
    assert.ok(seen.has('P2') && seen.has('P11') && seen.has('P10'), [...seen].join(' '));
    assert.equal(JSON.parse(runStep('list', { DAY: '0', MAX_NIGHTLY_TASKS: '3' }).outputs.list).length >= 1, true);
  });

  it('ends green when no slot is free, and frees no slot it never claimed', () => {
    for (const job of ['smoke', 'nightly']) {
      const body = wf.split(new RegExp(`\\n {2}${job}:\\n`))[1].split(/\n {2}[a-z-]+:\n/)[0];
      assert.match(body, /echo "leased=false" >> "\$GITHUB_OUTPUT"\n/, `${job} says busy`);
      assert.doesNotMatch(body.split('id: up')[1].split('- name:')[0], /done\n\s+exit 1/, `${job} does not fail when busy`);
      assert.match(body, /if: always\(\) && steps\.up\.outcome != 'skipped' && steps\.up\.outputs\.leased != 'false'/, `${job} frees only a claimed slot`);
    }
  });
});
