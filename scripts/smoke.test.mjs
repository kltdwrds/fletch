import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PAGES } from '../packages/agent/src/http/pages.ts';
import * as SETTINGS from '../packages/agent/src/http/app/settings.ts';
import { isolatedEnv, parseArgs, prepareOut, remoteBindings, report, settingsPanes, UNWALKED_PANES, walkPlan } from './smoke.mjs';

// `pnpm smoke`'s plan, verdict and lifecycle. The walk itself needs a Worker and a browser, so it is proven by running
// it (docs/runbooks/smoke.md); these hold which pages it visits, whether it passes, and that every way out of a run
// stops its Worker and removes its files, against a fake wrangler (FLETCH_SMOKE_WRANGLER).
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGENT = path.join(ROOT, 'packages/agent');
const CHAT = '6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f';
const PANES = settingsPanes(SETTINGS);

describe('smoke: the walk plan', () => {
  it('visits every page row of PAGES but a Library collection, so a new page is walked without editing the smoke', () => {
    const views = new Set(walkPlan(PAGES, CHAT, PANES).map((p) => p.view));
    for (const row of PAGES.filter((r) => !r.segments)) assert.ok(views.has(row.view), `${row.name} (${row.view}) is not walked`);
    assert.ok(!walkPlan(PAGES, CHAT, PANES).some((p) => p.path.startsWith('/library/')), 'a collection row names a file this deploy does not hold');
  });

  it('a chat row is the open chat, and with none it is left out rather than walked at the example id', () => {
    assert.ok(walkPlan(PAGES, CHAT, PANES).some((p) => p.path === `/chats/${CHAT}` && p.view === 'chat'));
    const without = walkPlan(PAGES, null, PANES);
    assert.ok(!without.some((p) => /^\/chats\/[0-9a-f-]{36}$/.test(p.path)));
    assert.ok(without.some((p) => p.path === '/chats/new'));
  });

  it("walks every pane Settings draws but the ones a solo deploy cannot open, each at an address the settings row answers", () => {
    const settings = PAGES.find((r) => r.name === 'settings');
    const walked = PANES.map((p) => p.pane);
    for (const pane of [...SETTINGS.SETTINGS_PANES, ...Object.keys(SETTINGS.NESTED_PANES)]) assert.ok(walked.includes(pane) !== UNWALKED_PANES.includes(pane), `${pane} is ${walked.includes(pane) ? 'walked and' : 'neither walked nor'} listed as unwalked`);
    for (const p of PANES) assert.match(p.path, new RegExp(settings.pattern));
    assert.ok(PANES.some((p) => p.path === '/settings/general/loops'), 'a nested pane sits under its parent');
    const names = walkPlan(PAGES, CHAT, PANES).map((p) => p.capture);
    assert.equal(new Set(names).size, names.length);
  });
});

