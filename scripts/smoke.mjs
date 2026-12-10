#!/usr/bin/env node
// `pnpm smoke`: proves the signed-in product works on this checkout before a pull request, with no credential. It boots
// the agent Worker under `wrangler dev` (as `pnpm dev` does, scripts/dev.ts) on a free port with a throwaway state
// directory and fresh MASTER_KEY and SETUP_TOKEN, so it never spends the setup token of your own `pnpm dev`. Then, in
// headless Chromium with a virtual passkey, it walks what works without the model:
//   signed out    `/` sends to sign-in, `/me` is a JSON 401;
//   first passkey the setup link registers it and shows the recovery code once, then the app opens;
//   pages         every page row of `PAGES` (packages/agent/src/http/pages.ts) and each Settings pane, at 1280 and
//                 390 px: the view is drawn, with no page error, no console error and no failed app request;
//   reads         `/me`, the chat list, the Library, memory (`/app/profile`), Activity, jobs, approvals;
//   files         a text file attached through the composer's upload route and read back;
//   chat          a message with the model off ends its turn with a named refusal, never a reply or a hang;
//   sign out, in  Log out returns to sign-in and `/me` is 401; the passkey signs in again.
// It prints one line a step and exits 0 when all pass, 1 when one failed (with a capture of the page), 2 when it could
// not run. Captures go to `.smoke/` (git-ignored), one PNG per page and width, so a PR can show them.
//
//   pnpm smoke [--out dir] [--keep]           the local walk; --keep leaves the Worker's state directory
//   pnpm smoke --slot [--out dir]             this worktree's preview slot (`pnpm preview up`), signed in as the evals
//                                             runner signs in, the same pages and one real model turn
//
// The browser is playwright-core's Chromium (AGENTS.md, gotcha 5): `pnpm exec playwright-core install chromium`.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGENT = path.join(ROOT, 'packages/agent');
export const WIDTHS = [1280, 390];
/** The Settings panes walked (the `settings` row's pattern names them; `company` is a company deploy's alone). */
export const SETTINGS_PANES = ['general', 'general/loops', 'connectors', 'permissions', 'devices', 'security', 'messaging', 'help'];
/** The reads a signed-in owner makes on any deploy, each answering `ok: true`. */
export const READS = ['/app/chats', '/app/library', '/app/profile', '/app/activity', '/app/jobs', '/app/approvals', '/app/shares'];

/**
 * The addresses to walk, from the page rows: each row's example, with a chat row on the owner's open chat and a Library
 * collection row left out (its example names a file this deploy does not hold), and Settings as each pane.
 */
