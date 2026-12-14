import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as SETTINGS from '../packages/agent/src/http/app/settings.ts';
import { PAGES } from '../packages/agent/src/http/pages.ts';
import { descendants, isolatedEnv, machineLoad, parseArgs, prepareOut, remoteBindings, report, settingsPanes, stepLine, stepRunner, stopTree, UNWALKED_PANES, walkPlan } from './smoke.mjs';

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
    assert.equal(stepLine({ name: 'a', ok: true }), 'PASS a');
    assert.equal(stepLine({ name: 'b', ok: false, detail: '500 GET /app/library' }), 'FAIL b: 500 GET /app/library');
    assert.match(bad.text, /1 of 2 step\(s\) failed/);
    assert.equal(report([{ name: 'a', ok: true }], '.smoke').failed, 0);
  });

  it('takes --keep and --out, and refuses anything else, --slot included', () => {
    assert.deepEqual(parseArgs(['--keep']), { keep: true, out: null });
    assert.match(parseArgs(['--out', 'x']).out, /\/x$/);
    assert.equal(parseArgs(['--out']), null);
    assert.equal(parseArgs(['--out', '--keep']), null, 'a flag is never taken as the folder');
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
    assert.deepEqual(remoteBindings({ r2_buckets: [{ binding: 'B', remote: true }], kv_namespaces: [{ binding: 'K' }] }), ['r2_buckets[0]']);
    // These kinds are always served from the account under wrangler dev, `remote: false` or not.
    for (const kind of ['ai', 'ai_search', 'ai_search_namespaces', 'agent_memory', 'analytics', 'artifacts', 'k2', 'media', 'vpc_services', 'vpc_networks']) assert.deepEqual(remoteBindings({ [kind]: { binding: 'X', remote: false } }), [kind], kind);
    assert.deepEqual(remoteBindings({ env: { staging: { ai: { binding: 'AI' } } } }), ['env.staging.ai']);
    assert.deepEqual(remoteBindings({ vars: { ai: 'a var named ai is not a binding' }, ai_search: [] }), []);
    const { devConfig } = await import('./dev.ts');
    assert.deepEqual(remoteBindings(devConfig(readFileSync(path.join(AGENT, 'wrangler.jsonc'), 'utf8'), { ownerEmail: 'sam@solo-sam.example', remoteAi: false })), []);
  });
});

