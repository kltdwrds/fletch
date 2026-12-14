// D-0046's tests of tier 2 on main. The first is the guard: it pins the workflow's text, as checked, by its digest,
// and package.json's `evals` script with no pre or post script beside it. This file is a gate itself
// (scripts/gate-guard.mjs), so a change to either fails here until this file moves too, which gate-guard holds to the
// gate-change label (D-0046).
// The rest run the workflow's own step scripts in bash, as evidence that the checked text spends nothing until Kyle
// sets its token, starts only from this repository's own deploy of a push to main, plays only commits on main and
// counts its daily caps; they are not a claim to catch every edit. What holds and what does not: D-0046.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const wf = readFileSync(path.join(root, '.github/workflows/tier2.yml'), 'utf8');

/** The `run` script of the step with this id in `from` (the workflow, or one job of it), dedented: a block or a line. */
function stepRun(id, from = wf) {
  const lines = from.split('\n');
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
function runStep(id, env, cwd = root, bin = {}, from = wf) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tier2-'));
  try {
    const out = path.join(dir, 'out');
    mkdirSync(path.join(dir, 'bin'));
    for (const [name, body] of Object.entries(bin)) writeFileSync(path.join(dir, 'bin', name), body, { mode: 0o755 });
    const script = `PATH="${path.join(dir, 'bin')}:$PATH"\n${stepRun(id, from)}`;
    const r = spawnSync('bash', ['-e', '-c', script], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(dir, 'summary'), RUNNER_TEMP: dir, ...wfEnv, ...env } });
    let written = '';
    try {
      written = readFileSync(out, 'utf8');
    } catch {}
    return { code: r.status, outputs: Object.fromEntries(written.split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2))), text: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The sha256 of .github/workflows/tier2.yml as its second check read it. An edit to the workflow fails here until
 * this moves in the same pull request, under the gate-change label (D-0046).
 */
const CHECKED_WORKFLOW = 'd37c492eacfc6ddb98a5a624367a3bb36562b020e00b68d5e115e0492f76cf7c';

