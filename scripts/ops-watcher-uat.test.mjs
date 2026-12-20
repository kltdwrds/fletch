import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { authenticate, b64u, derSignature, loadPasskey, register } from './ops-watcher/passkey.mjs';
import { refreshTwin } from './ops-watcher/refresh.mjs';
import { modulesOf, syncTwin, UNPROVEN } from './ops-watcher/twin.mjs';
import { modelTurn, REPLY_TEXT } from './ops-watcher/reply.mjs';
import { ORIGIN, signedInRun } from './ops-watcher/uat.mjs';

// The verifier fletch's own login routes use, so a pass here is a pass there.
const requireHost = createRequire(new URL('../packages/host-cloudflare/package.json', import.meta.url));
const { verifyAuthenticationResponse, verifyRegistrationResponse } = requireHost('@simplewebauthn/server');

const RP_ID = new URL(ORIGIN).hostname;
const challenge = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

async function newKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
}

describe('the software passkey', () => {
  it('registers and signs in under the verifier fletch uses, and a wrong origin is refused', async () => {
    const key = await loadPasskey(await newKey());
    const c1 = challenge();
    const made = await verifyRegistrationResponse({ response: await register(key, { rpId: RP_ID, origin: ORIGIN, challenge: c1 }), expectedChallenge: c1, expectedOrigin: ORIGIN, expectedRPID: RP_ID, requireUserVerification: false });
    assert.equal(made.verified, true);
    const credential = made.registrationInfo.credential;
    assert.equal(credential.id, b64u(key.id));

    const c2 = challenge();
    const signed = await verifyAuthenticationResponse({ response: await authenticate(key, { rpId: RP_ID, origin: ORIGIN, challenge: c2 }), expectedChallenge: c2, expectedOrigin: ORIGIN, expectedRPID: RP_ID, credential, requireUserVerification: false });
    assert.equal(signed.verified, true);

    const c3 = challenge();
    await assert.rejects(verifyAuthenticationResponse({ response: await authenticate(key, { rpId: RP_ID, origin: 'https://elsewhere.example', challenge: c3 }), expectedChallenge: c3, expectedOrigin: ORIGIN, expectedRPID: RP_ID, credential, requireUserVerification: false }));
  });

  it('writes a signature as DER whatever the leading bytes of r and s', () => {
    const raw = new Uint8Array(64);
    raw[0] = 0x80;
    raw[33] = 0x01;
    const der = derSignature(raw);
    // r keeps a zero in front of its high bit (33 bytes); s drops its leading zero (31 bytes).
    assert.deepEqual([...der.subarray(0, 5)], [0x30, 68, 0x02, 33, 0x00]);
    assert.deepEqual([...der.subarray(37, 40)], [0x02, 31, 0x01]);
  });
});

/** A twin's login and private routes over the real verifier: one owner, one setup token, sessions in a set. */
function fakeTwin({ setup, commit = 'a'.repeat(40), broken = null, reply = 'done', model = 'muse-ember-1.1', provider = 'meta' }) {
  const twin = { commit, passkey: null, sessions: new Set(), challenges: new Map(), chats: 0, seen: [], sends: [], ledger: [], closed: 0 };
  // The chat socket: a `send` starts a turn that ends as `reply` says. Every turn first sees another turn's end, which
  // a check must not take for its own. A turn that ends `done` leaves its ok chat call in the ledger, unless unrecorded,
  // beside calls that are not ok (one with output tokens). `refreshed` moves the twin to another commit mid-turn, and
  // `nameless` records an ok call with no model name, and `blind` leaves /health unreadable after the turn. `model` and
  // `provider` are the names the ok call carries.
  const socket = () => {
    const on = {};
    const fire = (frame) => {
      for (const cb of on.message ?? []) cb({ data: JSON.stringify(frame) });
    };
    return {
      accept() {},
      addEventListener(type, cb) {
        on[type] = [...(on[type] ?? []), cb];
      },
      close() {
        twin.closed += 1;
      },
      send(raw) {
        const f = JSON.parse(raw);
        twin.sends.push(f.text);
        const turn = crypto.randomUUID();
        queueMicrotask(() => {
          fire({ type: 'turn_done', turn: 'another-turn', chars: 9 });
          fire({ type: 'turn_started', turn, id: f.id, text: f.text });
          if (reply === 'silent') return;
          if (reply === 'closes') {
            for (const cb of on.close ?? []) cb({});
            return;
          }
          if (reply === 'failed') return fire({ type: 'turn_failed', turn, code: 'MODEL_CALL_FAILED', reason: 'r', text: 't' });
          twin.ledger.push({ runId: turn, route: 'chat', status: 'rate_limited', model: 'x', provider: 'meta', outputTokens: 0, at: 1 });
          twin.ledger.push({ runId: turn, route: 'chat', status: 'error', model: 'x', provider: 'meta', outputTokens: 5, at: 1 });
          if (reply === 'refreshed') twin.commit = 'b'.repeat(40);
          if (reply === 'blind') twin.blind = true;
          if (reply !== 'unrecorded') twin.ledger.push({ runId: turn, route: 'chat', status: 'ok', model: reply === 'nameless' ? null : model, provider, outputTokens: 2, at: 1765700000000, finishedAt: 1765700001000 });
          fire({ type: 'turn_done', turn, chars: reply === 'empty' ? 0 : 4 });
        });
      },
    };
  };
  const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers });
  const cookieOf = (token) => ({ 'set-cookie': `fletch_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` });
  const mint = () => {
    const token = b64u(crypto.getRandomValues(new Uint8Array(16)));
    twin.sessions.add(token);
    return token;
  };
  twin.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : {};
    const session = /fletch_session=([^;]+)/.exec(init.headers?.cookie ?? '')?.[1];
    const signedIn = !!session && twin.sessions.has(session);
    twin.seen.push(`${method} ${path}`);
    if (path === broken) return json({ code: 'BROKEN' }, 500);
    if (path === '/health') return twin.blind ? json({ code: 'DOWN' }, 503) : json({ ok: true, deploy: twin.commit });
    if (method !== 'GET' && init.headers?.origin !== ORIGIN) return json({ code: 'LOGIN_ORIGIN' }, 403);
    if (path === '/login/register/options' || path === '/login/options') {
      if (path === '/login/options' && !twin.passkey) return json({ ok: false, code: 'LOGIN_NOT_REGISTERED' }, 400);
      if (path === '/login/register/options' && body.setup !== setup) return json({ ok: false, code: 'LOGIN_SETUP_REQUIRED' }, 403);
      if (path === '/login/register/options' && twin.passkey) return json({ ok: false, code: 'LOGIN_ALREADY_REGISTERED' }, 403);
      const challengeId = challenge();
      twin.challenges.set(challengeId, challenge());
      return json({ ok: true, challengeId, options: { challenge: twin.challenges.get(challengeId) } });
    }
    if (path === '/login/register/verify') {
      if (body.setup !== setup) return json({ ok: false, code: 'LOGIN_SETUP_REQUIRED' }, 403);
      if (twin.passkey) return json({ ok: false, code: 'LOGIN_ALREADY_REGISTERED' }, 403);
      const v = await verifyRegistrationResponse({ response: body.credential, expectedChallenge: twin.challenges.get(body.challengeId), expectedOrigin: ORIGIN, expectedRPID: RP_ID, requireUserVerification: false });
      twin.passkey = v.registrationInfo.credential;
      return json({ ok: true, recoveryCode: 'never-keep-this' }, 200, cookieOf(mint()));
    }
    if (path === '/login/verify') {
      const v = await verifyAuthenticationResponse({ response: body.credential, expectedChallenge: twin.challenges.get(body.challengeId), expectedOrigin: ORIGIN, expectedRPID: RP_ID, credential: twin.passkey, requireUserVerification: false }).catch(() => ({ verified: false }));
      return v.verified ? json({ ok: true }, 200, cookieOf(mint())) : json({ ok: false, code: 'LOGIN_PASSKEY_INVALID' }, 400);
    }
    if (path === '/logout') {
      twin.sessions.delete(session);
      return new Response(null, { status: 204 });
    }
    if (!signedIn) return (init.headers?.accept ?? '').includes('text/html') ? new Response(null, { status: 302, headers: { location: '/login' } }) : json({ code: 'NO_SESSION' }, 401);
    if (path === '/me') return json({ tenant: 'fletch-uat', shape: 'standalone', person: 'sam@solo-sam.example', role: null });
    if (path === '/') return new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (path === '/ledger/calls') {
      const run = new URL(url).searchParams.get('run');
      return json({ calls: run ? twin.ledger.filter((c) => c.runId === run) : twin.ledger });
    }
    if (/^\/chats\/[^/]+\/ws$/.test(path) && method === 'GET') return init.headers?.upgrade === 'websocket' ? { status: 101, webSocket: socket() } : json({ code: 'WEBSOCKET_REQUIRED' }, 426);
    if (path === '/chats' && method === 'POST') {
      twin.chats += 1;
      return json({ chatId: crypto.randomUUID() }, 201);
    }
    return json({ code: 'NOT_FOUND' }, 404);
  };
  return twin;
}