describe('smoke: the verdict and the arguments', () => {
  it('one failed step fails the run and names it; all passed says so', () => {
    const bad = report([{ name: 'a', ok: true }, { name: 'b', ok: false, detail: '500 GET /app/library' }], '.smoke');
    assert.equal(bad.failed, 1);
    assert.match(bad.text, /^PASS a$/m);
    assert.match(bad.text, /^FAIL b: 500 GET \/app\/library$/m);
    assert.match(bad.text, /1 of 2 step\(s\) failed/);
    assert.equal(report([{ name: 'a', ok: true }], '.smoke').failed, 0);
  });

  it('takes --keep and --out, and refuses anything else, --slot included', () => {
    assert.deepEqual(parseArgs(['--keep']), { keep: true, out: null });
    assert.match(parseArgs(['--out', 'x']).out, /\/x$/);
    assert.equal(parseArgs(['--out']), null);
    assert.equal(parseArgs(['--slot']), null);
  });

  it('--out takes a new or empty folder and refuses one holding anything, deleting nothing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'smoke-out-'));
    try {
      assert.equal(prepareOut(path.join(dir, 'new')), true);
      assert.equal(prepareOut(path.join(dir, 'new')), false, 'an empty folder is taken');
      writeFileSync(path.join(dir, 'mine.png'), 'x');
      assert.throws(() => prepareOut(dir), /not empty/);
      assert.equal(readFileSync(path.join(dir, 'mine.png'), 'utf8'), 'x');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('smoke: it reaches no account', () => {
  it('the Worker gets no Cloudflare variable by either name, and a home of its own', () => {
    const env = isolatedEnv({ PATH: '/bin', HOME: '/home/me', CLOUDFLARE_API_TOKEN: 't', CF_API_TOKEN: 't', CF_ACCOUNT_ID: 'a', CLOUDFLARE_ACCOUNT_ID: 'a' }, '/tmp/run/home');
    assert.deepEqual(Object.keys(env).filter((k) => /^(CF_|CLOUDFLARE_)/.test(k)), []);
    assert.equal(env.HOME, '/tmp/run/home');
    assert.equal(env.XDG_CONFIG_HOME, '/tmp/run/home/.config');
    assert.equal(env.PATH, '/bin');
  });

  it('finds a remote binding anywhere in a config, and none in the agent config the smoke derives', async () => {
    assert.deepEqual(remoteBindings({ r2_buckets: [{ binding: 'B', remote: true }], ai: { binding: 'AI', remote: false } }), ['r2_buckets[0]']);
    const { devConfig } = await import('./dev.ts');
    assert.deepEqual(remoteBindings(devConfig(readFileSync(path.join(AGENT, 'wrangler.jsonc'), 'utf8'), { ownerEmail: 'sam@solo-sam.example', remoteAi: false })), []);
  });
});

// The lifecycle: the real scripts/smoke.mjs as a process, its wrangler a fake that records its pid, argv and
// environment and then either serves nothing (so the run stays in boot) or exits at once.
const work = mkdtempSync(path.join(tmpdir(), 'smoke-life-'));
after(() => rmSync(work, { recursive: true, force: true }));
const FAKE = path.join(work, 'fake-wrangler.mjs');
writeFileSync(
  FAKE,
  `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
const env = Object.keys(process.env).filter((k) => /^(CF_|CLOUDFLARE_)/.test(k));
writeFileSync(process.env.FAKE_LOG + '/' + process.pid + '.json', JSON.stringify({ pid: process.pid, argv: process.argv.slice(2), cwd: process.cwd(), home: process.env.HOME, env }));
if (process.env.FAKE_MODE === 'exit') process.exit(1);
setInterval(() => {}, 1000);
`,
);
chmodSync(FAKE, 0o755);

function run(args, mode) {
  const log = mkdtempSync(path.join(work, 'log-'));
  const env = { ...process.env, FLETCH_SMOKE_WRANGLER: FAKE, FAKE_LOG: log, FAKE_MODE: mode, CF_API_TOKEN: 'planted', CLOUDFLARE_API_TOKEN: 'planted' };
  const child = spawn(process.execPath, ['--conditions=development', path.join(ROOT, 'scripts/smoke.mjs'), ...args], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const done = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, out: () => out })));
  const fakes = () => readdirSync(log).map((f) => JSON.parse(readFileSync(path.join(log, f), 'utf8')));
  return { child, done, fakes };
}
/** A lifecycle test that hangs is a failure: a run left waiting on its fake wrangler's boot would take 120 s. */
const LIFE = { timeout: 20_000 };
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function until(cond, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail('timed out waiting');
}
const stateOf = (fake) => path.dirname(fake.argv[fake.argv.indexOf('--persist-to') + 1]);
const configOf = (fake) => path.join(fake.cwd, fake.argv[fake.argv.indexOf('-c') + 1]);

describe('smoke: every way out stops the Worker and removes its files', () => {
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    it(`${sig} during boot exits 128 + the signal, stops wrangler, and removes the config, state and empty captures folder`, LIFE, async () => {
      const out = path.join(work, `out-${sig}`);
      const r = run(['--out', out], 'serve');
      await until(() => r.fakes().length === 1);
      const [fake] = r.fakes();
      assert.ok(existsSync(configOf(fake)) && existsSync(stateOf(fake)));
      r.child.kill(sig);
      const { code, out: text } = await r.done;
      assert.equal(code, 128 + { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 }[sig], text());
      await until(() => !alive(fake.pid), 5000);
      assert.ok(!existsSync(configOf(fake)), 'the config is removed');
      assert.ok(!existsSync(stateOf(fake)), 'the state directory is removed');
      assert.ok(!existsSync(out), 'the captures folder it made, still empty, is removed');
    });
  }

  it('a wrangler that exits exits 2 naming it, with the config and state removed', LIFE, async () => {
    const r = run(['--out', path.join(work, 'out-exit')], 'exit');
    const { code, out } = await r.done;
    assert.equal(code, 2, out());
    assert.match(out(), /could not start: wrangler dev exited 1/);
    const [fake] = r.fakes();
    assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
  });

  it('a wrangler that cannot be spawned exits 2, never hangs', LIFE, async () => {
    const child = spawn(process.execPath, ['--conditions=development', path.join(ROOT, 'scripts/smoke.mjs'), '--out', path.join(work, 'out-nobin')], { cwd: ROOT, env: { ...process.env, FLETCH_SMOKE_WRANGLER: path.join(work, 'no-such-wrangler') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stderr.on('data', (d) => (out += d));
    const code = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(code, 2, out);
    assert.match(out, /wrangler did not start/);
  });

  it('two runs on one checkout write their own configs and states, and the Worker holds no credential and no shared home', LIFE, async () => {
    const a = run(['--out', path.join(work, 'out-a')], 'serve');
    const b = run(['--out', path.join(work, 'out-b')], 'serve');
    await until(() => a.fakes().length === 1 && b.fakes().length === 1);
    const [fa] = a.fakes();
    const [fb] = b.fakes();
    assert.notEqual(configOf(fa), configOf(fb));
    assert.notEqual(stateOf(fa), stateOf(fb));
    assert.deepEqual([fa.env, fb.env], [[], []], 'CF_ and CLOUDFLARE_ variables were planted and must not reach wrangler');
    assert.ok(fa.home.startsWith(stateOf(fa)) && fa.home !== process.env.HOME);
    a.child.kill('SIGTERM');
    b.child.kill('SIGTERM');
    await Promise.all([a.done, b.done]);
  });

  it('--out holding a file exits 2 before booting anything, and leaves the file', LIFE, async () => {
    const out = path.join(work, 'out-full');
    mkdirSync(out);
    writeFileSync(path.join(out, 'keep.png'), 'x');
    const r = run(['--out', out], 'serve');
    const { code, out: text } = await r.done;
    assert.equal(code, 2, text());
    assert.deepEqual(r.fakes(), [], 'no wrangler was started');
    assert.equal(readFileSync(path.join(out, 'keep.png'), 'utf8'), 'x');
  });
});