describe('[F19] tier2 on main (D-0046)', () => {
  it('pins the workflow text that was checked, and package.json\'s evals script with no pre or post script', () => {
    const digest = createHash('sha256').update(readFileSync(path.join(root, '.github/workflows/tier2.yml'))).digest('hex');
    assert.equal(digest, CHECKED_WORKFLOW, 'tier2.yml changed: its limits hold only as checked, so move this pin in the same PR, under the gate-change label (D-0046)');
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts.evals, 'node --conditions=development scripts/evals.ts');
    // pnpm runs a `pre<name>` and `post<name>` script around `pnpm <name>`: none may ride along with an evals call.
    assert.deepEqual(Object.keys(pkg.scripts).filter((k) => /^(pre|post)evals$/.test(k)), []);
  });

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
      `#!/bin/sh\necho "$*" >> "${log}"\n${fail === true ? 'exit 1\n' : ''}case "$3" in\n  */workflows/tier2.yml/runs*) printf '%s\\n' ${Object.keys(starts).join(' ')} ;;\n${Object.entries(starts)
        .map(([id, lines]) => `  */runs/${id}/jobs*) ${fail === 'jobs' ? 'exit 1' : lines.length ? `printf '%s\\n' ${lines.join(' ')}` : 'true'} ;;`)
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
      // The runs list reads, then one run's jobs read fails: that run is not counted as zero.
      const jobsFailed = run('smoke', { 1: [today('01')], 2: [today('02')] }, 'jobs');
      assert.deepEqual([jobsFailed.code, jobsFailed.outputs.ok], [1, undefined], 'a failed jobs read spends nothing');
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

  it('calls the runner only for T-P11-16 in a smoke and the listed clusters at night, and nothing else in the workflow sets what plays or counts', () => {
    // Every run script in the file, a block or one line.
    const lines = wf.split('\n');
    const runs = [];
    for (let i = 0; i < lines.length; i++) {
      const head = /^(\s*)(?:- )?run: (.*)$/.exec(lines[i]);
      if (!head) continue;
      if (head[2] !== '|') {
        runs.push(head[2]);
        continue;
      }
      const body = [];
      for (const l of lines.slice(i + 1)) {
        if (l.trim() && l.search(/\S/) <= head[1].length) break;
        body.push(l.trim());
      }
      runs.push(body.join('\n'));
    }
    // A run that starts the tier-2 runner, outside quoted text (step names, log file names): only these two.
    const unquoted = (r) => r.replace(/'[^'\n]*'|"(?:[^"\\\n]|\\.)*"/g, '');
    const plays = runs.filter((r) => /(?<![\w/.-])evals(?![\w.-])|scripts\/evals/.test(unquoted(r)));
    assert.deepEqual(plays, ['pnpm evals T-P11-16 --results "$RUNNER_TEMP/results" 2>&1 | tee "$RUNNER_TEMP/evals.log"', 'pnpm evals "$CLUSTER" 2>&1 | tee "$RUNNER_TEMP/evals.log"']);
    // The nightly's one call plays its matrix cluster, and the matrix is the clusters job's list, nothing added.
    const nightly = wf.split(/\n {2}nightly:\n/)[1].split(/\n {2}[a-z-]+:\n/)[0];
    assert.match(nightly, /\n {6}matrix:\n {8}cluster: \$\{\{ fromJSON\(needs\.clusters\.outputs\.list\) \}\}\n {4}steps:\n/);
    const run = nightly.split('- name: Run the cluster (pnpm evals)\n')[1].split('\n      - ')[0];
    assert.match(run, /\n {10}CLUSTER: \$\{\{ matrix\.cluster \}\}\n/);
    // Each run counts as the kind it plays, the same expression as its concurrency group.
    const kind = "${{ (github.event_name == 'workflow_run' || inputs.mode == 'smoke') && 'smoke' || 'nightly' }}";
    assert.ok(wf.includes(`\n          KIND: ${kind}\n`) && wf.includes(`\n  group: tier2-${kind}\n`), 'KIND');
    assert.match(wf, /\n {6}- id: budget\n {8}if: steps\.check\.outputs\.ok == 'true'\n/);
    // The caps are set once, at the top; nothing else sets them, the day the budget or the list reads, or a later step's env.
    for (const name of ['MAX_SMOKES_PER_DAY', 'MAX_NIGHTLY_TASKS']) assert.equal(wf.split(`${name}:`).length - 1, 1, name);
    assert.doesNotMatch(wf, /^\s+(NOW|DAY):/m, 'nothing sets the clock the budget and the list read');
    assert.ok(!wf.includes('GITHUB_ENV'), 'no step writes the env of the next');
    assert.equal(wf.split('\n          KIND:').length - 1, 1, 'one KIND');
    // The workflow uses only these actions.
    for (const [, uses] of wf.matchAll(/uses: (\S+)/g)) assert.match(uses, /^(actions\/(checkout|setup-node|cache|upload-artifact|download-artifact)|pnpm\/action-setup)@v\d+$/, uses);
    // The runner plays a cluster's tasks by each task's own cluster and tier fields; the list and the nightly count them
    // with grep over the cluster's folders. Both of the workflow's counting lines must give the runner's count for every
    // cluster, or a night could play more than the list allowed.
    const loaded = JSON.parse(
      execFileSync('node', ['--conditions=development', '--input-type=module', '-e', 'import { loadTasks, taskFiles, TASKS_DIR } from "./scripts/evals.ts"; import { selectTasks } from "./scripts/evals/runner.ts"; const all = await loadTasks(taskFiles(TASKS_DIR)); const cs = [...new Set(all.map((t) => t.cluster))]; console.log(JSON.stringify({ counts: Object.fromEntries(cs.map((c) => [c, selectTasks(all, c).selected.length])), ids: all.map((t) => t.id), smoke: selectTasks(all, "T-P11-16").selected.length }));'], {
        cwd: root,
        encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: process.env.HOME },
      }),
    );
    const runner = loaded.counts;
    // Loaded as this test loads them (PATH and HOME only, no secret): no task id twice, and one task for the smoke. A
    // file that defines tasks differently under a job's environment is not seen here (D-0046, not held).
    assert.equal(loaded.smoke, 1, 'the smoke selects one task');
    assert.deepEqual(loaded.ids.filter((id, i) => loaded.ids.indexOf(id) !== i), [], 'a task id defined twice');
    const listCount = stepRun('list').split('\n').find((l) => l.trim().startsWith('t=$(grep'));
    const hasCount = stepRun('has');
    assert.ok(listCount && hasCount.includes('grep'), 'both counting lines found');
    for (const [c, n] of Object.entries(runner)) {
      const listed = execFileSync('bash', ['-c', `c=${c}\n${listCount.trim()}\necho "$t"`], { cwd: root, encoding: 'utf8' }).trim();
      assert.equal(Number(listed), n, `the list counts ${c}`);
      assert.equal(runStep('has', { CLUSTER: c }).outputs.count, String(n), `the nightly counts ${c}`);
    }
    assert.ok(Object.values(runner).reduce((a, b) => a + b, 0) > 50, JSON.stringify(runner));
  });

  it('leases for at least the job\'s time, and a deploy that fails for any reason but a busy pool fails its job', () => {
    for (const job of ['smoke', 'nightly']) {
      const body = wf.split(new RegExp(`\\n {2}${job}:\\n`))[1].split(/\n {2}[a-z-]+:\n/)[0];
      const hours = Number(/\n {10}TTL: (\d+)\n/.exec(body)[1]);
      const minutes = Number(/\n {4}timeout-minutes: (\d+)\n/.exec(body)[1]);
      assert.ok(hours * 60 >= minutes, `${job}: a ${hours} h lease outlives its ${minutes} min job`);
      // `up` against a stand-in pnpm: deployed, broken, then a pool that stays busy.
      const pnpm = (code, said) => `#!/bin/sh\necho '${said}'\necho 'open https://x/login?setup=SECRET'\nexit ${code}\n`;
      const up = (code, said) => runStep('up', { WAITS: '2', CLUSTER: 'P1' }, root, { pnpm: pnpm(code, said), sleep: '#!/bin/sh\nexit 0\n' }, body);
      const ok = up(0, 'deployed');
      assert.deepEqual([ok.code, ok.outputs.leased], [0, 'true'], `${job} leased`);
      assert.ok(ok.text.includes('deployed') && !ok.text.includes('SECRET'), `${job} logs without the setup link`);
      const broken = up(1, 'error: the upload was refused');
      assert.deepEqual([broken.code, broken.outputs.leased], [1, undefined], `${job} fails on a real failure`);
      const busy = up(1, 'preview: no slot is free');
      assert.deepEqual([busy.code, busy.outputs.leased], [0, 'false'], `${job} is busy, not broken`);
    }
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