export function walkPlan(pages, chatId) {
  const out = [];
  for (const row of pages) {
    if (row.segments) continue;
    if (row.name === 'settings') {
      out.push({ path: '/settings', view: 'settings', capture: 'settings' });
      for (const p of SETTINGS_PANES) out.push({ path: `/settings/${p}`, view: 'settings', capture: `settings ${p}` });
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
  const o = { slot: false, keep: false, out: path.join(ROOT, '.smoke') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--slot') o.slot = true;
    else if (a === '--keep') o.keep = true;
    else if (a === '--out' && argv[i + 1]) o.out = path.resolve(argv[++i]);
    else return null;
  }
  return o;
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

/** `wrangler dev` on a throwaway state, as `pnpm dev` runs it, with no CLOUDFLARE_ variable: `{ origin, setup, stop }`. */
async function bootLocal({ keep }) {
  const { devConfig } = await import('./dev.ts');
  const state = mkdtempSync(path.join(tmpdir(), 'fletch-smoke-'));
  const config = path.join(AGENT, 'wrangler.smoke.jsonc');
  writeFileSync(config, `${JSON.stringify({ ...devConfig(readFileSync(path.join(AGENT, 'wrangler.jsonc'), 'utf8'), { ownerEmail: 'sam@solo-sam.example', remoteAi: false }), name: 'fletch-smoke' }, null, 2)}\n`);
  const setup = randomBytes(32).toString('base64url');
  const vars = path.join(state, 'smoke.vars');
  writeFileSync(vars, `MASTER_KEY=${randomBytes(32).toString('base64url')}\nSETUP_TOKEN=${setup}\n`, { mode: 0o600 });
  const port = await freePort();
  const env = { ...process.env, WRANGLER_BUILD_CONDITIONS: 'development', WRANGLER_SEND_METRICS: 'false' };
  for (const k of Object.keys(env)) if (k.startsWith('CLOUDFLARE_')) delete env[k];
  const log = [];
  const child = spawn('pnpm', ['exec', 'wrangler', 'dev', '-c', 'wrangler.smoke.jsonc', '--env-file', vars, '--port', String(port), '--persist-to', path.join(state, 'state'), '--ip', '127.0.0.1'], { cwd: AGENT, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => log.push(String(d)));
  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {}
    rmSync(config, { force: true });
    if (!keep) rmSync(state, { recursive: true, force: true });
  };
  const origin = `http://localhost:${port}`;
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    if (child.exitCode !== null) break;
    const ok = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
    if (ok) return { origin, setup, stop };
    await new Promise((r) => setTimeout(r, 1000));
  }
  stop();
  throw Object.assign(new Error(`wrangler dev did not answer /health in 120 s; its last output:\n${log.join('').split('\n').slice(-15).join('\n')}`), { code: 'SMOKE_BOOT' });
}

/** The walk itself, over one origin. `signIn` gives the page a session; `local` adds the steps only a fresh deploy can take. */
async function walk({ origin, out, local, setup, cookie, realModel }) {
  const { chromium } = await import('playwright-core');
  const { PAGES } = await import('../packages/agent/src/http/pages.ts');
  mkdirSync(out, { recursive: true });
  // Only this run's captures: the last run's PNGs go (nothing else in the folder is touched).
  for (const f of readdirSync(out)) if (f.endsWith('.png')) rmSync(path.join(out, f));
  const steps = [];
  const browser = await chromium.launch({ headless: true }).catch((e) => {
    throw Object.assign(new Error(`Chromium did not launch (${e.message.split('\n')[0]}); run \`pnpm exec playwright-core install chromium\``), { code: 'SMOKE_BROWSER' });
  });
  const ctx = await browser.newContext({ viewport: { width: WIDTHS[0], height: 800 }, serviceWorkers: 'block', timezoneId: 'UTC', locale: 'en-US' });
  if (cookie) await ctx.addCookies([{ ...cookie, url: origin }]);
  const pg = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  // What went wrong on the page since the step began: page errors, console errors, and app requests that failed.
  let trouble = [];
  pg.on('pageerror', (e) => trouble.push(`page error: ${e.message.split('\n')[0].slice(0, 160)}`));
  pg.on('console', (m) => m.type() === 'error' && !/status of 401/.test(m.text()) && trouble.push(`console: ${m.text().slice(0, 160)}`));
  pg.on('response', (r) => {
    const p = new URL(r.url()).pathname;
    if (r.status() >= 500 || (r.status() >= 400 && r.status() !== 401 && (p.startsWith('/app/') || p === '/me'))) trouble.push(`${r.status()} ${r.request().method()} ${p}`);
  });
  const shot = (name) => pg.screenshot({ path: path.join(out, `${name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.png`) }).catch(() => {});
  const step = async (name, fn) => {
    trouble = [];
    try {
      const detail = await fn();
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
  const json = (p) => pg.evaluate(`fetch(${JSON.stringify(p)}).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  const state = () => pg.evaluate('document.body.dataset.state');
  // The app moves on from `/` to its open chat as soon as it loads (AGENTS.md, gotcha 5), which aborts a goto that
  // waits for `load`: wait for the commit, then for the network to settle.
  const open = async (p) => {
    await pg.goto(`${origin}${p}`, { waitUntil: 'commit' });
    await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  };

  try {
    if (local) {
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
        await pg.click('#done');
        await Promise.all([pg.waitForURL(/\/chats\/[^/]+$/, { timeout: 20_000 }), pg.click('#done')]);
      });
    }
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
    const plan = walkPlan(PAGES, chatId);
    // A resize with Settings open moves the app's history back, which would cancel the next navigation: each width
    // starts from a blank page.
    const resize = async (width) => {
      await pg.goto('about:blank');
      await pg.setViewportSize({ width, height: width < 600 ? 844 : 800 });
    };
    for (const width of WIDTHS) {
      await resize(width);
      for (const { path: p, view, capture } of plan) {
        await step(`page ${p} at ${width} px`, async () => {
          await open(p);
          must(!new URL(pg.url()).pathname.startsWith('/login'), 'sent to sign-in');
          if (view === 'settings') {
            await pg.locator('#set-dialog').waitFor({ state: 'visible', timeout: 10_000 });
            must(((await pg.textContent('#set-title')) ?? '').trim() !== '', 'Settings drew no pane title');
          } else await pg.locator(`#app[data-view="${view}"]`).waitFor({ state: 'attached', timeout: 10_000 });
          await shot(`${capture} ${width}`);
        });
      }
    }
    await resize(WIDTHS[0]);
    await step('files: a text file uploads through the composer route and reads back', async () => {
      await open('/chats/new');
      const r = await pg.evaluate(`(async () => {
        const text = 'smoke check ' + Date.now();
        const f = new FormData(); f.append('file', new File([text], 'smoke.txt', { type: 'text/plain' }));
        const up = await fetch('/app/attachments', { method: 'POST', body: f }); const u = await up.json().catch(() => null);
        const id = u && (u.attachment?.id ?? u.id);
        if (!id) return { up: up.status, code: u?.code ?? null };
        // Every read is by a short-lived signed link (M24.3), asked for first, as the page does.
        const l = await (await fetch('/app/attachments/' + id + '/link')).json().catch(() => null);
        const back = l?.url ? await fetch(l.url) : null;
        return { up: up.status, id, link: l?.code ?? null, back: back?.status ?? null, same: back ? (await back.text()) === text : false };
      })()`);
      must(r.up >= 200 && r.up < 300 && r.id, `the upload answered ${r.up} ${r.code ?? ''}`);
      must(r.back === 200 && r.same, `reading it back by its link answered ${r.back ?? `no link (${r.link})`}${r.back === 200 ? ' with other bytes' : ''}`);
    });
    await step(realModel ? 'chat: one turn on the real model ends with a reply' : 'chat: with the model off, a message ends its turn with a named refusal', async () => {
      const frames = [];
      pg.on('websocket', (ws) => ws.on('framereceived', (f) => frames.push(String(f.payload))));
      await open('/chats/new');
      const input = pg.locator('#t');
      await input.waitFor({ state: 'visible' });
      await pg.waitForFunction('!document.getElementById("t").disabled', null, { timeout: 20_000 });
      await input.fill('smoke: reply with the single word pong');
      await input.press('Enter');
      const ends = /"type":"(turn_done|turn_failed|refused|turn_stopped)"/;
      const until = Date.now() + (realModel ? 180_000 : 30_000);
      while (Date.now() < until && !frames.some((f) => ends.test(f))) await pg.waitForTimeout(250);
      const end = frames.map((f) => ends.exec(f) && JSON.parse(f)).find(Boolean);
      must(end, `the turn did not end in ${realModel ? 180 : 30} s`);
      if (realModel) must(end.type === 'turn_done', `the turn ended ${end.type} ${end.code ?? ''}`);
      else must(end.type !== 'turn_done' && typeof end.code === 'string' && end.code !== '', `with no model the turn ended ${end.type} ${end.code ?? 'with no code'}`);
      // A refused page error the chat raises on purpose is not trouble; a console line about the failed turn is not either.
      trouble = trouble.filter((t) => !t.startsWith('console'));
      await shot(`chat ${realModel ? 'reply' : 'refusal'}`);
      return `${end.type}${end.code ? ` ${end.code}` : ''}`;
    });
    if (local) {
      await step('sign out: Log out returns to sign-in, /me is 401', async () => {
        await open('/');
        await pg.waitForURL(/\/chats\/[^/]+$/, { timeout: 15_000 });
        await pg.waitForFunction('typeof document.getElementById("logout")?.onclick === "function"');
        await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
        await Promise.all([pg.waitForURL(`${origin}/login`), pg.evaluate('document.getElementById("logout").click()')]);
        must((await state()) === 'authenticate', `sign-in says ${await state()}`);
        const me = await json('/me');
        must(me.status === 401, `/me answered ${me.status}`);
      });
      await step('sign in again with the passkey', async () => {
        await Promise.all([pg.waitForURL(`${origin}/`, { timeout: 20_000 }), pg.click('#go')]);
        const me = await json('/me');
        must(me.status === 200 && me.body?.person === 'sam@solo-sam.example', `/me answered ${me.status}`);
      });
    }
  } finally {
    await browser.close();
  }
  return steps;
}

