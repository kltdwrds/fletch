import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { authenticate, b64u, derSignature, loadPasskey, register } from './ops-watcher/passkey.mjs';
import { modulesOf, syncTwin } from './ops-watcher/twin.mjs';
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
function fakeTwin({ setup, commit = 'a'.repeat(40), broken = null }) {
  const twin = { passkey: null, sessions: new Set(), challenges: new Map(), chats: 0, seen: [] };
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
    if (path === '/health') return json({ ok: true, deploy: commit });
    if (method !== 'GET' && init.headers?.origin !== ORIGIN) return json({ code: 'LOGIN_ORIGIN' }, 403);
    if (path === '/login/register/options' || path === '/login/options') {
      if (path === '/login/options' && !twin.passkey) return json({ ok: false, code: 'LOGIN_NOT_REGISTERED' }, 400);
      if (path === '/login/register/options' && (twin.passkey || body.setup !== setup)) return json({ ok: false, code: 'LOGIN_SETUP_REQUIRED' }, 403);
      const challengeId = challenge();
      twin.challenges.set(challengeId, challenge());
      return json({ ok: true, challengeId, options: { challenge: twin.challenges.get(challengeId) } });
    }
    if (path === '/login/register/verify') {
      if (body.setup !== setup) return json({ ok: false, code: 'LOGIN_SETUP_REQUIRED' }, 403);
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
    if (path === '/ledger/calls') return json({ calls: [] });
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
    assert.deepEqual(first.steps.map((s) => s.name), ['health', 'signed_out_is_refused', 'register_options', 'register', 'sign_in_options', 'sign_in', 'who_am_i', 'home_page', 'ledger_reads', 'opens_a_chat', 'sign_out', 'old_session_is_refused']);
    assert.equal(twin.sessions.size, 0);
    assert.equal(JSON.stringify(first).includes('never-keep-this'), false);

    const second = await signedInRun(env);
    assert.equal(second.ok, true);
    assert.equal(second.steps.some((s) => s.name === 'register' || s.name === 'opens_a_chat'), false);
    assert.equal(twin.chats, 1);
  });

  it('names the step that failed and stops there', async () => {
    const wrongSetup = await signedInRun({ UAT: fakeTwin({ setup: 'right' }), UAT_PASSKEY: await newKey(), UAT_SETUP: 'wrong' });
    assert.deepEqual([wrongSetup.ok, wrongSetup.failed, wrongSetup.steps.at(-1).code], [false, 'register_options', 'LOGIN_SETUP_REQUIRED']);

    const twin = fakeTwin({ setup: 's', broken: '/ledger/calls' });
    const env = { UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' };
    const run = await signedInRun(env);
    assert.deepEqual([run.ok, run.failed, run.steps.at(-1).status], [false, 'ledger_reads', 500]);

    // A twin that already has a passkey refuses any other key.
    const other = await signedInRun({ UAT: twin, UAT_PASSKEY: await newKey(), UAT_SETUP: 's' });
    assert.deepEqual([other.ok, other.failed], [false, 'sign_in']);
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

  /** A Cloudflare account small enough to read: scripts, their uploads and secrets, buckets and indexes. */
  function account() {
    const a = { scripts: new Map(), buckets: ['fletch-pv-1-agent'], indexes: ['fletch-pv-1-memory'], secrets: new Map(), calls: [], staging: resources(), source: 'export default {};\n// é' };
    a.api = async ({ method, path, body }) => {
      a.calls.push(`${method} ${path}`);
      if (path === '/workers/scripts') return [...a.scripts.keys()].map((id) => ({ id, migration_tag: a.scripts.get(id).tag }));
      if (path === '/workers/scripts/staging/versions') return { items: [{ id: 'v1' }] };
      if (path === '/workers/scripts/staging/versions/v1') return { resources: a.staging };
      if (path === '/workers/scripts/staging/content/v2') return content(a.source);
      if (path === '/workers/scripts/fletch-uat/settings') return { bindings: a.scripts.get('fletch-uat').bindings };
      if (path === '/r2/buckets') return method === 'GET' ? { buckets: a.buckets.map((name) => ({ name })) } : a.buckets.push(body.name);
      if (path === '/vectorize/v2/indexes') return method === 'GET' ? a.indexes.map((name) => ({ name })) : a.indexes.push(body.name);
      if (method === 'PUT' && path === '/workers/scripts/fletch-uat') {
        const metadata = JSON.parse(await body.get('metadata').text());
        const before = a.scripts.get('fletch-uat');
        const kept = metadata.keep_bindings?.includes('secret_text') ? (before?.bindings ?? []).filter((b) => b.type === 'secret_text') : [];
        a.scripts.set('fletch-uat', { metadata, tag: metadata.migrations?.new_tag ?? before?.tag, bindings: [...metadata.bindings, ...kept], source: await body.get(metadata.main_module).text() });
        return {};
      }
      if (path === '/workers/scripts/fletch-uat/subdomain') return {};
      if (method === 'PUT' && path === '/workers/scripts/fletch-ops/secrets') return a.secrets.set(body.name, body.text);
      throw new Error(`unexpected ${method} ${path}`);
    };
    return a;
  }

  it('is made once with its own bucket, index, objects and secrets, and hands the watcher its two', async () => {
    const a = account();
    const made = await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops' });
    assert.deepEqual(made, { twin: 'fletch-uat', first: true, commit: 'a'.repeat(40), modules: ['app.js'], migration: 'v1' });
    const twin = a.scripts.get('fletch-uat');
    assert.equal(twin.source, a.source);
    const by = Object.fromEntries(twin.metadata.bindings.map((b) => [b.name, b]));
    assert.deepEqual([by.AGENT_BUCKET.bucket_name, by.MEMORY_INDEX.index_name, by.TENANT_ID.text, by.DEPLOY_COMMIT.text], ['fletch-uat-agent', 'fletch-uat-memory', 'fletch-uat', 'a'.repeat(40)]);
    assert.deepEqual(by.CHAT, { type: 'durable_object_namespace', name: 'CHAT', class_name: 'Chat' });
    assert.deepEqual(twin.metadata.migrations, { new_tag: 'v1', new_sqlite_classes: ['Chat'] });
    assert.deepEqual([a.buckets.includes('fletch-uat-agent'), a.indexes.includes('fletch-uat-memory')], [true, true]);
    assert.match(by.MASTER_KEY.text, /^[\w-]{43}$/);
    assert.notEqual(by.MASTER_KEY.text, by.SETUP_TOKEN.text);
    assert.equal(a.secrets.get('UAT_SETUP'), by.SETUP_TOKEN.text);
    await loadPasskey(a.secrets.get('UAT_PASSKEY'));
    assert.equal(JSON.stringify(made).includes(by.SETUP_TOKEN.text), false);
  });

  it('refreshes by keeping its secrets and objects, adds a new object class, and refuses what it cannot copy', async () => {
    const a = account();
    await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops' });
    const setup = a.secrets.get('UAT_SETUP');
    a.calls.length = 0;
    a.source = 'export default { next: true };';
    a.staging.bindings.find((b) => b.name === 'DEPLOY_COMMIT').text = 'b'.repeat(40);
    a.staging.script_runtime.exports.Job = { type: 'durable-object', storage: 'sqlite' };
    a.staging.bindings.push({ type: 'durable_object_namespace', name: 'JOB', class_name: 'Job' });
    const again = await syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops' });
    assert.deepEqual([again.first, again.commit, again.migration], [false, 'b'.repeat(40), 'v2']);
    const twin = a.scripts.get('fletch-uat');
    assert.equal(twin.source, a.source);
    assert.deepEqual(twin.metadata.migrations, { old_tag: 'v1', new_tag: 'v2', new_sqlite_classes: ['Job'] });
    assert.deepEqual(twin.metadata.keep_bindings, ['secret_text']);
    assert.equal(twin.metadata.bindings.some((b) => b.type === 'secret_text'), false);
    assert.equal(twin.bindings.find((b) => b.name === 'SETUP_TOKEN').text, setup);
    assert.equal(a.calls.some((c) => c.includes('/secrets') || c.startsWith('POST /r2') || c.startsWith('POST /vectorize')), false);

    a.staging.bindings.push({ type: 'kv_namespace', name: 'CACHE', namespace_id: 'k' });
    await assert.rejects(syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops' }), /cannot copy: kv_namespace CACHE/);
    a.staging.bindings.pop();
    a.staging.bindings.push({ type: 'secret_text', name: 'NEW_SECRET' });
    await assert.rejects(syncTwin(a.api, { staging: 'staging', watcher: 'fletch-ops' }), /staging has a secret the twin lacks: NEW_SECRET/);
    assert.equal(a.scripts.get('fletch-uat').source, 'export default { next: true };');
  });

  it('reads the modules out of the multipart content the API returns', () => {
    assert.deepEqual(modulesOf(content('a\r\n\r\nb')), [{ name: 'app.js', type: 'application/javascript+module', source: 'a\r\n\r\nb' }]);
    assert.throws(() => modulesOf('not multipart'), /not multipart/);
  });
});