describe('smoke: a step', () => {
  it('prints its line as it ends, and fails on a thrown error or on anything noted while it ran', async () => {
    const printed = [];
    const r = stepRunner({ print: (l) => printed.push(l), settleMs: 50 });
    await r.step('a', async () => 'fine');
    assert.deepEqual(printed, ['PASS a: fine'], 'printed before the next step starts');
    await r.step('b', async () => {
      r.note('500 GET /app/library');
    });
    await r.step('c', async () => {
      throw new Error('sent to sign-in');
    });
    assert.deepEqual(printed, ['PASS a: fine', 'FAIL b: 500 GET /app/library', 'FAIL c: sent to sign-in']);
    assert.deepEqual(r.steps.map((s) => s.ok), [true, false, false]);
  });

  it('past its limit it fails, and the abandoned step can no longer act in the next one', async () => {
    const calls = [];
    const r = stepRunner({ print: () => {}, settleMs: 300 });
    const page = r.guard({ act: (what) => calls.push(what) });
    let late = null;
    await r.step(
      'slow',
      async () => {
        await new Promise((res) => setTimeout(res, 150));
        try {
          page.act('slow, after its limit');
        } catch (e) {
          late = e.message;
        }
      },
      50,
    );
    await r.step('next', async () => page.act('next'));
    assert.match(r.steps[0].detail, /did not finish in 0.05 s/);
    assert.equal(late, 'the step was abandoned');
    assert.deepEqual(calls, ['next'], "the slow step's work never lands in the next step");
    assert.equal(r.steps[1].ok, true);
  });

  it('an object a guarded call returns (a Locator) is guarded too, so an abandoned step cannot act through it', async () => {
    const calls = [];
    const r = stepRunner({ print: () => {}, settleMs: 300 });
    const page = r.guard({ locator: () => ({ click: (what) => calls.push(what) }) });
    let late = null;
    await r.step(
      'slow',
      async () => {
        const button = page.locator('#go');
        await new Promise((res) => setTimeout(res, 150));
        try {
          button.click('slow, after its limit');
        } catch (e) {
          late = e.message;
        }
      },
      50,
    );
    await r.step('next', async () => page.locator('#go').click('next'));
    assert.equal(late, 'the step was abandoned');
    assert.deepEqual(calls, ['next']);
  });

  it('a step past its limit says how loaded the machine was, and calls a machine busier than its CPUs busy', async () => {
    const r = stepRunner({ print: () => {}, settleMs: 50 });
    await r.step('slow', () => new Promise((res) => setTimeout(res, 200)), 50);
    assert.match(r.steps[0].detail, /did not finish in 0.05 s; machine load \d+\.\d on \d+ CPU\(s\)/);
    assert.equal(machineLoad(1.5, 4), 'machine load 1.5 on 4 CPU(s)');
    assert.match(machineLoad(9.2, 4), /^machine load 9.2 on 4 CPU\(s\); the machine is busy/);
    await r.step('a Playwright wait timed out', async () => {
      throw Object.assign(new Error('locator.click: Timeout 15000ms exceeded'), { name: 'TimeoutError' });
    });
    assert.match(r.steps[1].detail, /Timeout 15000ms exceeded; machine load /);
    await r.step('failed, not late', async () => {
      throw new Error('sent to sign-in');
    });
    assert.doesNotMatch(r.steps[2].detail, /machine load/);
  });

  it('trouble noted between steps fails a line of its own, named for the step before it, never the next step', async () => {
    const printed = [];
    const r = stepRunner({ print: (l) => printed.push(l), settleMs: 50 });
    await r.step('a', async () => 'fine');
    r.note('page error: late');
    await r.step('b', async () => 'fine');
    r.note('console: after the last step');
    r.finish();
    assert.deepEqual(printed, ['PASS a: fine', 'FAIL between steps, after "a": page error: late', 'PASS b: fine', 'FAIL between steps, after "b": console: after the last step']);
  });

  it('a stopped runner runs and records nothing more', async () => {
    const printed = [];
    const r = stepRunner({ print: (l) => printed.push(l) });
    r.stopped = true;
    await r.step('a', async () => 'x');
    assert.deepEqual([printed, r.steps], [[], []]);
  });

  it('a step the run is stopped during is neither printed nor recorded, so it cannot follow the stop line', async () => {
    const printed = [];
    const r = stepRunner({ print: (l) => printed.push(l) });
    await r.step('cut short', async () => {
      r.stopped = true;
      return 'x';
    });
    assert.deepEqual([printed, r.steps], [[], []]);
  });

  it("stops a child's whole tree: its children too when it exits on SIGTERM, and all of them when it ignores it", { timeout: 20_000 }, async () => {
    for (const ignores of [false, true]) {
      // A parent that starts a child of its own (as wrangler starts workerd) and either exits on SIGTERM, leaving the
      // child behind, or ignores it.
      const parent = spawn(process.execPath, ['-e', `const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); console.log(c.pid); process.on('SIGTERM', () => ${ignores ? '{}' : 'process.exit(0)'}); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'ignore'] });
      const kid = Number(await new Promise((res) => parent.stdout.once('data', (d) => res(String(d).trim()))));
      assert.equal(await stopTree(parent, 500), ignores ? 'killed' : 'stopped');
      await until(() => !alive(kid) && !alive(parent.pid), 5000);
    }
  });

  it("finds a process's whole tree from ps, so workerd is stopped with wrangler", () => {
    const table = ' 1 0\n 10 1\n 11 10\n 12 11\n 13 10\n 20 1\n';
    assert.deepEqual(descendants(10, table).sort(), [11, 12, 13]);
    assert.deepEqual(descendants(20, table), []);
  });
});

// The lifecycle: the real scripts/smoke.mjs as a process, its wrangler a fake that records its pid, argv and
// environment and then serves nothing (so the run stays in boot), exits at once, or (`health`) answers every path with
// a blank page and ignores SIGTERM: a Worker that boots, draws nothing, and will not stop when asked.
const work = mkdtempSync(path.join(tmpdir(), 'smoke-life-'));
after(() => rmSync(work, { recursive: true, force: true }));
const FAKE = path.join(work, 'fake-wrangler.mjs');
writeFileSync(
  FAKE,
  `#!/usr/bin/env node
import { renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
const env = Object.keys(process.env).filter((k) => /^(CF_|CLOUDFLARE_)/.test(k));
const at = process.env.FAKE_LOG + '/' + process.pid;
// Written whole, then renamed: a reader never parses half a record.
writeFileSync(at + '.tmp', JSON.stringify({ pid: process.pid, argv: process.argv.slice(2), cwd: process.cwd(), home: process.env.HOME, env }));
renameSync(at + '.tmp', at + '.json');
const mode = process.env.FAKE_MODE;
if (mode === 'exit') process.exit(1);
// The checkout's own faults, in wrangler's words: a build error (wrangler stays up, waiting for a fix), and a Worker
// that throws as workerd loads it (wrangler exits).
if (mode === 'buildfail') console.error('\\x1b[31m✘ [ERROR]\\x1b[0m Build failed with 1 error:\\nsrc/index.ts:1:6: ERROR: Expected ";"');
if (mode === 'crash') {
  console.error('✘ [ERROR] Uncaught Error: boom\\n    at src/index.ts:3:9');
  process.exit(1);
}
if (mode === 'badconfig') {
  console.error('✘ [ERROR] Processing wrangler.smoke.jsonc configuration:\\n\\n    - The field "kv_namespaces" should be an array');
  process.exit(1);
}
if (mode === 'deaf') process.on('SIGTERM', () => {});
const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
if (mode === 'health') {
  process.on('SIGTERM', () => {});
  createServer((req, res) => res.end(req.url === '/health' ? '{"ok":true}' : '<!doctype html><title>blank</title>')).listen(port, '127.0.0.1');
}
// Up, and unhealthy: every /health answers 500.
if (mode === 'unhealthy') createServer((req, res) => ((res.statusCode = 500), res.end('{"ok":false}'))).listen(port, '127.0.0.1');
// One 503, then no answer at all: a machine too busy to serve, which is not the checkout's fault.
let asked = 0;
if (mode === 'once503') createServer((req, res) => asked++ === 0 && ((res.statusCode = 503), res.end())).listen(port, '127.0.0.1');
setInterval(() => {}, 1000);
`,
);
chmodSync(FAKE, 0o755);

// A stand-in for playwright-core (FLETCH_SMOKE_PLAYWRIGHT), so the walk's stop tests run where no Chromium is installed,
// as on CI. Its page goes where it is sent and finds nothing: a wait for an element fails at its timeout, as a real
// page that draws no view does, so a page step takes about 10 s; every other call answers at once with nothing.
const PLAYWRIGHT = path.join(work, 'fake-playwright.mjs');
writeFileSync(
  PLAYWRIGHT,
  `const nothing = (fixed = {}) => new Proxy(fixed, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : async () => undefined) });
// FAKE_FAST: every wait fails at once, so a whole walk takes a second or two.
const wait = (o = {}) => new Promise((_, no) => setTimeout(() => no(new Error('not shown')), process.env.FAKE_FAST ? 0 : (o.timeout ?? 15000)));
const locator = () => nothing({ waitFor: wait, first: () => locator() });
let at = 'about:blank';
const handlers = {};
const page = nothing({ url: () => at, goto: async (u) => void (at = u), on: (ev, cb) => (handlers[ev] ??= []).push(cb), locator, getByText: locator, setDefaultTimeout: () => {}, setDefaultNavigationTimeout: () => {} });
// Closing the browser raises a page error, after the last step: only the walk's final reckoning can report it.
const close = async () => (handlers.pageerror ?? []).forEach((cb) => cb(new Error('late, as the browser closed')));
const ctx = nothing({ newPage: async () => page, newCDPSession: async () => nothing() });
// FAKE_LAUNCH names a file the launch writes and then takes 1.5 s, so a test can stop the run while Chromium starts.
const launching = async () => {
  if (!process.env.FAKE_LAUNCH) return;
  (await import('node:fs')).writeFileSync(process.env.FAKE_LAUNCH, '');
  await new Promise((r) => setTimeout(r, 1500));
};
export const chromium = { launch: async () => (await launching(), nothing({ newContext: async () => ctx, process: () => null, close })) };
`,
);

function run(args, mode, extra = {}) {
  const log = mkdtempSync(path.join(work, 'log-'));
  const env = { ...process.env, ...extra, FLETCH_SMOKE_WRANGLER: FAKE, FAKE_LOG: log, FAKE_MODE: mode, CF_API_TOKEN: 'planted', CLOUDFLARE_API_TOKEN: 'planted' };
  const child = spawn(process.execPath, ['--conditions=development', path.join(ROOT, 'scripts/smoke.mjs'), ...args], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  // The verdict and every stop line are on stdout, so out() is stdout alone: a line moved to stderr fails its test.
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  const done = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, out: () => out, err: () => err })));
  const fakes = () =>
    readdirSync(log)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(path.join(log, f), 'utf8')));
  return { child, done, fakes, text: () => out };
}
/** A lifecycle test that hangs is a failure: a run left waiting on its fake wrangler's boot would take 120 s. */
const LIFE = { timeout: 20_000 };
/** Whether `pid` runs: a zombie (exited, not yet reaped, as where PID 1 reaps nothing) counts as gone. */
const alive = (pid) => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').at(-1)[0] !== 'Z';
  } catch {
    return true;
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
/** A run's last line: once a stop has begun, the stop's own, never a verdict of the walk it cut short. */
const lastLine = (text) => text.trim().split('\n').at(-1);
const VERDICT = /^smoke: (all \d+ steps passed|\d+ of \d+ step\(s\) failed|could not)/m;
const STAND_IN = { FLETCH_SMOKE_PLAYWRIGHT: PLAYWRIGHT };
const STEP = /^(PASS|FAIL) /m;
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

  for (const [mode, says] of [
    ['buildfail', /^smoke: broken: the Worker does not build; its last output:\n.*Build failed with 1 error/m],
    ['crash', /^smoke: broken: the Worker throws as it starts; its last output:\n.*Uncaught Error: boom/m],
    ['badconfig', /^smoke: broken: wrangler refuses this checkout's agent config; its last output:\n.*Processing wrangler.smoke.jsonc configuration/m],
    ['unhealthy', /^smoke: broken: the Worker is up and answers \/health with 500 \(10 times in a row\)/m],
  ]) {
    it(`a checkout whose Worker ${{ buildfail: 'does not build', crash: 'throws as it starts', badconfig: 'has its config refused', unhealthy: 'answers /health unhealthy' }[mode]} exits 1: the product is broken, not the machine`, { timeout: 30_000 }, async () => {
      const r = run(['--out', path.join(work, `out-${mode}`)], mode);
      const { code, out } = await r.done;
      assert.equal(code, 1, out());
      assert.match(out(), says);
      assert.doesNotMatch(out(), /could not/);
      const [fake] = r.fakes();
      await until(() => !alive(fake.pid), 5000);
      assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
    });
  }

  it('one unhealthy answer and then timeouts to the boot limit exits 2: the machine, not the checkout', LIFE, async () => {
    const r = run(['--out', path.join(work, 'out-once503')], 'once503', { FLETCH_SMOKE_BOOT_MS: '4000' });
    const { code, out } = await r.done;
    assert.equal(code, 2, out());
    assert.match(out(), /^smoke: could not start: wrangler dev did not answer \/health ok in 4 s; machine load /m);
    assert.doesNotMatch(out(), /broken/);
  });

  it('a walk ends on its own verdict on stdout, and trouble after its last step fails a line of its own', { timeout: 30_000 }, async () => {
    const r = run(['--out', path.join(work, 'out-fast')], 'health', { ...STAND_IN, FAKE_FAST: '1' });
    const { code, out, err } = await r.done;
    assert.equal(code, 1, out());
    assert.match(out(), /^FAIL between steps, after "sign in again with the passkey": page error: late, as the browser closed/m);
    assert.match(lastLine(out()), /^smoke: \d+ of \d+ step\(s\) failed; captures in /);
    assert.doesNotMatch(err(), /^(smoke:|PASS|FAIL)/m, 'no verdict or step line goes to stderr');
  });

  it('a wrangler that cannot be spawned exits 2, never hangs', LIFE, async () => {
    const child = spawn(process.execPath, ['--conditions=development', path.join(ROOT, 'scripts/smoke.mjs'), '--out', path.join(work, 'out-nobin')], { cwd: ROOT, env: { ...process.env, FLETCH_SMOKE_WRANGLER: path.join(work, 'no-such-wrangler') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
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

  it('a Worker that answers /health and ignores SIGTERM is killed, and the run exits with no browser', { timeout: 30_000 }, async () => {
    // No Chromium (an empty browsers folder): the walk cannot launch, so the run could not run.
    const r = run(['--out', path.join(work, 'out-stubborn')], 'health', { PLAYWRIGHT_BROWSERS_PATH: path.join(work, 'no-browsers') });
    const { code, out } = await r.done;
    assert.equal(code, 2, out());
    assert.match(out(), /could not run: Chromium did not launch/);
    assert.match(out(), /the Worker ignored SIGTERM and was killed/);
    const [fake] = r.fakes();
    await until(() => !alive(fake.pid), 3000);
    assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
  });

  it('SIGTERM during boot, with a Worker that comes up and ignores SIGTERM, exits 143 on the stop line and walks no step', { timeout: 30_000 }, async () => {
    // The boot goes on while the Worker is being stopped: it answers /health, and a walk let begin would print steps.
    const r = run(['--out', path.join(work, 'out-boot-term')], 'health', STAND_IN);
    await until(() => r.fakes().length === 1);
    r.child.kill('SIGTERM');
    const { code, out } = await r.done;
    assert.equal(code, 143, out());
    assert.equal(lastLine(out()), 'smoke: stopped by SIGTERM; the Worker ignored SIGTERM and was killed and its files removed');
    assert.doesNotMatch(out(), VERDICT);
    assert.doesNotMatch(out(), STEP, 'no step runs once the stop has begun');
  });

  it('SIGTERM while Chromium launches exits 143 on the stop line and walks no step', { timeout: 30_000 }, async () => {
    const launch = path.join(work, 'launching');
    const r = run(['--out', path.join(work, 'out-launch-term')], 'health', { ...STAND_IN, FAKE_LAUNCH: launch });
    await until(() => existsSync(launch));
    r.child.kill('SIGTERM');
    const { code, out } = await r.done;
    assert.equal(code, 143, out());
    assert.equal(lastLine(out()), 'smoke: stopped by SIGTERM; the Worker ignored SIGTERM and was killed and its files removed');
    assert.doesNotMatch(out(), STEP, 'no step runs once the stop has begun');
  });

  it('a second signal while the Worker is stopping kills it at once, says so last, and exits on its own signal', LIFE, async () => {
    const r = run(['--out', path.join(work, 'out-twice')], 'deaf');
    await until(() => r.fakes().length === 1);
    r.child.kill('SIGTERM');
    await new Promise((res) => setTimeout(res, 500));
    r.child.kill('SIGINT');
    const started = Date.now();
    const { code, out } = await r.done;
    assert.equal(code, 130, out());
    assert.equal(lastLine(out()), 'smoke: stopped by SIGINT; the Worker was killed at once (a second stop) and its files removed');
    assert.ok(Date.now() - started < 3000, 'the second stop does not wait out the first one');
    const [fake] = r.fakes();
    // Before the first stop's 5 s are up: only the last-resort kill can have stopped it.
    await until(() => !alive(fake.pid), 2000);
    assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
  });

  it('SIGTERM mid-walk exits 143 on the stop line, with no verdict of the steps it cut short', { timeout: 60_000 }, async () => {
    const r = run(['--out', path.join(work, 'out-walk-term')], 'health', STAND_IN);
    await until(() => /^FAIL signed out/m.test(r.text()), 30_000);
    r.child.kill('SIGTERM');
    const { code, out } = await r.done;
    assert.equal(code, 143, out());
    assert.equal(lastLine(out()), 'smoke: stopped by SIGTERM; the Worker ignored SIGTERM and was killed and its files removed');
    assert.doesNotMatch(out(), VERDICT);
    assert.doesNotMatch(out(), /^smoke: stopped: /m, 'a step broken by the stop is not reported as the walk breaking');
  });

  it('a product too slow to walk exits 1 at the run limit, with each finished step printed, the one in flight named, and the stop last', { timeout: 60_000 }, async () => {
    // 20.5 s ends the run a few seconds into a page step, which would finish before a Worker that ignores SIGTERM is
    // killed: the walk's own verdict must not get there first.
    const r = run(['--out', path.join(work, 'out-slow')], 'health', { ...STAND_IN, FLETCH_SMOKE_DEADLINE_MS: '20500' });
    const { code, out } = await r.done;
    assert.equal(code, 1, out());
    assert.match(out(), /^FAIL signed out: \/ sends to sign-in, \/me is 401: landed on \/ /m, 'a step line is printed as it ends');
    assert.match(out(), /^FAIL .*: still running when the run passed its 20.5 s limit; machine load /m);
    assert.match(out(), /^smoke: stopped: the run passed its 20.5 s limit after \d+ step\(s\), \d+ failed/m);
    assert.match(lastLine(out()), /^smoke: stopped: the run passed its 20.5 s limit \(machine load \S+ on \d+ CPU\(s\)[^)]*\); the Worker ignored SIGTERM and was killed and its files removed$/);
    assert.doesNotMatch(out(), VERDICT);
    const [fake] = r.fakes();
    await until(() => !alive(fake.pid), 3000);
    assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
  });

  it('a Worker that never answers /health, or a run limit reached while booting, exits 2: it could not run', LIFE, async () => {
    const boot = run(['--out', path.join(work, 'out-boot')], 'serve', { FLETCH_SMOKE_BOOT_MS: '1500' });
    const b = await boot.done;
    assert.equal(b.code, 2, b.out());
    assert.match(b.out(), /could not start: wrangler dev did not answer \/health ok in 1.5 s; machine load /);
    const late = run(['--out', path.join(work, 'out-late')], 'serve', { FLETCH_SMOKE_DEADLINE_MS: '1500' });
    const l = await late.done;
    assert.equal(l.code, 2, l.out());
    assert.match(lastLine(l.out()), /^smoke: could not run: the run passed its 1.5 s limit \(machine load \S+ on \d+ CPU\(s\)[^)]*\); the Worker is stopped/);
    for (const r of [boot, late]) {
      const [fake] = r.fakes();
      await until(() => !alive(fake.pid), 5000);
      assert.ok(!existsSync(configOf(fake)) && !existsSync(stateOf(fake)));
    }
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