/** The slot mode: this worktree's lease and a session as the evals runner gets one (scripts/evals/slot.ts). */
async function slotSession() {
  const { resolveLease, signIn } = await import('./evals/slot.ts');
  const { dir, lease, base } = await resolveLease(ROOT, process.env);
  const header = await signIn(base, lease, path.join(dir, `evals-${lease.tag}.json`));
  const [name, value] = header.split('=');
  return { origin: base, cookie: { name, value, secure: true, httpOnly: true, sameSite: 'Lax' } };
}

async function main(argv) {
  const o = parseArgs(argv);
  if (!o) {
    console.error('usage: pnpm smoke [--slot] [--out dir] [--keep]');
    return 2;
  }
  let target;
  try {
    target = o.slot ? { ...(await slotSession()), stop: () => {} } : await bootLocal(o);
  } catch (e) {
    console.error(`smoke: could not start: ${e.message}`);
    return 2;
  }
  // A smoke stopped by hand still stops its Worker and drops its state.
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => {
    target.stop();
    process.exit(130);
  });
  try {
    const steps = await walk({ origin: target.origin, out: o.out, local: !o.slot, setup: target.setup, cookie: target.cookie, realModel: o.slot });
    const r = report(steps, path.relative(process.cwd(), o.out) || '.');
    console.log(r.text);
    return r.failed ? 1 : 0;
  } catch (e) {
    console.error(`smoke: could not run: ${e.message}`);
    return 2;
  } finally {
    target.stop();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
