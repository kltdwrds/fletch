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
// It prints one line a step and exits 0 when all pass, 1 when one failed (with a capture of the page), 2 when it could
// not run or passed its time limit; 128 + the signal when stopped. Every exit stops the Worker and removes its files.
//
//   pnpm smoke [--out dir] [--keep]   captures in .smoke/<run id>/ (git-ignored), or in --out, which must be new or
//                                     empty: nothing is ever deleted there. --keep leaves the Worker's state directory.
//
// The browser is playwright-core's Chromium (AGENTS.md, gotcha 5): `pnpm exec playwright-core install --with-deps
// chromium`. FLETCH_SMOKE_WRANGLER names another wrangler binary; the tests point it at a fake one.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { constants, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGENT = path.join(ROOT, 'packages/agent');
export const WIDTHS = [1280, 390];
/** The reads a signed-in owner makes on any deploy, each answering `ok: true`. */
export const READS = ['/app/chats', '/app/library', '/app/profile', '/app/activity', '/app/jobs', '/app/approvals', '/app/shares'];
/** The whole run's limit (a clean run takes about 35 s): past it the run stops with exit 2, never hangs. */
export const DEADLINE_MS = 5 * 60_000;
const BOOT_MS = 120_000;
const STEP_MS = 60_000;
const FETCH_MS = 15_000;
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

/** The step lines and the verdict: `{ text, failed }`. */
export function report(steps, out) {
  const lines = steps.map((s) => `${s.ok ? 'PASS' : 'FAIL'} ${s.name}${s.detail ? `: ${s.detail}` : ''}`);
  const failed = steps.filter((s) => !s.ok).length;
  lines.push(failed ? `smoke: ${failed} of ${steps.length} step(s) failed; captures in ${out}` : `smoke: all ${steps.length} steps passed; captures in ${out}`);
  return { text: lines.join('\n'), failed };
}

