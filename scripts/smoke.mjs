#!/usr/bin/env node
// `pnpm smoke`: proves the signed-in product works on this checkout before a pull request, with no credential. It boots
// the agent Worker under `wrangler dev` (as `pnpm dev` does, scripts/dev.ts) on a free port, with its own config file,
// state directory, wrangler home, MASTER_KEY and SETUP_TOKEN, so it never touches your own `pnpm dev`, another smoke
// on the same checkout, or a Cloudflare login. Then, in headless Chromium with a virtual passkey, it walks what works
// without the model:
//   signed out    `/` sends to sign-in, `/me` is a JSON 401;
//   first passkey the setup link registers it and shows the recovery code once, then the app opens;
//   reads         `/me` is the owner; the chat list, the Library, memory (`/app/profile`), Activity, jobs, approvals
//                 and shares answer ok;
//   pages         every page row of `PAGES` (packages/agent/src/http/pages.ts) and every Settings pane a solo deploy
//                 can open (packages/agent/src/http/app/settings.ts), at 1280 and 390 px: the view or pane is shown
//                 with its title, the network settles, and no page error, console error or failed app request;
//   files         a text file attached through the composer's upload route and read back by its signed link;
//   chat          a message with the model off ends its turn `turn_failed` with a code, and the page says so;
//   sign out, in  Log out returns to sign-in and `/me` is 401; the passkey signs in again.
// The deploy is fresh: the Library and the chats are only ever seen empty, and nothing here proves the model.
// It prints each step's line as the step ends and exits 0 when all pass; 1 when this checkout is broken: a step failed
// (with a capture of the page), the run passed its time limit once the walk had begun (a product too slow or stuck to
// walk), or the Worker does not build, has its config refused, throws as it starts or answers /health unhealthy ten
// times in a row; 2 when this machine could not
// run it (no answer from wrangler, no browser, a refused --out, or the limit during boot); 128 + the signal when
// stopped. A line for a limit passed names the machine's load, so a busy machine is not read as the product. Each of
// those exits stops the Worker (SIGTERM, then SIGKILL to wrangler and its workerd after 5 s) and removes its files;
// only a SIGKILL of this process itself leaves them.
//
//   pnpm smoke [--out dir] [--keep]   captures in .smoke/<run id>/ (git-ignored), or in --out, which must be new or
//                                     empty: nothing is ever deleted there. --keep leaves the Worker's state directory.
//
// The browser is playwright-core's Chromium (AGENTS.md, gotcha 5): `pnpm exec playwright-core install --with-deps
// chromium`. For the tests only: FLETCH_SMOKE_WRANGLER names another wrangler binary, FLETCH_SMOKE_PLAYWRIGHT a
// stand-in for playwright-core, and FLETCH_SMOKE_DEADLINE_MS and FLETCH_SMOKE_BOOT_MS shorten the limits.
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { constants, cpus, loadavg, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGENT = path.join(ROOT, 'packages/agent');
export const WIDTHS = [1280, 390];
/** The reads a signed-in owner makes on any deploy, each answering `ok: true`. */
export const READS = ['/app/chats', '/app/library', '/app/profile', '/app/activity', '/app/jobs', '/app/approvals', '/app/shares'];
const limit = (name, ms) => Number(process.env[name]) || ms;
/** The whole run's limit (a clean run takes about 35 s): past it the run stops, never hangs. */
export const DEADLINE_MS = limit('FLETCH_SMOKE_DEADLINE_MS', 5 * 60_000);
const BOOT_MS = limit('FLETCH_SMOKE_BOOT_MS', 120_000);
/** A step's limit: past it the step fails and is abandoned. The chat step waits for a turn, so it has longer. */
export const STEP_MS = 60_000;
const CHAT_STEP_MS = 90_000;
/** How long a stopped Worker gets to exit on SIGTERM before wrangler and its children are killed. */
export const STOP_MS = 5_000;
const FETCH_MS = 15_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Nested Settings panes a fresh solo deploy cannot open: a connector's needs a connector, Company a company deploy. */
export const UNWALKED_PANES = ['connector', 'company'];

/** Settings' panes as addresses: each nav pane, and each pane nested under one but those UNWALKED_PANES names. */
export function settingsPanes({ SETTINGS_PANES, NESTED_PANES }) {
  return [
    ...SETTINGS_PANES.map((pane) => ({ pane, path: `/settings/${pane}` })),
    ...Object.entries(NESTED_PANES)
      .filter(([pane]) => !UNWALKED_PANES.includes(pane))
      .map(([pane, under]) => ({ pane, path: `/settings/${under}/${pane}` })),
  ];
}

/**
 * The addresses to walk, from the page rows: each row's example, with a chat row on the owner's open chat and a Library
 * collection row left out (its example names a file this deploy does not hold), and Settings bare and as each pane.
 */
export function walkPlan(pages, chatId, panes) {
  const out = [];
  for (const row of pages) {
    if (row.segments) continue;
    if (row.name === 'settings') {
      out.push({ path: '/settings', view: 'settings', pane: null, capture: 'settings' });
      for (const p of panes) out.push({ path: p.path, view: 'settings', pane: p.pane, capture: `settings ${p.pane}` });
    } else if (row.name === 'chat') {
      if (chatId) out.push({ path: `/chats/${chatId}`, view: 'chat', capture: 'chat open' });
    } else out.push({ path: row.example, view: row.view, capture: row.name });
  }
  return out;
}

/** A step's line, printed as the step ends. */
export const stepLine = (s) => `${s.ok ? 'PASS' : 'FAIL'} ${s.name}${s.detail ? `: ${s.detail}` : ''}`;

/** The last line and the verdict: `{ text, failed }`. */
export function report(steps, out) {
  const failed = steps.filter((s) => !s.ok).length;
  return { text: failed ? `smoke: ${failed} of ${steps.length} step(s) failed; captures in ${out}` : `smoke: all ${steps.length} steps passed; captures in ${out}`, failed };
}

export function parseArgs(argv) {
  const o = { keep: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keep') o.keep = true;
    else if (a === '--out' && argv[i + 1] && !argv[i + 1].startsWith('--')) o.out = path.resolve(argv[++i]);
    else return null;
  }
  return o;
}

/** Makes the captures folder: a new one, or an empty one. A folder holding anything is refused, never emptied. */
export function prepareOut(dir) {
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`--out ${dir} is not empty; give a new or empty folder (nothing there is deleted)`);
  const made = !existsSync(dir);
  mkdirSync(dir, { recursive: true });
  return made;
}