describe('the signed-in run on a twin', () => {
  it('registers once with the setup token, then signs in, reads, and leaves no session behind', async () => {
    const twin = fakeTwin({ setup: 'setup-1' });
    const env = { UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 'setup-1' };
    const first = await signedInRun(env, { deep: () => true });
    assert.deepEqual([first.ok, first.failed, first.commit, first.deep], [true, null, 'a'.repeat(40), true]);
    assert.deepEqual(first.steps.map((s) => s.name), ['health', 'signed_out_is_refused', 'register_options', 'register', 'register_sign_out', 'sign_in_options', 'sign_in', 'who_am_i', 'home_page', 'ledger_reads', 'opens_a_chat', 'sign_out', 'old_session_is_refused']);
    assert.equal(twin.sessions.size, 0);
    assert.equal(JSON.stringify(first).includes('never-keep-this'), false);

    const second = await signedInRun(env);
    assert.equal(second.ok, true);
    assert.equal(second.steps.some((s) => s.name === 'register' || s.name === 'opens_a_chat'), false);
    assert.equal(twin.chats, 1);
  });

  it('opens a chat on a twin it has just registered on, whatever ran on that commit before', async () => {
    const twin = fakeTwin({ setup: 's' });
    const run = await signedInRun({ UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' }, { deep: () => false });
    assert.deepEqual([run.ok, run.deep, twin.chats], [true, true, 1]);
  });

  it('signs out again when the sign-out after registering failed, and says which step that was', async () => {
    const twin = fakeTwin({ setup: 's' });
    let outs = 0;
    const stuck = {
      fetch: async (url, init) => {
        if (new URL(url).pathname !== '/logout') return twin.fetch(url, init);
        outs += 1;
        return outs === 1 ? Response.json({ code: 'BROKEN' }, { status: 500 }) : twin.fetch(url, init);
      },
    };
    const run = await signedInRun({ UAT: stuck, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' });
    assert.deepEqual([run.ok, run.failed, outs, twin.sessions.size], [false, 'register_sign_out', 2, 0]);
  });

  it('names the step that failed and stops there', async () => {
    const wrongSetup = await signedInRun({ UAT: fakeTwin({ setup: 'right' }), UAT_PASSKEY: await newKey(), UAT_SETUP: 'wrong' });
    assert.deepEqual([wrongSetup.ok, wrongSetup.failed, wrongSetup.steps.at(-1).code], [false, 'register_options', 'LOGIN_SETUP_REQUIRED']);

    const twin = fakeTwin({ setup: 's', broken: '/ledger/calls' });
    const env = { UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' };
    const run = await signedInRun(env);
    assert.deepEqual([run.ok, run.failed, run.steps.at(-1).status, run.deep], [false, 'ledger_reads', 500, false]);
    // The run stopped while signed in, and still signed out.
    assert.equal(twin.sessions.size, 0);
    assert.equal(twin.seen.at(-1), 'POST /logout');

    // A twin that already has a passkey refuses any other key.
    const other = await signedInRun({ UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' });
    assert.deepEqual([other.ok, other.failed], [false, 'sign_in']);
  });
});

describe('two runs meeting a new twin', () => {
  it('lets the second go on to sign in when the first registered a moment sooner', async () => {
    const key = await newKey();
    const twin = fakeTwin({ setup: 's' });
    const env = { UAT: twin, UAT_PASSKEY: key, UAT_SETUP: 's' };
    // The other run registers between this run's sign-in options and its registration, at either point.
    for (const at of ['/login/register/options', '/login/register/verify']) {
      twin.passkey = null;
      let raced = false;
      const racing = {
        fetch: async (url, init) => {
          if (!raced && new URL(url).pathname === at) {
            raced = true;
            assert.equal((await signedInRun(env)).ok, true);
          }
          return twin.fetch(url, init);
        },
      };
      const run = await signedInRun({ ...env, UAT: racing });
      assert.deepEqual([run.ok, run.failed], [true, null]);
      assert.equal(run.steps.some((s) => s.name === 'register'), false);
      assert.equal(twin.sessions.size, 0);
    }
  });

  it('reports a chat that opened also when the run then failed to sign out', async () => {
    const twin = fakeTwin({ setup: 's' });
    const env = { UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' };
    await signedInRun(env);
    let outs = 0;
    const stuck = {
      fetch: async (url, init) => {
        if (new URL(url).pathname !== '/logout') return twin.fetch(url, init);
        outs += 1;
        return outs === 1 ? Response.json({ code: 'BROKEN' }, { status: 500 }) : twin.fetch(url, init);
      },
    };
    const run = await signedInRun({ ...env, UAT: stuck }, { deep: () => true });
    assert.deepEqual([run.ok, run.failed, run.deep], [false, 'sign_out', true]);
    assert.equal(twin.sessions.size, 0);
  });
});

describe('the twin of staging', () => {
  const resources = () => ({
    bindings: [
      { type: 'r2_bucket', name: 'AGENT_BUCKET', bucket_name: 'fletch-pv-1-agent' },
      { type: 'ai', name: 'AI', project: 'x' },
      { type: 'plain_text', name: 'TENANT_ID', text: 'fletch-pv-1' },
      { type: 'plain_text', name: 'DEPLOY_COMMIT', text: 'a'.repeat(40) },
      { type: 'durable_object_namespace', name: 'CHAT', class_name: 'Chat', namespace_id: 'staging-namespace' },
      { type: 'secret_text', name: 'MASTER_KEY' },
      { type: 'secret_text', name: 'SETUP_TOKEN' },
      { type: 'vectorize', name: 'MEMORY_INDEX', index_name: 'fletch-pv-1-memory' },
    ],
    script_runtime: { compatibility_date: '2026-10-01', compatibility_flags: ['nodejs_compat'], exports: { Chat: { type: 'durable-object', storage: 'sqlite' } } },
  });
  const content = (source) => ['--b', 'Content-Disposition: form-data; name="app.js"; filename="app.js"', 'Content-Type: application/javascript+module', '', source, '--b--', ''].join('\r\n');

  // An etag over every module, in order, and nothing else: what the proof relies on.
  const etagOf = (modules) => `etag:${JSON.stringify(modules.map((m) => [m.name, m.source]))}`;
  const gone = () => Object.assign(new Error('HTTP 404'), { status: 404 });
  // No test here waits on a real clock: a proof that has to wait says so through this, or through a recorder.
  const noWait = async () => {};

  /** A Cloudflare account small enough to read: scripts, their uploads and secrets, buckets and indexes. */
  function account() {
    const a = { scripts: new Map(), puts: [], buckets: ['fletch-pv-1-agent'], indexes: ['fletch-pv-1-memory'], secrets: new Map(), calls: [], staging: resources(), source: 'export default {};\n// é', serving: [{ version_id: 'v1', percentage: 100 }], versions: new Map(), parts: null, domains: [], subdomain: { enabled: true, previews_enabled: true }, settingsError: null };
    a.label = () => a.scripts.get('fletch-uat').bindings.find((b) => b.name === 'DEPLOY_COMMIT').text;
    a.writes = () => a.calls.filter((c) => !c.startsWith('GET '));
    a.api = async ({ method, path, body }) => {
      a.calls.push(`${method} ${path}`);
      if (path === '/workers/scripts') return [...a.scripts.keys()].map((id) => ({ id, migration_tag: a.scripts.get(id).tag }));
      // Cloudflare lists deployments newest first; the older one here served two versions and must never be read.
      if (path === '/workers/scripts/staging/deployments') return { deployments: [{ versions: a.serving }, { versions: [{ version_id: 'v0', percentage: 50 }, { version_id: 'v00', percentage: 50 }] }] };
      if (path === '/workers/scripts/staging/versions/v1') return { resources: { ...a.staging, script: { etag: etagOf(modulesOf(a.parts ?? content(a.source))) } } };
      if (path === '/workers/scripts/staging/content/v2') return a.parts ?? content(a.source);
      if (path === '/workers/scripts/fletch-uat/settings') {
        if (a.settingsError) throw a.settingsError;
        if (!a.scripts.has('fletch-uat')) throw gone();
        return { bindings: a.scripts.get('fletch-uat').bindings };
      }
      if (path === '/r2/buckets') return method === 'GET' ? { buckets: a.buckets.map((name) => ({ name })) } : a.buckets.push(body.name);
      if (path === '/vectorize/v2/indexes') return method === 'GET' ? a.indexes.map((name) => ({ name })) : a.indexes.push(body.name);
      if (method === 'PUT' && path === '/workers/scripts/fletch-uat') {
        const metadata = JSON.parse(await body.get('metadata').text());
        const before = a.scripts.get('fletch-uat');
        const kept = metadata.keep_bindings?.includes('secret_text') ? (before?.bindings ?? []).filter((b) => b.type === 'secret_text') : [];
        const modules = [];
        for (const [name, file] of body.entries()) if (name !== 'metadata') modules.push({ name, source: await file.text() });
        a.puts.push(metadata);
        a.scripts.set('fletch-uat', { metadata, version: `t${a.puts.length}`, tag: metadata.migrations?.new_tag ?? before?.tag, bindings: [...metadata.bindings, ...kept], modules, source: await body.get(metadata.main_module).text() });
        a.versions.set(`t${a.puts.length}`, { etag: etagOf(modules), tag: metadata.annotations?.['workers/tag'] });
        return {};
      }
      if (path === '/workers/scripts/fletch-uat/subdomain') {
        if (method === 'POST') a.subdomain = body;
        return a.subdomain;
      }
      if (path === '/workers/domains?service=fletch-uat') return a.domains;
      if (path === '/workers/scripts/fletch-uat/deployments') return { deployments: [...a.versions.keys()].reverse().map((version_id) => ({ versions: [{ version_id, percentage: 100 }] })) };
      const version = /^\/workers\/scripts\/fletch-uat\/versions\/(.+)$/.exec(path)?.[1];
      if (version) {
        // Every version it made stays readable, as Cloudflare keeps them; one it never made is a 404.
        if (!a.versions.has(version)) throw gone();
        const { etag, tag } = a.versions.get(version);
        return { annotations: { 'workers/triggered_by': 'upload', ...(tag ? { 'workers/tag': tag } : {}) }, resources: { script: { etag } } };
      }
      if (method === 'PUT' && path === '/workers/scripts/fletch-ops/secrets') return a.secrets.set(body.name, body.text);
      throw new Error(`unexpected ${method} ${path}`);
    };
    return a;
  }

  it('is made once with its own bucket, index, objects and secrets, and hands the watcher its two', async () => {
    const a = account();
    const made = await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    assert.deepEqual(made, { twin: 'fletch-uat', first: true, commit: 'a'.repeat(40), modules: ['app.js'], migration: 'v1', sameCode: true });
    assert.deepEqual(a.subdomain, { enabled: false, previews_enabled: false });
    const twin = a.scripts.get('fletch-uat');
    assert.equal(twin.source, a.source);
    // Two uploads: the first wears no commit and carries the secrets and the migration; the second, after the
    // proof, adds the commit and keeps the rest.
    const [first, proven] = a.puts;
    assert.equal(a.puts.length, 2);
    const by = Object.fromEntries(first.bindings.map((b) => [b.name, b]));
    assert.deepEqual([by.AGENT_BUCKET.bucket_name, by.MEMORY_INDEX.index_name, by.TENANT_ID.text, by.DEPLOY_COMMIT.text], ['fletch-uat-agent', 'fletch-uat-memory', 'fletch-uat', UNPROVEN]);
    assert.deepEqual(by.CHAT, { type: 'durable_object_namespace', name: 'CHAT', class_name: 'Chat' });
    assert.deepEqual(first.migrations, { new_tag: 'v1', new_sqlite_classes: ['Chat'] });
    assert.deepEqual([proven.migrations, proven.keep_bindings, proven.bindings.some((b) => b.type === 'secret_text')], [undefined, ['secret_text'], false]);
    assert.deepEqual([a.label(), twin.tag, twin.bindings.find((b) => b.name === 'SETUP_TOKEN').text], ['a'.repeat(40), 'v1', by.SETUP_TOKEN.text]);
    assert.deepEqual([a.buckets.includes('fletch-uat-agent'), a.indexes.includes('fletch-uat-memory')], [true, true]);
    assert.match(by.MASTER_KEY.text, /^[\w-]{43}$/);
    assert.notEqual(by.MASTER_KEY.text, by.SETUP_TOKEN.text);
    assert.equal(a.secrets.get('UAT_SETUP'), by.SETUP_TOKEN.text);
    await loadPasskey(a.secrets.get('UAT_PASSKEY'));
    assert.equal(JSON.stringify(made).includes(by.SETUP_TOKEN.text), false);
  });

  it('refreshes by keeping its secrets and objects, adds a new object class, and refuses what it cannot copy', async () => {
    const a = account();
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    const setup = a.secrets.get('UAT_SETUP');
    a.calls.length = 0;
    a.source = 'export default { next: true };';
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'b'.repeat(40);
    a.staging.script_runtime.exports.Job = { type: 'durable-object', storage: 'sqlite' };
    a.staging.bindings.push({ type: 'durable_object_namespace', name: 'JOB', class_name: 'Job' });
    const again = await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    assert.deepEqual([again.first, again.commit, again.migration], [false, 'b'.repeat(40), 'v2']);
    const twin = a.scripts.get('fletch-uat');
    assert.equal(twin.source, a.source);
    assert.deepEqual(a.puts.at(-2).migrations, { old_tag: 'v1', new_tag: 'v2', new_sqlite_classes: ['Job'] });
    assert.deepEqual([twin.metadata.migrations, a.label()], [undefined, 'b'.repeat(40)]);
    for (const put of a.puts.slice(-2)) assert.deepEqual([put.keep_bindings, put.bindings.some((b) => b.type === 'secret_text')], [['secret_text'], false]);
    assert.equal(twin.bindings.find((b) => b.name === 'SETUP_TOKEN').text, setup);
    assert.equal(a.calls.some((c) => c.includes('/secrets') || c.startsWith('POST /r2') || c.startsWith('POST /vectorize')), false);

    // A class staging exports and binds nowhere gets no namespace, so a refresh has nothing to migrate for it.
    a.staging.script_runtime.exports.Renderer = { type: 'durable-object', storage: 'sqlite' };
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    assert.deepEqual(a.puts.slice(-2).map((put) => put.migrations), [undefined, undefined]);
    assert.equal(a.scripts.get('fletch-uat').tag, 'v2');

    // Staging deployed with --paid carries the Worker Loader and Images: the twin gets the same two, as they stand.
    a.staging.bindings.push({ type: 'worker_loader', name: 'LOADER' }, { type: 'images', name: 'IMAGES' });
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    for (const put of a.puts.slice(-2)) assert.deepEqual(put.bindings.filter((b) => ['worker_loader', 'images'].includes(b.type)), [{ type: 'worker_loader', name: 'LOADER' }, { type: 'images', name: 'IMAGES' }]);
    a.staging.bindings.splice(-2, 2);

    // Every refusal comes before the first write.
    const refuses = async (pattern, args = {}) => {
      a.calls.length = 0;
      await assert.rejects(syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait, ...args }), pattern);
      assert.deepEqual(a.writes(), []);
    };
    a.staging.bindings.push({ type: 'kv_namespace', name: 'CACHE', namespace_id: 'k' });
    await refuses(/cannot copy: kv_namespace CACHE/);
    a.staging.bindings.pop();
    a.staging.bindings.push({ type: 'secret_text', name: 'NEW_SECRET' });
    await refuses(/staging has a secret the twin lacks: NEW_SECRET/);
    a.staging.bindings.pop();
    a.staging.bindings.push({ type: 'durable_object_namespace', name: 'GHOST', class_name: 'Ghost' });
    await refuses(/does not export: Ghost/);
    a.staging.bindings.pop();
    a.serving = [{ version_id: 'v1', percentage: 50 }, { version_id: 'v0', percentage: 50 }];
    await refuses(/not serving exactly one version/);
    a.serving = [{ version_id: 'v1', percentage: 100 }];
    a.parts = ['--b', 'Content-Disposition: form-data; name="a.js"; filename="a.js"', 'Content-Type: application/javascript+module', '', 'x', '--b', 'Content-Disposition: form-data; name="b.js"; filename="b.js"', 'Content-Type: application/javascript+module', '', 'y', '--b--', ''].join('\r\n');
    await refuses(/several modules/);
    a.parts = content('x').replace('application/javascript+module', 'application/wasm');
    await refuses(/cannot copy as text: app.js/);
    a.parts = null;
    await refuses(/must be three Workers/, { watcher: 'staging' });
    const tag = a.scripts.get('fletch-uat').tag;
    a.scripts.get('fletch-uat').tag = undefined;
    await refuses(/no migration tag/);
    a.scripts.get('fletch-uat').tag = tag;
    // A failed read of the twin is not "no twin": no new keys are minted over one that stands.
    a.settingsError = Object.assign(new Error('HTTP 500'), { status: 500 });
    await refuses(/HTTP 500/);
    a.settingsError = null;
    // A custom domain on a twin that stands is found before staging's code goes anywhere near it.
    a.domains = [{ hostname: 'uat.example' }];
    await refuses(/custom domain/);
    a.domains = [];
    assert.equal(a.scripts.get('fletch-uat').source, 'export default { next: true };');
    assert.equal(a.secrets.get('UAT_SETUP'), setup);
  });

  // Cloudflare's deployment list can trail an upload by a few seconds, and a version just made can read as missing.
  // `stale` is how many reads of the list after each upload still show the version from before it; `missing` is
  // how many reads of a new version answer 404.
  function lagging(a, { stale = 0, missing = 0, absentAs = gone }) {
    const made = new Set(a.versions.keys());
    const waits = [];
    let before = null;
    let left = 0;
    const absent = new Map();
    const api = async (call) => {
      if (call.method === 'PUT' && call.path === '/workers/scripts/fletch-uat') {
        before = a.scripts.get('fletch-uat').version;
        left = stale;
        return a.api(call);
      }
      if (call.path === '/workers/scripts/fletch-uat/deployments' && left > 0) {
        left -= 1;
        return { deployments: [{ versions: [{ version_id: before, percentage: 100 }] }] };
      }
      const id = /^\/workers\/scripts\/fletch-uat\/versions\/(.+)$/.exec(call.path)?.[1];
      if (id && !made.has(id) && a.versions.has(id)) {
        const seen = absent.get(id) ?? 0;
        absent.set(id, seen + 1);
        if (seen < missing) throw absentAs();
      }
      return a.api(call);
    };
    return { api, waits, wait: async (ms) => void waits.push(ms) };
  }
  const refreshed = async () => {
    const a = account();
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    a.source = 'export default { next: true };';
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'b'.repeat(40);
    return a;
  };

  it('waits for the deployment list to show its upload before it proves the copy', async () => {
    const a = await refreshed();
    const slow = lagging(a, { stale: 2 });
    const again = await syncTwin(slow.api, { staging: 'staging', watcher: 'fletch-ops', wait: slow.wait });
    assert.deepEqual([again.commit, again.sameCode, a.label(), a.scripts.get('fletch-uat').source], ['b'.repeat(40), true, 'b'.repeat(40), a.source]);
    // Two stale reads after each of the two uploads, each waited out for two seconds.
    assert.deepEqual(slow.waits, [2000, 2000, 2000, 2000]);
  });

  it('reads a version again when it is not readable yet', async () => {
    const a = await refreshed();
    const slow = lagging(a, { missing: 1 });
    await syncTwin(slow.api, { staging: 'staging', watcher: 'fletch-ops', wait: slow.wait });
    assert.deepEqual([a.label(), slow.waits.length], ['b'.repeat(40), 2]);
  });

  it('reads a version again when Cloudflare says by its error code that it is not ready, whatever the HTTP status', async () => {
    const a = await refreshed();
    const notReady = () => Object.assign(new Error('HTTP 400'), { status: 400, codes: [100146] });
    const slow = lagging(a, { missing: 1, absentAs: notReady });
    await syncTwin(slow.api, { staging: 'staging', watcher: 'fletch-ops', wait: slow.wait });
    assert.deepEqual([a.label(), slow.waits.length], ['b'.repeat(40), 2]);
  });

  it('gives up without a commit when its upload never shows as the serving version', async () => {
    const a = await refreshed();
    const stuck = lagging(a, { stale: Number.POSITIVE_INFINITY });
    await assert.rejects(syncTwin(stuck.api, { staging: 'staging', watcher: 'fletch-ops', wait: stuck.wait }), /first upload did not show as its serving version/);
    assert.equal(a.label(), UNPROVEN);
    // Bounded: ten reads, a pause between them and none after the last.
    assert.equal(stuck.waits.length, 9);
  });

  it('says so when it is the second upload that never shows, where the twin already names the commit', async () => {
    const a = await refreshed();
    const waits = [];
    let puts = 0;
    let before = null;
    const api = async (call) => {
      if (call.method === 'PUT' && call.path === '/workers/scripts/fletch-uat') {
        puts += 1;
        before = a.scripts.get('fletch-uat').version;
        return a.api(call);
      }
      if (puts === 2 && call.path === '/workers/scripts/fletch-uat/deployments') return { deployments: [{ versions: [{ version_id: before, percentage: 100 }] }] };
      return a.api(call);
    };
    await assert.rejects(syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: async (ms) => void waits.push(ms) }), /second upload did not show as its serving version/);
    assert.deepEqual([a.label(), waits.length], ['b'.repeat(40), 9]);
  });

  it('refreshes a twin that was left serving two versions, also while the list still shows them', async () => {
    const a = await refreshed();
    const waits = [];
    let stale = 0;
    const api = async (call) => {
      if (call.method === 'PUT' && call.path === '/workers/scripts/fletch-uat') stale = 1;
      else if (call.path === '/workers/scripts/fletch-uat/deployments' && stale-- > 0) return { deployments: [{ versions: [{ version_id: 't1', percentage: 50 }, { version_id: 't2', percentage: 50 }] }] };
      return a.api(call);
    };
    await syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: async (ms) => void waits.push(ms) });
    assert.deepEqual([a.label(), a.scripts.get('fletch-uat').source, waits.length], ['b'.repeat(40), a.source, 2]);
  });

  it('proves each upload on that upload alone, however far the list trails', async () => {
    // The twin was refreshed a moment ago and staging has moved since. The list runs one whole upload behind: after
    // this run's first upload it shows the earlier run's last, which holds the old code under a commit.
    const a = await refreshed();
    const waits = [];
    const read = [];
    let behind = 't1';
    const api = async (call) => {
      if (call.method === 'PUT' && call.path === '/workers/scripts/fletch-uat') {
        behind = a.scripts.get('fletch-uat').version;
        return a.api(call);
      }
      if (call.path === '/workers/scripts/fletch-uat/deployments' && behind) {
        const versions = [{ version_id: behind, percentage: 100 }];
        behind = null;
        return { deployments: [{ versions }] };
      }
      const id = /versions\/(t\d+)$/.exec(call.path)?.[1];
      if (id) read.push(id);
      return a.api(call);
    };
    const again = await syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: async (ms) => void waits.push(ms) });
    assert.deepEqual([again.sameCode, a.label(), a.scripts.get('fletch-uat').source], [true, 'b'.repeat(40), a.source]);
    // Each proof ends on its own upload: t3 for the first, t4 for the second.
    assert.deepEqual([read.at(-1), read.includes('t3'), waits.length], ['t4', true, 2]);
  });

  it('refuses a twin whose upload shares its traffic with another version', async () => {
    const a = await refreshed();
    const api = async (call) => {
      if (call.path === '/workers/scripts/fletch-uat/deployments' && a.puts.length > 2) return { deployments: [{ versions: [{ version_id: a.scripts.get('fletch-uat').version, percentage: 50 }, { version_id: 't2', percentage: 50 }] }] };
      return a.api(call);
    };
    await assert.rejects(syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait }), /fletch-uat is not serving exactly one version/);
    assert.equal(a.label(), UNPROVEN);
  });

  it('says which upload held other code than staging serves', async () => {
    const a = await refreshed();
    // Staging deploys between the read of its version and the read of its content: the copy is of newer code.
    const api = async (call) => {
      const answer = await a.api(call);
      if (call.path === '/workers/scripts/staging/versions/v1') a.source = 'export default { newer: true };';
      return answer;
    };
    await assert.rejects(syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait }), /after its first upload the twin's code is not the code staging serves/);
    assert.equal(a.label(), UNPROVEN);
  });

  it('passes on a missing staging as the error it is', async () => {
    const a = await refreshed();
    const api = async (call) => {
      if (call.path === '/workers/scripts/staging/deployments') throw gone();
      return a.api(call);
    };
    await assert.rejects(syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait }), /HTTP 404/);
    assert.deepEqual(a.writes().filter((c) => c.startsWith('PUT /workers/scripts/fletch-uat')).length, 2);
  });

  it('waits for a first twin whose deployment list is still empty or missing', async () => {
    const a = account();
    const waits = [];
    const answers = [() => ({ deployments: [] }), () => Promise.reject(gone())];
    const api = async (call) => (call.path === '/workers/scripts/fletch-uat/deployments' && answers.length ? answers.shift()() : a.api(call));
    const made = await syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: async (ms) => void waits.push(ms) });
    assert.deepEqual([made.first, a.label(), waits.length], [true, 'a'.repeat(40), 2]);
  });

  for (const [what, failing] of [['the list of what the twin serves', /^\/workers\/scripts\/fletch-uat\/deployments$/], ["the upload's version", /^\/workers\/scripts\/fletch-uat\/versions\//]]) {
    it(`stops at once on an error that is not a missing version, from ${what}`, async () => {
      const a = await refreshed();
      const waits = [];
      const broken = Object.assign(new Error('HTTP 500'), { status: 500, codes: [10013] });
      const api = async (call) => {
        if (failing.test(call.path) && a.puts.length > 2) throw broken;
        return a.api(call);
      };
      await assert.rejects(syncTwin(api, { staging: 'staging', watcher: 'fletch-ops', wait: async (ms) => void waits.push(ms) }), /HTTP 500/);
      assert.deepEqual([a.label(), waits.length], [UNPROVEN, 0]);
    });
  }

  it('copies several modules when told which is the main one, and leaves an unproven twin without a commit', async () => {
    const a = account();
    const two = (second) => ['--b', 'Content-Disposition: form-data; name="a.js"; filename="a.js"', 'Content-Type: application/javascript+module', '', a.source, '--b', 'Content-Disposition: form-data; name="b.js"; filename="b.js"', 'Content-Type: application/javascript+module', '', second, '--b--', ''].join('\r\n');
    a.parts = two('y');
    const made = await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', mainModule: 'a.js', wait: noWait });
    assert.deepEqual([made.modules, a.scripts.get('fletch-uat').metadata.main_module, a.label()], [['a.js', 'b.js'], 'a.js', 'a'.repeat(40)]);
    assert.deepEqual(a.scripts.get('fletch-uat').modules.map((m) => m.source), [a.source, 'y']);

    const api = a.api;
    const sync = (through) => syncTwin(through, { staging: 'staging', watcher: 'fletch-ops', mainModule: 'a.js', wait: noWait });
    // The content read and the serving version disagree (an upload landed between them): the twin holds code that
    // is not what staging serves, and must not answer with staging's commit.
    const drifted = async (call) => (call.path === '/workers/scripts/staging/content/v2' ? two('z') : api(call));
    await assert.rejects(sync(drifted), /not the code staging serves/);
    assert.deepEqual([a.label(), a.scripts.get('fletch-uat').modules[1].source], [UNPROVEN, 'z']);
    await sync(api);
    assert.equal(a.label(), 'a'.repeat(40));

    const open = async (call) => (call.method === 'GET' && call.path.endsWith('/subdomain') ? { enabled: true, previews_enabled: false } : api(call));
    await assert.rejects(sync(open), /still has a workers.dev address/);
    assert.equal(a.label(), UNPROVEN);
    // A domain that appears during the run is caught by the read-back, again before the twin gets its commit.
    await sync(api);
    let reads = 0;
    const late = async (call) => {
      if (!call.path.startsWith('/workers/domains')) return api(call);
      reads += 1;
      return reads > 1 ? [{ hostname: 'uat.example' }] : api(call);
    };
    await assert.rejects(sync(late), /custom domain/);
    assert.equal(a.label(), UNPROVEN);
  });

  // The watcher's own refresh (refresh.mjs, D-0049) over the account above, reached the way the watcher reaches the
  // API: by fetch, on its own token. The fake Cloudflare puts the token and the account id in every error it gives,
  // so a refresh that echoed one would carry it out.
  const TOKEN = `planted-${'t0k3n'.repeat(8)}`;
  const ACCOUNT = '0123456789abcdef'.repeat(2);
  const refreshEnv = { UAT_REFRESH_TOKEN: TOKEN, UAT_REFRESH_ACCOUNT: ACCOUNT };
  // What Cloudflare refuses a token scoped to two Workers: the watcher's own Worker, the account's R2, D1 and
  // tokens, and the account's Worker domains (no per-Worker permission reads that list; the first live refresh
  // on 2026-12-15 got a 403 there).
  const NARROW = ['/workers/scripts/fletch-ops', '/r2/', '/d1/', '/tokens', '/workers/domains'];
  // `open`: refused paths this token may read after all; `answers`: a status (or 'none', no answer) for one path;
  // `vanish`: the twin is deleted right after the first read of its settings, between the reach check and the refresh.
  function cloud(a, { refuse = [], throwOn = null, open = [], answers = {}, vanish = false } = {}) {
    let gone = !vanish;
    return async (url, init) => {
      if (throwOn !== null && url.includes(throwOn)) throw new TypeError(`fetch failed for ${url} with Bearer ${TOKEN}`);
      assert.equal(init.headers.authorization, `Bearer ${TOKEN}`);
      const u = new URL(url);
      const prefix = `/client/v4/accounts/${ACCOUNT}`;
      assert.ok(u.pathname.startsWith(prefix), u.pathname);
      const path = `${u.pathname.slice(prefix.length).replace('/fletch-pv-1/', '/staging/')}${u.search}`;
      const no = (status) => Response.json({ success: false, errors: [{ code: 10000, message: `refused ${TOKEN} on account ${ACCOUNT}` }] }, { status });
      if (answers[path] === 'none') throw new TypeError(`no answer from ${url} for Bearer ${TOKEN}`);
      if (answers[path]) return no(answers[path]);
      if (open.includes(path)) return Response.json({ success: true, result: {} });
      if (refuse.includes(path) || NARROW.some((p) => path.startsWith(p))) return no(403);
      try {
        const body = init.body instanceof FormData ? init.body : init.body ? JSON.parse(init.body) : undefined;
        const result = await a.api({ method: init.method, path, body });
        if (!gone && path === '/workers/scripts/fletch-uat/settings') {
          gone = true;
          a.scripts.delete('fletch-uat');
        }
        return typeof result === 'string' ? new Response(result) : Response.json({ success: true, result: result ?? null });
      } catch (e) {
        return no(e.status ?? 500);
      }
    };
  }
  const leaks = (x) => [TOKEN, ACCOUNT].filter((v) => JSON.stringify(x).includes(v));

  it("refreshes on the watcher's own token, held to Editor on the twin and read on staging, and never makes a twin", async () => {
    const a = account();
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    a.calls.length = 0;
    a.source = 'export default { moved: true };';
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'c'.repeat(40);
    const done = await refreshTwin(refreshEnv, { fetch: cloud(a), wait: noWait });
    assert.deepEqual(done, { ok: true, commit: 'c'.repeat(40), code: null, error: null });
    assert.deepEqual([a.label(), a.scripts.get('fletch-uat').source], ['c'.repeat(40), a.source]);
    assert.equal(a.calls.some((c) => c.includes('/secrets') || c.startsWith('POST /r2') || c.startsWith('POST /vectorize')), false, a.calls.join('\n'));
    // It asks for nothing a token scoped to the two Workers is refused: no read of the account's Worker domains.
    assert.equal(a.calls.some((c) => c.includes('/workers/domains')), false, a.calls.join('\n'));
    // The workers.dev address is still turned off and read back on every refresh.
    assert.deepEqual(a.calls.filter((c) => c.endsWith('/fletch-uat/subdomain')), ['POST /workers/scripts/fletch-uat/subdomain', 'GET /workers/scripts/fletch-uat/subdomain']);

    // Each refusal comes before the first write, says what it is in its own words, and carries no secret.
    const refused = async (opts, code, pattern) => {
      a.calls.length = 0;
      const r = await refreshTwin(refreshEnv, { fetch: cloud(a, opts), wait: noWait });
      assert.deepEqual([r.ok, r.code, leaks(r)], [false, code, []], JSON.stringify(r));
      assert.match(r.error, pattern);
      assert.deepEqual(a.writes(), []);
    };
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'd'.repeat(40);
    // Each path the token must be refused, written out here and not read from refresh.mjs, so dropping one probe
    // fails: a token that reaches that path alone is too wide, and any answer to it but a refusal stops the refresh.
    const PROBES = ['/workers/scripts/fletch-ops/settings', '/r2/buckets', '/d1/database', '/tokens'];
    await refused({ open: PROBES }, 'TWIN_TOKEN_WIDE', /can GET /);
    for (const path of PROBES) {
      await refused({ open: [path] }, 'TWIN_TOKEN_WIDE', new RegExp(`can GET ${path.replace(/\//g, '\\/')},`));
      for (const answer of [500, 429, 404, 'none']) {
        await refused({ answers: { [path]: answer } }, 'TWIN_TOKEN_UNCHECKED', new RegExp(`GET ${path.replace(/\//g, '\\/')} answered ${answer === 'none' ? 'nothing' : answer}, not a refusal`));
      }
    }
    // 401 is a refusal as much as 403.
    a.calls.length = 0;
    const r401 = await refreshTwin(refreshEnv, { fetch: cloud(a, { answers: { '/tokens': 401 } }), wait: noWait });
    assert.deepEqual([r401.ok, r401.commit], [true, 'd'.repeat(40)]);
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'e'.repeat(40);
    await refused({ refuse: ['/workers/scripts/staging/deployments'] }, 'TWIN_TOKEN_SHORT', /cannot GET \/workers\/scripts\/fletch-pv-1\/deployments \(403\)/);
    // Every read a refresh makes before its first write is checked first: the account's Worker list (for the twin's
    // migration tag) and staging's code, refused, are a short token before any try, named, with nothing written.
    await refused({ refuse: ['/workers/scripts'] }, 'TWIN_TOKEN_SHORT', /^the token cannot GET \/workers\/scripts \(403\)$/);
    await refused({ refuse: ['/workers/scripts/staging/content/v2'] }, 'TWIN_TOKEN_SHORT', /cannot GET \/workers\/scripts\/fletch-pv-1\/content\/v2 \(403\)/);
    await refused({ throwOn: '' }, 'TWIN_TOKEN_SHORT', /cannot GET/);
    // An error that is not the refresh's own is never quoted: the fetch's message holds the URL and the token.
    await refused({ throwOn: '/versions/' }, 'TWIN_REFRESH_FAILED', /^the refresh stopped on an error of its own$/);
    // A twin that goes between the reach check and the refresh is not made anew: the refresh runs refresh-only.
    await refused({ vanish: true }, 'TWIN_REFRESH_FAILED', /^twin: there is no twin to refresh/);
    assert.equal(a.scripts.has('fletch-uat'), false);
    await refused({}, 'TWIN_GONE', /make it by hand/);
    // syncTwin on its own refuses to make a twin in refresh-only mode, before it writes anything.
    a.calls.length = 0;
    await assert.rejects(syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', refreshOnly: true, wait: noWait }), /no twin to refresh/);
    assert.deepEqual(a.writes(), []);
  });

  it("leaves the copy without staging's commit when a refresh on the watcher's token reads the workers.dev address back as on", async () => {
    const a = account();
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops', wait: noWait });
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'c'.repeat(40);
    const through = cloud(a);
    const stillOn = async (url, init) => (init.method === 'GET' && url.endsWith('/fletch-uat/subdomain') ? Response.json({ success: true, result: { enabled: true, previews_enabled: false } }) : through(url, init));
    const r = await refreshTwin(refreshEnv, { fetch: stillOn, wait: noWait });
    assert.deepEqual([r.ok, r.commit, r.code, leaks(r)], [false, null, 'TWIN_REFRESH_FAILED', []], JSON.stringify(r));
    assert.match(r.error, /still has a workers.dev address/);
    assert.equal(a.label(), UNPROVEN);
  });

  it('reads the modules out of the multipart content the API returns', () => {
    assert.deepEqual(modulesOf(content('a\r\n\r\nb')), [{ name: 'app.js', type: 'application/javascript+module', source: 'a\r\n\r\nb' }]);
    assert.throws(() => modulesOf('not multipart'), /not multipart/);
  });
});

describe('one real model turn on the twin', () => {
  const env = async (twin, extra = {}) => ({ UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's', ...extra });
  const socketCalls = (twin) => twin.seen.filter((l) => / \/chats\/[^/]+\/ws$/.test(l)).length;

  it('sends nothing to the model while UAT_MODEL_TURN is not exactly "on", whatever the caller asks', async () => {
    for (const value of [undefined, '', 'true', 'ON', 'on ', 'yes']) {
      const twin = fakeTwin({ setup: 's' });
      const run = await signedInRun(await env(twin, value === undefined ? {} : { UAT_MODEL_TURN: value }), { deep: () => true, reply: () => true });
      assert.deepEqual([run.ok, run.reply, twin.sends.length, socketCalls(twin)], [true, null, 0, 0], `UAT_MODEL_TURN=${JSON.stringify(value)}`);
    }
    const twin = fakeTwin({ setup: 's' });
    assert.equal((await modelTurn({ UAT: twin }, { origin: ORIGIN, cookie: 'c', chatId: 'x', call: () => assert.fail('no call') })).code, 'REPLY_OFF');
    assert.deepEqual(twin.seen, [], 'off, it opens no socket at all');
  });

  it('switched on, sends one turn when asked and passes on a reply the ledger shows, keeping the model and never the words', async () => {
    const twin = fakeTwin({ setup: 's' });
    const on = await env(twin, { UAT_MODEL_TURN: 'on' });
    await signedInRun(on);
    const asked = [];
    const run = await signedInRun(on, { reply: (commit) => asked.push(commit) > 0 });
    assert.deepEqual(asked, ['a'.repeat(40)]);
    assert.deepEqual(run.reply, { ok: true, code: null, model: 'muse-ember-1.1', provider: 'meta', at: 1765700001 });
    assert.deepEqual([run.ok, run.failed, twin.sends, twin.closed], [true, null, [REPLY_TEXT], 1]);
    assert.ok(run.steps.some((s) => s.name === 'opens_a_chat'), 'a chat is opened for the turn even when the writing step was not asked for');
    assert.equal(twin.sessions.size, 0);
    assert.doesNotMatch(JSON.stringify(run), /pong|ops watcher checking/);
    const unasked = await signedInRun(on, { reply: () => false });
    assert.deepEqual([unasked.reply, twin.sends.length], [null, 1]);
  });

  it('fails a turn that fails, ends empty, leaves no ok call, closes, never ends or lands on a refreshed twin, and the walk still signs out', async () => {
    const cases = { failed: 'MODEL_CALL_FAILED', empty: 'REPLY_EMPTY', unrecorded: 'REPLY_NOT_IN_LEDGER', closes: 'REPLY_SOCKET_CLOSED', silent: 'REPLY_TIMEOUT', refreshed: 'REPLY_TWIN_CHANGED', blind: 'REPLY_HEALTH_UNREAD' };
    for (const [reply, code] of Object.entries(cases)) {
      const twin = fakeTwin({ setup: 's', reply });
      const run = await signedInRun(await env(twin, { UAT_MODEL_TURN: 'on' }), { reply: () => true, replyMs: 50 });
      assert.deepEqual([run.reply.ok, run.reply.code, run.reply.model], [false, code, null], reply);
      assert.deepEqual([run.ok, run.steps.at(-1).name, twin.sessions.size], [true, 'old_session_is_refused', 0], reply);
    }
  });
  it('asks for no turn on a twin that cannot name its commit, and keeps no model name that is not one', async () => {
    const twin = fakeTwin({ setup: 's', commit: null });
    const asked = [];
    const run = await signedInRun(await env(twin, { UAT_MODEL_TURN: 'on' }), { reply: async (c) => asked.push(c) > 0 });
    assert.deepEqual([asked, run.reply, twin.sends.length], [[], null, 0]);
    const nameless = fakeTwin({ setup: 's', reply: 'nameless' });
    const named = await signedInRun(await env(nameless, { UAT_MODEL_TURN: 'on' }), { reply: async () => true });
    assert.deepEqual([named.reply.ok, named.reply.model], [true, null]);
    // The status page is public: a name with markup, a mention, a space or a line break, or past its length, shows as null.
    const odd = [
      ['<img src=x>', 'meta', null, 'meta'],
      ['muse @kyle', 'meta', null, 'meta'],
      ['muse-ember-1.1\nok', 'meta', null, 'meta'],
      ['m'.repeat(81), 'meta', null, 'meta'],
      ['muse-ember-1.1', 'p'.repeat(41), 'muse-ember-1.1', null],
    ];
    for (const [model, provider, shownModel, shownProvider] of odd) {
      const run = await signedInRun(await env(fakeTwin({ setup: 's', model, provider }), { UAT_MODEL_TURN: 'on' }), { reply: async () => true });
      assert.deepEqual([run.reply.ok, run.reply.model, run.reply.provider], [true, shownModel, shownProvider], model);
    }
    const plain = await signedInRun(await env(fakeTwin({ setup: 's', model: 'meta/muse-ember-1.1:fast', provider: 'workers-ai' }), { UAT_MODEL_TURN: 'on' }), { reply: async () => true });
    assert.deepEqual([plain.reply.model, plain.reply.provider], ['meta/muse-ember-1.1:fast', 'workers-ai']);
  });

  it('reads the ledger on every walk however long it has grown', async () => {
    const twin = fakeTwin({ setup: 's' });
    for (let i = 0; i < 400; i++) twin.ledger.push({ runId: `r${i}`, route: 'chat', status: 'ok', model: 'muse-ember-1.1', provider: 'meta', outputTokens: 40, at: 1765700000000 + i });
    assert.ok(JSON.stringify({ calls: twin.ledger }).length > 20_000);
    const run = await signedInRun(await env(twin));
    assert.deepEqual([run.ok, run.failed], [true, null]);
  });
});
