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
    const all = { TOKEN_SET: 'true', ACCOUNT_SET: 'true', SUBDOMAIN_SET: 'true', ATTEMPT: '1' };
    assert.equal(runStep('check', all).outputs.ok, 'true');
    for (const off of [{ TOKEN_SET: 'false' }, { TOKEN_SET: '' }, { ACCOUNT_SET: 'false' }, { SUBDOMAIN_SET: 'false' }, { ATTEMPT: '2' }, { ATTEMPT: '' }]) {
      assert.equal(runStep('check', { ...all, ...off }).outputs.ok, 'false', JSON.stringify(off));
    }
    // The switch is read from tier 2's own secret, never a literal, a variable or evals.yml's token.
    const check = wf.split('- id: check')[1].split('- id:')[0];
    assert.match(check, /^ {10}TOKEN_SET: \$\{\{ secrets\.FLETCH_TIER2_CLOUDFLARE_API_TOKEN != '' \}\}$/m);
    assert.match(check, /^ {10}ATTEMPT: \$\{\{ github\.run_attempt \}\}$/m, 'a re-run is refused in the first job');
    assert.ok(!/vars\.|FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN/.test(wf), 'nothing else turns it on');
    for (const out of ['ok', 'sha']) assert.match(wf, new RegExp(`^ {6}${out}: \\$\\{\\{ steps\\.on-main\\.outputs\\.${out} \\}\\}$`, 'm'), out);
  });

  it('starts nothing once the day has used its smokes or its nightly, counting by when each run first played, over every attempt and page', () => {
    // A gh over the last two days of runs: `starts[id]` are the lines the jobs --jq gives for that run, one per page
    // (the earliest start of its matching jobs on that page), as --paginate prints them.
    const dir = mkdtempSync(path.join(tmpdir(), 'tier2-gh-'));
    const log = path.join(dir, 'log');
    const gh = (starts, fail = false) =>
      `#!/bin/sh\necho "$*" >> "${log}"\n${fail ? 'exit 1\n' : ''}case "$3" in\n  */workflows/tier2.yml/runs*) printf '%s\\n' ${Object.keys(starts).join(' ')} ;;\n${Object.entries(starts)
        .map(([id, lines]) => `  */runs/${id}/jobs*) ${lines.length ? `printf '%s\\n' ${lines.join(' ')}` : 'true'} ;;`)
        .join('\n')}\nesac\n`;
    const NOW = String(Date.parse('2026-12-14T12:00:00Z') / 1000);
    const run = (kind, starts, fail) => runStep('budget', { KIND: kind, REPO: 'o/r', RUN_ID: '99', GH_TOKEN: 'x', NOW }, root, { gh: gh(starts, fail) });
    const today = (h) => `2026-12-14T${h}:00:00Z`;
    const yesterday = '2026-12-13T23:59:00Z';
    try {
      assert.equal(run('smoke', { 1: [today('01')], 2: [], 3: [today('02')] }).outputs.ok, 'true', 'two smokes so far');
      assert.equal(run('smoke', { 1: [today('01')], 2: [today('02')], 3: [today('03')], 4: [today('04')] }).outputs.ok, 'false', 'four smokes used');
      // A run made yesterday that first played today counts today; one that played yesterday does not.
      const three = { 1: [today('01')], 2: [today('02')], 3: [today('03')] };
      assert.equal(run('smoke', { ...three, 4: [yesterday] }).outputs.ok, 'true', 'played yesterday');
      assert.equal(run('smoke', { ...three, 4: [today('00')] }).outputs.ok, 'false', 'made yesterday, played today');
      // Over pages, the run's earliest start decides its day.
      assert.equal(run('smoke', { ...three, 4: [today('05'), yesterday] }).outputs.ok, 'true', 'first played yesterday');
      assert.equal(run('nightly', {}).outputs.ok, 'true');
      assert.equal(run('nightly', { 5: [today('06')] }).outputs.ok, 'false', 'one nightly a day');
      const failed = run('smoke', {}, true);
      assert.deepEqual([failed.code, failed.outputs.ok], [1, undefined], 'a count that fails spends nothing');
      // The queries the stand-in cannot judge, pinned: two days of runs on every page, every attempt's jobs on every page.
      rmSync(log, { force: true });
      run('smoke', { 7: [] });
      const asked = readFileSync(log, 'utf8').trim().split('\n');
      assert.equal(asked[0], 'api --paginate repos/o/r/actions/workflows/tier2.yml/runs?created=>=2026-12-13&per_page=100 --jq .workflow_runs[] | select(.id != 99) | .id');
      assert.equal(asked[1], 'api --paginate repos/o/r/actions/runs/7/jobs?filter=all&per_page=100 --jq [.jobs[] | select(.name == "smoke" and .conclusion != "skipped" and .started_at != null) | .started_at] | min // empty');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    assert.deepEqual([Number(wfEnv.MAX_SMOKES_PER_DAY), Number(wfEnv.MAX_NIGHTLY_TASKS)], [4, 12]);
    const budget = wf.split('- id: budget')[1].split('- uses:')[0];
    assert.match(budget, /cap=\$MAX_SMOKES_PER_DAY; want='\.name == "smoke"'; else cap=1; want='\(\.name \| startswith\("nightly \("\)\)'/);
    assert.match(wf, /- id: on-main\n {8}if: steps\.budget\.outputs\.ok == 'true'/);
  });

  it('plays only a first attempt, one smoke and one nightly at a time, never cancelling a running one', () => {
    const flat = (j) => wf.split(new RegExp(`\\n {2}${j}:\\n`))[1].split(/\n {2}[a-z-]+:\n/)[0].replace(/\s+/g, ' ');
    /** A job's own `if:`, one line or a folded block, as one line. */
    const ifOf = (j) => {
      const lines = wf.split(new RegExp(`\\n {2}${j}:\\n`))[1].split('\n');
      const at = lines.findIndex((l) => /^ {4}if: /.test(l));
      const head = lines[at].replace(/^ {4}if: /, '');
      if (head !== '>-') return head;
      const body = [];
      for (const l of lines.slice(at + 1)) {
        if (!/^ {6}/.test(l)) break;
        body.push(l.trim());
      }
      return body.join(' ');
    };
    assert.equal(ifOf('smoke'), "needs.ready.outputs.ok == 'true' && github.run_attempt == '1' && (github.event_name == 'workflow_run' || (github.event_name == 'workflow_dispatch' && inputs.mode == 'smoke'))");
    assert.equal(ifOf('clusters'), "needs.ready.outputs.ok == 'true' && github.run_attempt == '1' && (github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && inputs.mode == 'nightly'))");
    assert.equal(ifOf('nightly'), "needs.ready.outputs.ok == 'true' && github.run_attempt == '1' && needs.clusters.result == 'success'");
    assert.match(wf, /^concurrency:\n {2}group: tier2-\$\{\{ \(github\.event_name == 'workflow_run' \|\| inputs\.mode == 'smoke'\) && 'smoke' \|\| 'nightly' \}\}\n {2}cancel-in-progress: false\n/m, 'one group per kind across runs is what keeps two runs from both reading "under the cap"');
    assert.match(flat('nightly'), / max-parallel: 1 /);
  });

  it('keeps the slot token and account out of every job but the two that play, and out of every log', () => {
    const jobs = wf.split(/\n(?= {2}[a-z-]+:\n)/).slice(1);
    const named = (re) => jobs.filter((j) => re.test(j)).map((j) => /^ {2}([a-z-]+):/.exec(j)[1]).sort();
    assert.deepEqual(named(/secrets\.CLOUDFLARE_ACCOUNT_ID \}\}/), ['nightly', 'smoke']);
    assert.deepEqual(named(/issues: write/), ['nightly-report', 'smoke-report']);
    assert.deepEqual(named(/^ {6}actions: read$/m), ['ready']);
    for (const j of ['smoke', 'nightly']) {
      const body = jobs.find((x) => x.startsWith(`  ${j}:`));
      assert.match(body, /--redact-env CLOUDFLARE_API_TOKEN --redact-env CLOUDFLARE_ACCOUNT_ID --redact-env FLETCH_PREVIEW_SUBDOMAIN/, `${j} redacts its quote`);
      assert.match(body, /grep -v '\/login\?setup=' "\$RUNNER_TEMP\/up\.out"/, `${j} keeps the setup link out of its log`);
      assert.doesNotMatch(body, /ref: \$\{\{ github\.sha \}\}/, `${j} plays the commit ready checked`);
    }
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