/**
 * The Worker's environment: no Cloudflare credential by either name (wrangler reads CF_* as well as CLOUDFLARE_*), and
 * a home of its own, so no `wrangler login` session is in reach either.
 */
export function isolatedEnv(env, home) {
  const out = { ...env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), WRANGLER_BUILD_CONDITIONS: 'development', WRANGLER_SEND_METRICS: 'false' };
  for (const k of Object.keys(out)) if (/^(CLOUDFLARE_|CF_)/.test(k)) delete out[k];
  return out;
}

/**
 * The config keys of bindings wrangler dev always serves from the account, `remote: true` or not: the kinds its
 * `getBindingLocalSupport` says will never have a local simulator (wrangler 4.149.0), by the key that declares them.
 */
export const REMOTE_KINDS = /^(ai|ai_search|ai_search_namespaces|agent_memory|analytics|artifacts|k2|media|vpc_.+)$/;

/**
 * Where a config asks for a remote resource, as dotted paths; none may: `remote: true` anywhere, and a binding of a
 * kind wrangler dev serves remotely (REMOTE_KINDS) at the top or in an `env` block.
 */
export function remoteBindings(value, at = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => remoteBindings(v, `${at}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  const bindingLevel = at === '' || /^env\.[^.]+$/.test(at);
  return Object.entries(value).flatMap(([k, v]) => {
    const here = at ? `${at}.${k}` : k;
    if (k === 'remote' && v === true) return [at || '(top)'];
    if (bindingLevel && REMOTE_KINDS.test(k) && v != null && !(Array.isArray(v) && v.length === 0)) return [here];
    return remoteBindings(v, here);
  });
}

/** `p`, or a rejection naming `what` after `ms` (its `late` is true, as for Playwright's own TimeoutError). */
function within(ms, p, what) {
  let timer;
  return Promise.race([p, new Promise((_, reject) => (timer = setTimeout(() => reject(Object.assign(new Error(`${what} did not finish in ${ms / 1000} s`), { late: true })), ms)))]).finally(() => clearTimeout(timer));
}

/**
 * The machine's load, said beside a limit that was passed: a step or a run that is late on a machine busier than its
 * CPUs can carry (another agent's tests beside it) may be the machine, not the product, and the line says so.
 */
export function machineLoad(load = loadavg()[0], n = cpus().length) {
  return `machine load ${load.toFixed(1)} on ${n} CPU(s)${load > n ? '; the machine is busy, so rerun when it is quieter before reading this as the product' : ''}`;
}

/**
 * Runs the walk's steps one at a time: `step(name, fn, ms)` records `{ name, ok, detail }` and prints its line at once.
 * A step fails on a thrown error, on anything `note`d while it ran, or on passing `ms`. A step past its limit is
 * abandoned: each call it makes on a `guard`ed object, or on an object one returned (a Locator), after that throws, and
 * the runner waits (up to `settleMs`) for the call it had in flight, so nothing it does lands in the next step. Anything
 * `note`d between steps fails a line of its own, named for the step before it, when the next step starts or `finish`
 * is called: it is neither dropped nor blamed on the next step.
 */
export function stepRunner({ print = (l) => console.log(l), shot = async () => {}, where = () => '', settleMs = 25_000 } = {}) {
  const als = new AsyncLocalStorage();
  let live = null;
  let trouble = [];
  let between = [];
  let last = null;
  const record = (s) => {
    if (r.stopped) return;
    r.steps.push(s);
    print(stepLine(s));
  };
  const guard = (target) =>
    new Proxy(target, {
      get(t, k) {
        const v = Reflect.get(t, k);
        if (typeof v !== 'function') return v;
        return (...a) => {
          const owner = als.getStore();
          if (owner && owner !== live) throw new Error('the step was abandoned');
          const out = v.apply(t, a);
          // A Locator, a frame or a handle a call returns is guarded too; a promise or a plain value is not.
          return out && typeof out === 'object' && typeof out.then !== 'function' ? guard(out) : out;
        };
      },
    });
  const r = {
    steps: [],
    current: null,
    stopped: false,
    note: (msg) => (r.current === null ? between : trouble).push(msg),
    guard,
    /** Records what was noted since the last step ended, if anything, as a failed line of its own. */
    finish() {
      if (!between.length) return;
      const s = { name: `between steps, after "${last ?? 'the start'}"`, ok: false, detail: between.slice(0, 3).join('; ') };
      between = [];
      record(s);
    },
    async step(name, fn, ms = STEP_MS) {
      if (r.stopped) return;
      r.finish();
      trouble = [];
      r.current = name;
      const token = {};
      live = token;
      const p = als.run(token, fn);
      let s;
      try {
        const detail = await within(ms, p, 'the step');
        if (trouble.length) throw new Error(trouble.slice(0, 3).join('; '));
        s = { name, ok: true, detail };
      } catch (e) {
        live = null;
        await Promise.race([p.catch(() => {}), sleep(settleMs)]);
        await shot(`FAIL ${name}`);
        s = { name, ok: false, detail: `${e.message.split('\n')[0].slice(0, 300)}${where()}${e.late || e.name === 'TimeoutError' ? `; ${machineLoad()}` : ''}` };
      }
      live = null;
      r.current = null;
      last = name;
      record(s);
    },
  };
  return r;
}

/** `pid`'s descendants, from a `ps -A -o pid=,ppid=` table: wrangler's workerd and whatever it started. */
export function descendants(pid, table) {
  const kids = new Map();
  for (const line of table.split('\n')) {
    const [c, p] = line.trim().split(/\s+/).map(Number);
    if (c && p) kids.set(p, [...(kids.get(p) ?? []), c]);
  }
  const out = [];
  for (let todo = [pid]; todo.length; ) {
    for (const c of kids.get(todo.shift()) ?? []) {
      out.push(c);
      todo.push(c);
    }
  }
  return out;
}
const psTable = () => {
  try {
    return execFileSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' });
  } catch {
    return '';
  }
};
const kill = (pids, sig) => {
  for (const pid of pids) {
    try {
      process.kill(pid, sig);
    } catch {}
  }
};
const exited = (child) => child.exitCode !== null || child.signalCode !== null;

/**
 * Stops a child and everything it started: SIGTERM, up to `ms` to exit, then SIGKILL to it and to any descendant still
 * there. Its pipes are closed after, so they hold nothing open. Returns 'stopped' or 'killed' (it ignored SIGTERM).
 */
export async function stopTree(child, ms = STOP_MS) {
  const tree = descendants(child.pid, psTable());
  let how = 'stopped';
  if (!exited(child)) {
    child.kill('SIGTERM');
    for (const end = Date.now() + ms; !exited(child) && Date.now() < end; ) await sleep(100);
    if (!exited(child)) how = 'killed';
  }
  kill(how === 'killed' ? [child.pid, ...tree] : tree, 'SIGKILL');
  for (const end = Date.now() + 2000; !exited(child) && Date.now() < end; ) await sleep(50);
  child.stdout?.destroy();
  child.stderr?.destroy();
  return how;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

// What the run must undo however it ends: a finished walk, an error, its time limit, or a signal. Each undo is
// synchronous, so the `exit` handler runs them too; the Worker is stopped before them (stopWorker), and the undo for it
// is the last resort, a SIGKILL to its whole tree.
const undo = [];
let undone = false;
function cleanup() {
  if (undone) return;
  undone = true;
  for (const f of undo.reverse()) {
    try {
      f();
    } catch {}
  }
}

/** The Worker's wrangler process, once spawned, and the walk's step runner, once the walk begins. */
let worker = null;
let walking = null;
/**
 * Stops the Worker if one was started: 'stopped', 'killed' (it ignored SIGTERM) or 'none'. Once: a second caller waits
 * on the same stop, so how it stopped is told the same way to both.
 */
let stopping = null;
const stopWorker = () => (stopping ??= worker ? stopTree(worker) : Promise.resolve('none'));
/** A failure of this checkout, not of the machine: the run exits 1, as for a failed step. */
const broken = (message) => Object.assign(new Error(message), { broken: true });
/** wrangler's output without colour, so its words can be read. */
const words = (log) => log.join('').replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
/** How many /health answers that are not ok, in a row, say the Worker is up and unhealthy. */
const UNHEALTHY_ANSWERS = 10;
const stoppedWords = { stopped: 'the Worker is stopped', killed: 'the Worker ignored SIGTERM and was killed', none: 'no Worker was started' };

/** `wrangler dev` on this run's own config, state and home, with no credential: `{ origin, setup }`. */
async function bootLocal({ runId, keep }) {
  let config;
  try {
    const { devConfig } = await import('./dev.ts');
    config = devConfig(readFileSync(path.join(AGENT, 'wrangler.jsonc'), 'utf8'), { ownerEmail: 'sam@solo-sam.example', remoteAi: false });
  } catch (e) {
    throw broken(`this checkout's agent config does not load (${e.message.split('\n')[0]})`);
  }
  const remote = remoteBindings(config);
  if (remote.length) throw broken(`this checkout's agent config asks for remote resources at ${remote.join(', ')}; the smoke reaches no account`);
  const state = path.join(tmpdir(), `fletch-smoke-${runId}`);
  mkdirSync(path.join(state, 'home'), { recursive: true });
  undo.push(() => keep || rmSync(state, { recursive: true, force: true }));
  const configName = `wrangler.smoke-${runId}.jsonc`;
  writeFileSync(path.join(AGENT, configName), `${JSON.stringify({ ...config, name: 'fletch-smoke' }, null, 2)}\n`);
  undo.push(() => rmSync(path.join(AGENT, configName), { force: true }));
  const setup = randomBytes(32).toString('base64url');
  const vars = path.join(state, 'smoke.vars');
  writeFileSync(vars, `MASTER_KEY=${randomBytes(32).toString('base64url')}\nSETUP_TOKEN=${setup}\n`, { mode: 0o600 });
  const port = await freePort();
  // A stop that began before the spawn: no Worker is started, so none can outlive the run.
  if (halted) throw new Error('the run was stopped before the Worker started');
  const bin = process.env.FLETCH_SMOKE_WRANGLER || path.join(ROOT, 'node_modules', '.bin', 'wrangler');
  const log = [];
  let failedToStart = null;
  // Not detached: a harness that stops this run's process group stops the Worker too, and wrangler stops workerd.
  const child = spawn(bin, ['dev', '-c', configName, '--env-file', vars, '--port', String(port), '--persist-to', path.join(state, 'state'), '--ip', '127.0.0.1'], { cwd: AGENT, env: isolatedEnv(process.env, path.join(state, 'home')), stdio: ['ignore', 'pipe', 'pipe'] });
  let closed = false;
  child.on('error', (e) => (failedToStart = e));
  child.on('close', () => (closed = true));
  worker = child;
  undo.push(() => exited(child) || kill([child.pid, ...descendants(child.pid, psTable())], 'SIGKILL'));
  for (const s of [child.stdout, child.stderr]) s?.on('data', (d) => log.push(String(d)));
  const origin = `http://localhost:${port}`;
  const until = Date.now() + BOOT_MS;
  const tail = () => `; its last output:\n${words(log).split('\n').slice(-15).join('\n')}`;
  // The checkout's own faults, read from wrangler's words: a build error (wrangler stays up, waiting for a fix), a config
  // wrangler refuses, and an exception the Worker throws as workerd loads it. Anything else that keeps the Worker from
  // answering is the machine's.
  const fault = () => {
    const w = words(log);
    if (/Build failed with \d+ error/.test(w)) return 'the Worker does not build';
    if (/\[ERROR\] Processing \S+ configuration/.test(w)) return "wrangler refuses this checkout's agent config";
    if (/Uncaught \w*/.test(w)) return 'the Worker throws as it starts';
    return null;
  };
  // Only answers that are not ok, in a row, say the Worker is unhealthy: a timeout between them is the machine's symptom,
  // so it starts the count again, and a boot that ends on timeouts could not run.
  let unhealthy = 0;
  while (Date.now() < until && !failedToStart && child.exitCode === null && !halted) {
    if (fault()) break;
    const status = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.status, () => null);
    if (status !== null && status >= 200 && status < 300) return { origin, setup };
    unhealthy = status === null ? 0 : unhealthy + 1;
    if (unhealthy >= UNHEALTHY_ANSWERS) throw broken(`the Worker is up and answers /health with ${status} (${unhealthy} times in a row)${tail()}`);
    await sleep(1000);
  }
  if (halted) throw new Error('the run was stopped while the Worker booted');
  // wrangler exited: its last words may still be in its pipes, and they say whose fault it was.
  for (const end = Date.now() + 2000; child.exitCode !== null && !closed && Date.now() < end; ) await sleep(50);
  if (fault()) throw broken(`${fault()}${tail()}`);
  const why = failedToStart ? `wrangler did not start (${failedToStart.message})` : child.exitCode !== null ? `wrangler dev exited ${child.exitCode}` : `wrangler dev did not answer /health ok in ${BOOT_MS / 1000} s; ${machineLoad()}`;
  throw new Error(`${why}${tail()}`);
}