export function parseArgs(argv) {
  const o = { keep: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keep') o.keep = true;
    else if (a === '--out' && argv[i + 1]) o.out = path.resolve(argv[++i]);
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

/** Where a config asks for a remote resource (`remote: true` anywhere in it), as dotted paths; none may be. */
export function remoteBindings(value, at = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => remoteBindings(v, `${at}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => (k === 'remote' && v === true ? [at || '(top)'] : remoteBindings(v, at ? `${at}.${k}` : k)));
}

/** `p`, or a rejection naming `what` after `ms`. */
function within(ms, p, what) {
  let timer;
  return Promise.race([p, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`${what} did not finish in ${ms / 1000} s`)), ms)))]).finally(() => clearTimeout(timer));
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
// synchronous, so the `exit` handler runs them too.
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

/** `wrangler dev` on this run's own config, state and home, with no credential: `{ origin, setup }`. */
async function bootLocal({ runId, keep }) {
  const { devConfig } = await import('./dev.ts');
  const config = devConfig(readFileSync(path.join(AGENT, 'wrangler.jsonc'), 'utf8'), { ownerEmail: 'sam@solo-sam.example', remoteAi: false });
  const remote = remoteBindings(config);
  if (remote.length) throw new Error(`the agent's config asks for remote resources at ${remote.join(', ')}; the smoke reaches no account`);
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
  const bin = process.env.FLETCH_SMOKE_WRANGLER || path.join(ROOT, 'node_modules', '.bin', 'wrangler');
  const log = [];
  let failedToStart = null;
  // Not detached: a harness that stops this run's process group stops the Worker too, and wrangler stops workerd.
  const child = spawn(bin, ['dev', '-c', configName, '--env-file', vars, '--port', String(port), '--persist-to', path.join(state, 'state'), '--ip', '127.0.0.1'], { cwd: AGENT, env: isolatedEnv(process.env, path.join(state, 'home')), stdio: ['ignore', 'pipe', 'pipe'] });
  child.on('error', (e) => (failedToStart = e));
  undo.push(() => child.exitCode === null && child.signalCode === null && child.kill('SIGTERM'));
  for (const s of [child.stdout, child.stderr]) s?.on('data', (d) => log.push(String(d)));
  const origin = `http://localhost:${port}`;
  const until = Date.now() + BOOT_MS;
  while (Date.now() < until && !failedToStart && child.exitCode === null) {
    if (await fetch(`${origin}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false)) return { origin, setup };
    await new Promise((r) => setTimeout(r, 1000));
  }
  const why = failedToStart ? `wrangler did not start (${failedToStart.message})` : child.exitCode !== null ? `wrangler dev exited ${child.exitCode}` : `wrangler dev did not answer /health in ${BOOT_MS / 1000} s`;
  throw new Error(`${why}; its last output:\n${log.join('').split('\n').slice(-15).join('\n')}`);
}

/** The walk, over the local Worker. */
async function walk({ origin, out, setup }) {
  const { chromium } = await import('playwright-core');
  const { PAGES } = await import('../packages/agent/src/http/pages.ts');
  const settings = await import('../packages/agent/src/http/app/settings.ts');
  const TITLE = { ...settings.PANE_TITLE, ...settings.NESTED_TITLE };
  const steps = [];
  const browser = await chromium.launch({ headless: true }).catch((e) => {
    throw new Error(`Chromium did not launch (${e.message.split('\n')[0]}); run \`pnpm exec playwright-core install --with-deps chromium\``);
  });
  undo.push(() => browser.process()?.kill('SIGKILL'));
  const ctx = await browser.newContext({ viewport: { width: WIDTHS[0], height: 800 }, serviceWorkers: 'block', timezoneId: 'UTC', locale: 'en-US' });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(15_000);
  pg.setDefaultNavigationTimeout(20_000);
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  // What went wrong on the page since the step began: page errors, console errors, and app requests that failed. A
  // 401 is expected only while no session is held; signed in, it is a failure like any other.
  let trouble = [];
  let signedIn = false;
  pg.on('pageerror', (e) => trouble.push(`page error: ${e.message.split('\n')[0].slice(0, 160)}`));
  pg.on('console', (m) => m.type() === 'error' && !(!signedIn && /status of 401/.test(m.text())) && trouble.push(`console: ${m.text().slice(0, 160)}`));
  pg.on('response', (r) => {
    const p = new URL(r.url()).pathname;
    if (r.status() >= 500 || (r.status() >= 400 && (p.startsWith('/app/') || p === '/me') && !(r.status() === 401 && !signedIn))) trouble.push(`${r.status()} ${r.request().method()} ${p}`);
  });
  const shot = (name) => pg.screenshot({ path: path.join(out, `${name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.png`), timeout: 10_000 }).catch(() => {});
  const step = async (name, fn) => {
    trouble = [];
    try {
      const detail = await within(STEP_MS, fn(), 'the step');
      if (trouble.length) throw new Error(trouble.slice(0, 3).join('; '));
      steps.push({ name, ok: true, detail });
    } catch (e) {
      await shot(`FAIL ${name}`);
      steps.push({ name, ok: false, detail: `${e.message.split('\n')[0].slice(0, 300)} (page at ${new URL(pg.url()).pathname})` });
    }
  };
  const must = (cond, what) => {
    if (!cond) throw new Error(what);
  };
  /** Waits for `selector` to be shown, else fails the step with `what` rather than the locator's timeout. */
  const shown = (selector, what) => pg.locator(selector).waitFor({ state: 'visible', timeout: 10_000 }).catch(() => must(false, `${what} is not shown after 10 s`));
  const evaluate = (js, what) => within(FETCH_MS + 5000, pg.evaluate(js), what);
  const json = (p) => evaluate(`fetch(${JSON.stringify(p)}, { signal: AbortSignal.timeout(${FETCH_MS}) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`, `GET ${p}`);
  const state = () => evaluate('document.body.dataset.state', 'reading the sign-in state');
  // The app moves on from `/` to its open chat as soon as it loads (AGENTS.md, gotcha 5), which aborts a goto that
  // waits for `load`: wait for the commit, then for the network to settle, which must happen.
  const open = async (p) => {
    await pg.goto(`${origin}${p}`, { waitUntil: 'commit' });
    await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => trouble.push(`${p}: the network did not settle in 15 s`));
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
        if (p === '/app/chats') chatId = r.body?.main ?? null;
        if (p === '/app/profile' && r.body?.memory?.ok !== true) bad.push(`/app/profile memory ${r.body?.memory?.code ?? 'missing'}`);
      }
      must(bad.length === 0, bad.join('; '));
      return `${READS.length + 1} reads`;
    });
    const plan = walkPlan(PAGES, chatId, settingsPanes(settings));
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
    });
    await step('sign out: Log out returns to sign-in, /me is 401', async () => {
      await open('/');
      await pg.waitForURL(/\/chats\/[^/]+$/, { timeout: 15_000 });
      await pg.waitForFunction('typeof document.getElementById("logout")?.onclick === "function"');
      await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => trouble.push('/: the network did not settle in 15 s'));
      signedIn = false;
      await Promise.all([pg.waitForURL(`${origin}/login`), evaluate('document.getElementById("logout").click()', 'Log out')]);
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
  return steps;
}

async function main(argv) {
  const o = parseArgs(argv);
  if (!o) {
    console.error('usage: pnpm smoke [--out dir] [--keep]');
    return 2;
  }
  // Every way out stops the Worker and removes its files: a normal exit, the time limit, or a signal, from the start.
  process.on('exit', cleanup);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => {
      console.error(`smoke: stopped by ${sig}; the Worker is stopped and its files removed`);
      cleanup();
      process.exit(128 + constants.signals[sig]);
    });
  }
  const runId = `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(3).toString('hex')}`;
  const out = o.out ?? path.join(ROOT, '.smoke', runId);
  try {
    if (prepareOut(out)) undo.push(() => readdirSync(out).length === 0 && rmSync(out, { recursive: true }));
  } catch (e) {
    console.error(`smoke: could not start: ${e.message}`);
    return 2;
  }
  console.log(`smoke: run ${runId}, captures in ${path.relative(process.cwd(), out) || '.'}`);
  const limit = setTimeout(() => {
    console.error(`smoke: the run passed its ${DEADLINE_MS / 60_000}-minute limit; stopped`);
    cleanup();
    process.exit(2);
  }, DEADLINE_MS);
  limit.unref();
  try {
    let target;
    try {
      target = await bootLocal({ runId, keep: o.keep });
    } catch (e) {
      console.error(`smoke: could not start: ${e.message}`);
      return 2;
    }
    try {
      const steps = await walk({ origin: target.origin, out, setup: target.setup });
      const r = report(steps, path.relative(process.cwd(), out) || '.');
      console.log(r.text);
      return r.failed ? 1 : 0;
    } catch (e) {
      console.error(`smoke: could not run: ${e.message}`);
      return 2;
    }
  } finally {
    clearTimeout(limit);
    cleanup();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
