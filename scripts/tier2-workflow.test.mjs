// D-0046: tier 2 on main spends nothing until Kyle sets the repository variable TIER2 to `on`, starts only from this
// repository's own deploy of a push to main, and plays only commits on main. These run the workflow's own step
// scripts in bash, so a change to a step is what the test sees.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

/** Runs a step's script as Actions would (bash -e), returning its exit code and the outputs it wrote. */
function runStep(id, env, cwd = root) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tier2-'));
  try {
    const out = path.join(dir, 'out');
    const r = spawnSync('bash', ['-e', '-c', stepRun(id)], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(dir, 'summary'), ...env } });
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
  it('is off unless TIER2 is exactly on, whatever secrets are set', () => {
    const all = { TOKEN_SET: 'true', ACCOUNT_SET: 'true', SUBDOMAIN_SET: 'true' };
    for (const sw of [undefined, '', 'On', 'true', 'on ', 'yes']) {
      const env = sw === undefined ? all : { ...all, SWITCH: sw };
      assert.equal(runStep('check', env).outputs.ok, 'false', `TIER2=${JSON.stringify(sw)}`);
    }
    assert.equal(runStep('check', { ...all, TOKEN_SET: 'false', SWITCH: 'on' }).outputs.ok, 'false', 'on, but a secret is missing');
    assert.equal(runStep('check', { ...all, SWITCH: 'on' }).outputs.ok, 'true');
  });

  it('every job that reads a slot secret waits for the switch', () => {
    const jobs = wf.split(/\n(?= {2}[a-z-]+:\n)/).slice(1);
    const holding = jobs.filter((j) => /secrets\.FLETCH_PREVIEW_CLOUDFLARE_API_TOKEN \}\}/.test(j)).map((j) => /^ {2}([a-z-]+):/.exec(j)[1]);
    assert.deepEqual(holding.sort(), ['nightly', 'smoke']);
    for (const name of holding) {
      const job = jobs.find((j) => j.startsWith(`  ${name}:`));
      assert.match(job, /^ {4}if: >?-?\s*\n?\s*needs\.ready\.outputs\.ok == 'true'/m, `${name} needs the ready job's ok`);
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

  it('lists each cluster once, P2 included though it has two folders', () => {
    const r = runStep('list', {});
    const list = JSON.parse(r.outputs.list);
    assert.equal(new Set(list).size, list.length, list.join(' '));
    assert.equal(list.filter((c) => c === 'P2').length, 1);
    assert.ok(list.includes('P11'));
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