/** The walk, over the local Worker. */
async function walk({ origin, out, setup }) {
  // FLETCH_SMOKE_PLAYWRIGHT names a stand-in for playwright-core, so the stop tests run where no Chromium is installed.
  const { chromium } = await import(process.env.FLETCH_SMOKE_PLAYWRIGHT ? pathToFileURL(process.env.FLETCH_SMOKE_PLAYWRIGHT).href : 'playwright-core');
  let PAGES;
  let settings;
  try {
    ({ PAGES } = await import('../packages/agent/src/http/pages.ts'));
    settings = await import('../packages/agent/src/http/app/settings.ts');
  } catch (e) {
    throw broken(`this checkout's page list does not load (${e.message.split('\n')[0]})`);
  }
  const TITLE = { ...settings.PANE_TITLE, ...settings.NESTED_TITLE };
  const browser = await chromium.launch({ headless: true }).catch((e) => {
    throw new Error(`Chromium did not launch (${e.message.split('\n')[0]}); run \`pnpm exec playwright-core install --with-deps chromium\``);
  });
  undo.push(() => browser.process()?.kill('SIGKILL'));
  const ctx = await browser.newContext({ viewport: { width: WIDTHS[0], height: 800 }, serviceWorkers: 'block', timezoneId: 'UTC', locale: 'en-US' });
  // Every step's work goes through `pg`, guarded, so a step abandoned at its limit cannot act in the next one.
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(out, `${name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.png`), timeout: 10_000 }).catch(() => {});
  const run = stepRunner({ shot, where: () => ` (page at ${new URL(page.url()).pathname})` });
  walking = run;
  // A stop that began while Chromium launched: nothing more is walked.
  if (halted) run.stopped = true;
  const { step } = run;
  const pg = run.guard(page);
  pg.setDefaultTimeout(15_000);
  pg.setDefaultNavigationTimeout(20_000);
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  // What went wrong on the page since the step began: page errors, console errors, and app requests that failed. A
  // 401 is expected only while no session is held; signed in, it is a failure like any other.
  let signedIn = false;
  page.on('pageerror', (e) => run.note(`page error: ${e.message.split('\n')[0].slice(0, 160)}`));
  page.on('console', (m) => m.type() === 'error' && !(!signedIn && /status of 401/.test(m.text())) && run.note(`console: ${m.text().slice(0, 160)}`));
  page.on('response', (r) => {
    const p = new URL(r.url()).pathname;
    if (r.status() >= 500 || (r.status() >= 400 && (p.startsWith('/app/') || p === '/me') && !(r.status() === 401 && !signedIn))) run.note(`${r.status()} ${r.request().method()} ${p}`);
  });
  const must = (cond, what) => {
    if (!cond) throw new Error(what);
  };
  /** Waits for `selector` to be shown, else fails the step with `what` rather than the locator's timeout. */
  const shown = (selector, what) =>
    pg
      .locator(selector)
      .waitFor({ state: 'visible', timeout: 10_000 })
      .catch(() => {
        throw Object.assign(new Error(`${what} is not shown after 10 s`), { late: true });
      });
  const evaluate = (js, what) => within(FETCH_MS + 5000, pg.evaluate(js), what);
  const json = (p) => evaluate(`fetch(${JSON.stringify(p)}, { signal: AbortSignal.timeout(${FETCH_MS}) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`, `GET ${p}`);
  const state = () => evaluate('document.body.dataset.state', 'reading the sign-in state');
  // The app moves on from `/` to its open chat as soon as it loads (AGENTS.md, gotcha 5), which aborts a goto that
  // waits for `load`: wait for the commit, then for the network to settle, which must happen.
  const open = async (p) => {
    await pg.goto(`${origin}${p}`, { waitUntil: 'commit' });
    await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => run.note(`${p}: the network did not settle in 15 s; ${machineLoad()}`));
  };

  try {
    await step('signed out: / sends to sign-in, /me is 401', async () => {
      await pg.goto(`${origin}/`);
      must(new URL(pg.url()).pathname === '/login', `landed on ${new URL(pg.url()).pathname}`);
      must((await state()) === 'setup', `sign-in says ${await state()}, not setup`);
      const me = await json('/me');
      must(me.status === 401 && me.body?.code === 'SESSION_MISSING', `/me answered ${me.status} ${me.body?.code}`);
    });
    await step('first passkey: the setup link registers it, shows the recovery code once, opens the app', async () => {
      await pg.goto(`${origin}/login?setup=${setup}`);
      must((await state()) === 'register', `the setup link says ${await state()}`);
      await pg.click('#go');
      await pg.locator('#saved:not([hidden]), #error:not([hidden])').first().waitFor({ timeout: 20_000 });
      must(await pg.locator('#error').isHidden(), `the page said: ${(await pg.textContent('#error'))?.trim()}`);
      must(((await pg.textContent('#code')) ?? '').trim().length >= 16, 'no recovery code shown');
      signedIn = true;
      await pg.click('#done');
      await Promise.all([pg.waitForURL(/\/chats\/[^/]+$/, { timeout: 20_000 }), pg.click('#done')]);
    });
    let chatId = null;
    await step('reads: /me is the owner, and every app read answers ok', async () => {
      const me = await json('/me');
      must(me.status === 200 && me.body?.role === 'owner', `/me answered ${me.status} ${JSON.stringify(me.body).slice(0, 120)}`);
      const bad = [];
      for (const p of READS) {
        const r = await json(p);
        if (r.status !== 200 || r.body?.ok !== true) bad.push(`${p} ${r.status} ${r.body?.code ?? ''}`);
        if (p === '/app/chats') {
          chatId = r.body?.main ?? null;
          // The open chat's page is walked at its id; without one it would silently go unwalked.
          if (r.status === 200 && !chatId) bad.push('/app/chats names no open chat (main)');
        }
        if (p === '/app/profile' && r.body?.memory?.ok !== true) bad.push(`/app/profile memory ${r.body?.memory?.code ?? 'missing'}`);
      }
      must(bad.length === 0, bad.join('; '));
      return `${READS.length + 1} reads`;
    });
    let plan;
    try {
      plan = walkPlan(PAGES, chatId, settingsPanes(settings));
    } catch (e) {
      throw broken(`this checkout's page list or Settings panes do not make a walk (${e.message.split('\n')[0]})`);
    }
    // A resize with Settings open moves the app's history back, which would cancel the next navigation: each width
    // starts from a blank page.
    const resize = async (width) => {
      await pg.goto('about:blank');
      await pg.setViewportSize({ width, height: width < 600 ? 844 : 800 });
    };
    for (const width of WIDTHS) {
      await resize(width);
      for (const { path: p, view, pane, capture } of plan) {
        await step(`page ${p} at ${width} px`, async () => {
          await open(p);
          must(!new URL(pg.url()).pathname.startsWith('/login'), 'sent to sign-in');
          if (view !== 'settings') {
            await shown(`#app[data-view="${view}"] #${view}`, `the ${view} view`);
          } else if (pane === null && width < 768) {
            // A phone's bare Settings is the nav, the first page; wider it is General.
            await shown('#set-nav', "Settings' nav");
            must((await pg.getAttribute('#set-frame', 'class')) === 'qf-set', 'Settings opened a pane, not the nav');
          } else {
            const k = pane ?? 'general';
            await shown(`#set-pane-${k}`, `the ${k} pane`);
            const title = ((await pg.textContent('#set-title')) ?? '').trim();
            must(title === TITLE[k], `the ${k} pane is titled "${title}", not "${TITLE[k]}"`);
          }
          await shot(`${capture} ${width}`);
        });
      }
    }
    await resize(WIDTHS[0]);
    await step('files: a text file uploads through the composer route and reads back', async () => {
      await open('/chats/new');
      const r = await evaluate(
        `(async () => {
        const signal = () => AbortSignal.timeout(${FETCH_MS});
        const text = 'smoke check ' + Date.now();
        const f = new FormData(); f.append('file', new File([text], 'smoke.txt', { type: 'text/plain' }));
        const up = await fetch('/app/attachments', { method: 'POST', body: f, signal: signal() }); const u = await up.json().catch(() => null);
        const id = u && (u.attachment?.id ?? u.id);
        if (!id) return { up: up.status, code: u?.code ?? null };
        // Every read is by a short-lived signed link (M24.3), asked for first, as the page does.
        const l = await (await fetch('/app/attachments/' + id + '/link', { signal: signal() })).json().catch(() => null);
        const back = l?.url ? await fetch(l.url, { signal: signal() }) : null;
        return { up: up.status, id, link: l?.code ?? null, back: back?.status ?? null, same: back ? (await back.text()) === text : false };
      })()`,
        'the upload and read back',
      );
      must(r.up >= 200 && r.up < 300 && r.id, `the upload answered ${r.up} ${r.code ?? ''}`);
      must(r.back === 200 && r.same, `reading it back by its link answered ${r.back ?? `no link (${r.link})`}${r.back === 200 ? ' with other bytes' : ''}`);
    });
    await step('chat: with the model off, a message ends its turn turn_failed with a code, and the page says so', async () => {
      const frames = [];
      pg.on('websocket', (ws) => ws.on('framereceived', (f) => frames.push(String(f.payload))));
      await open('/chats/new');
      const input = pg.locator('#t');
      await input.waitFor({ state: 'visible' });
      await pg.waitForFunction('!document.getElementById("t").disabled', null, { timeout: 20_000 });
      await input.fill('smoke: reply with the single word pong');
      await input.press('Enter');
      const ends = /"type":"(turn_done|turn_failed|refused|turn_stopped)"/;
      const until = Date.now() + 30_000;
      while (Date.now() < until && !frames.some((f) => ends.test(f))) await pg.waitForTimeout(250);
      const end = frames.map((f) => ends.exec(f) && JSON.parse(f)).find(Boolean);
      must(end, 'the turn did not end in 30 s');
      must(end.type === 'turn_failed' && typeof end.code === 'string' && end.code !== '', `with no model the turn ended ${end.type} ${end.code ?? 'with no code'}`);
      must(typeof end.text === 'string' && end.text !== '', 'the failure frame carries no words for the page');
      await pg.getByText(end.text, { exact: false }).first().waitFor({ state: 'visible', timeout: 5000 });
      await shot('chat refusal');
      return `${end.type} ${end.code}`;
    }, CHAT_STEP_MS);
    await step('sign out: Log out in Settings returns to sign-in, /me is 401', async () => {
      // As a person does it: open Settings, see Log out, click it.
      await open('/settings');
      await shown('#logout', 'Log out in Settings');
      await pg.waitForFunction('typeof document.getElementById("logout")?.onclick === "function"');
      signedIn = false;
      await Promise.all([pg.waitForURL(`${origin}/login`), pg.click('#logout')]);
      must((await state()) === 'authenticate', `sign-in says ${await state()}`);
      const me = await json('/me');
      must(me.status === 401, `/me answered ${me.status}`);
    });
    await step('sign in again with the passkey', async () => {
      await Promise.all([pg.waitForURL(`${origin}/`, { timeout: 20_000 }), pg.click('#go')]);
      signedIn = true;
      const me = await json('/me');
      must(me.status === 200 && me.body?.person === 'sam@solo-sam.example', `/me answered ${me.status}`);
    });
  } finally {
    await within(10_000, browser.close(), 'closing Chromium').catch(() => browser.process()?.kill('SIGKILL'));
  }
  run.finish();
  return run.steps;
}

/** Writes what is buffered on stdout and stderr, so an explicit exit loses no line. */
const flush = () => Promise.all([process.stdout, process.stderr].map((s) => new Promise((r) => s.write('', r))));

/**
 * Once a stop has begun (the run limit or a signal): its exit code, once the Worker is stopped, its files removed and
 * its line printed. From then on the verdict is the stop's: the run prints none of its own and exits with that code.
 */
let halted = null;

/**
 * Stops the run with `code`, its last line `say(how the Worker stopped)`. A second stop skips the wait: SIGKILL to the
 * Worker's tree (the last resort in `undo`), its files removed, and a line that says so.
 */
function halt(code, say) {
  if (halted) {
    cleanup();
    console.log(say(worker ? 'the Worker was killed at once (a second stop)' : stoppedWords.none));
    flush().finally(() => process.exit(code));
    return;
  }
  if (walking) walking.stopped = true;
  halted = (async () => {
    const how = await stopWorker();
    cleanup();
    console.log(say(stoppedWords[how]));
    await flush();
    return code;
  })();
  halted.then((c) => process.exit(c));
}

async function main(argv) {
  const o = parseArgs(argv);
  if (!o) {
    console.log('usage: pnpm smoke [--out dir] [--keep]');
    return 2;
  }
  // Every way out stops the Worker and removes its files: a normal exit, the time limit, or a signal, from the start.
  // A second signal while the Worker is stopping skips the wait: SIGKILL to its tree, the files removed, exit.
  process.on('exit', cleanup);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => halt(128 + constants.signals[sig], (w) => `smoke: stopped by ${sig}; ${w} and its files removed`));
  const runId = `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(3).toString('hex')}`;
  const out = o.out ?? path.join(ROOT, '.smoke', runId);
  try {
    if (prepareOut(out)) undo.push(() => readdirSync(out).length === 0 && rmSync(out, { recursive: true }));
  } catch (e) {
    console.log(`smoke: could not start: ${e.message}`);
    return 2;
  }
  console.log(`smoke: run ${runId}, captures in ${path.relative(process.cwd(), out) || '.'}`);
  // Past the limit once the walk has begun, the product was too slow or stuck to walk: a failure (1), with the steps
  // so far already printed and the one in flight named. Before it (booting, launching Chromium), the run could not run (2).
  // Every verdict goes to stdout, so its last line is the verdict whichever way the run ends.
  const limit = setTimeout(() => {
    if (halted) return;
    const walk = walking;
    const at = `the run passed its ${DEADLINE_MS / 1000} s limit`;
    if (walk) {
      if (walk.current) console.log(stepLine({ name: walk.current, ok: false, detail: `still running when ${at}; ${machineLoad()}` }));
      const failed = walk.steps.filter((s) => !s.ok).length + (walk.current ? 1 : 0);
      console.log(`smoke: stopped: ${at} after ${walk.steps.length} step(s), ${failed} failed; captures in ${path.relative(process.cwd(), out) || '.'}`);
    }
    const load = machineLoad();
    halt(walk ? 1 : 2, (w) => `smoke: ${walk ? 'stopped' : 'could not run'}: ${at} (${load}); ${w} and its files removed`);
  }, DEADLINE_MS);
  // The run's own verdict, printed only after the Worker is stopped and only if no stop has begun.
  let verdict;
  try {
    let target;
    try {
      target = await bootLocal({ runId, keep: o.keep });
    } catch (e) {
      // This checkout's fault (it does not build, it throws as it starts, it answers unhealthy) is a failure (1); anything
      // else that kept the Worker from answering is the machine's, and nothing was proven (2).
      verdict = e.broken ? { code: 1, line: `smoke: broken: ${e.message}` } : { code: 2, line: `smoke: could not start: ${e.message}` };
    }
    if (target && !halted) {
      try {
        const steps = await walk({ origin: target.origin, out, setup: target.setup });
        const r = report(steps, path.relative(process.cwd(), out) || '.');
        verdict = { code: r.failed ? 1 : 0, line: r.text };
      } catch (e) {
        // This checkout's pages did not load (1), or Chromium did not launch or the walk broke outside a step: with no
        // step failed, it could not run (2).
        const failed = e.broken || walking?.steps.some((s) => !s.ok);
        verdict = { code: failed ? 1 : 2, line: `smoke: ${e.broken ? 'broken' : failed ? 'stopped' : 'could not run'}: ${e.message}` };
      }
    }
  } finally {
    clearTimeout(limit);
    if (!halted) {
      const how = await stopWorker();
      if (how === 'killed') console.log(`smoke: ${stoppedWords.killed}`);
      cleanup();
    }
  }
  if (halted) return halted;
  console.log(verdict.line);
  return verdict.code;
}

// An explicit exit: nothing left open (a pipe, a timer) can hold the run once it has its verdict. A stop begun after
// the verdict (a signal while it is written) exits on its own, with its own code.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await main(process.argv.slice(2));
  await flush();
  if (!halted) process.exit(code);
}
