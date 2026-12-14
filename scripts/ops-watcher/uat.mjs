// The signed-in check: the watcher signs in to the UAT twin with its own passkey and walks what a signed-in person
// reaches. The twin is a Worker holding the code staging runs and a tenant of its own, with no public address; the
// watcher reaches it through the `UAT` service binding, so the host below is never resolved. Each step records a
// name, a status and a refusal code only: a response body can carry a recovery code, and none is ever kept.
import { authenticate, loadPasskey, register } from './passkey.mjs';
import { modelTurn, REPLY_MS, replyOn } from './reply.mjs';

export const ORIGIN = 'https://fletch-uat.invalid';
const RP_ID = new URL(ORIGIN).hostname;
const SESSION = /(?:^|,\s*)(fletch_session=[^;,]+)/;

async function call(env, method, path, { cookie, body, html } = {}) {
  const headers = { accept: html ? 'text/html' : 'application/json' };
  if (cookie) headers.cookie = cookie;
  if (method !== 'GET') {
    headers.origin = ORIGIN;
    headers['content-type'] = 'application/json';
  }
  const r = await env.UAT.fetch(`${ORIGIN}${path}`, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}), redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const text = (await r.text()).slice(0, 20000);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: r.status, json, type: r.headers.get('content-type') ?? '', location: r.headers.get('location'), cookie: SESSION.exec(r.headers.get('set-cookie') ?? '')?.[1] ?? null };
}

/** Signed out, a private route answers 401 or sends the browser to the login page. */
const refused = (r) => r.status === 401 || (r.status === 302 && String(r.location ?? '').startsWith('/login'));
const TAKEN = 'LOGIN_ALREADY_REGISTERED';
const codeOf = (r) => (typeof r.json?.code === 'string' ? r.json.code.slice(0, 60) : null);

const wrote = (steps) => steps.some((s) => s.name === 'opens_a_chat' && s.ok);

/**
 * One signed-in run. `deep(commit)` says whether to add the step that writes (opening a chat), which the watcher
 * asks for once per commit the twin serves; a run that registers the twin's first passkey adds it unasked.
 * `reply(commit)` resolves true when the caller has claimed one real model turn in that chat on `commit`
 * (reply.mjs): the caller records the try before this run spends it. It is asked only while UAT_MODEL_TURN is "on"
 * and the twin names its commit; off, no turn is sent and no chat socket is opened whatever it says. A twin that
 * names another commit after the turn fails it with REPLY_TWIN_CHANGED (REPLY_HEALTH_UNREAD when it cannot be read),
 * so a reply is never filed under code that did not give it.
 * Returns `{ ok, commit, failed, steps, deep, reply }`; the first step that fails ends the run and names itself in
 * `failed`, `deep` says whether the step that writes ran and passed, and `reply` is the turn's
 * `{ ok, code, model, provider, at }`, or null when none was sent. A failed turn does not fail the walk.
 */
export async function signedInRun(env, { deep = () => false, reply = () => false, replyMs = REPLY_MS } = {}) {
  const steps = [];
  let commit = null;
  let session = null;
  let answer = null;
  // A twin this run registered on is new: the step that writes runs on it whatever ran on that commit before.
  let fresh = false;
  const step = (name, ok, r) => {
    steps.push({ name, ok, status: r?.status ?? null, code: r ? codeOf(r) : null });
    if (!ok) throw new Error(name);
  };
  try {
    const key = await loadPasskey(env.UAT_PASSKEY);
    const ceremony = (challenge) => ({ rpId: RP_ID, origin: ORIGIN, challenge });

    const health = await call(env, 'GET', '/health');
    commit = typeof health.json?.deploy === 'string' && /^[0-9a-f]{40}$/.test(health.json.deploy) ? health.json.deploy : null;
    step('health', health.status === 200 && health.json?.ok === true, health);

    const gate = await call(env, 'GET', '/me');
    step('signed_out_is_refused', refused(gate), gate);

    let options = await call(env, 'POST', '/login/options');
    if (codeOf(options) === 'LOGIN_NOT_REGISTERED') {
      // A new twin: the first passkey, with the twin's setup token, then out again so every run signs in. Another
      // run may register the same passkey a moment sooner; then this one goes straight on to sign in.
      const offered = await call(env, 'POST', '/login/register/options', { body: { setup: env.UAT_SETUP } });
      if (codeOf(offered) !== TAKEN) {
        step('register_options', offered.status === 200 && typeof offered.json?.options?.challenge === 'string', offered);
        const credential = await register(key, ceremony(offered.json.options.challenge));
        const made = await call(env, 'POST', '/login/register/verify', { body: { challengeId: offered.json.challengeId, credential, setup: env.UAT_SETUP } });
        if (codeOf(made) !== TAKEN) {
          session = made.cookie;
          step('register', made.status === 200 && !!made.cookie, made);
          const left = await call(env, 'POST', '/logout', { cookie: session });
          if (left.status === 204) session = null;
          step('register_sign_out', left.status === 204, left);
          fresh = true;
        }
      }
      options = await call(env, 'POST', '/login/options');
    }
    step('sign_in_options', options.status === 200 && typeof options.json?.options?.challenge === 'string', options);
    const credential = await authenticate(key, ceremony(options.json.options.challenge));
    const signedIn = await call(env, 'POST', '/login/verify', { body: { challengeId: options.json.challengeId, credential } });
    session = signedIn.cookie;
    step('sign_in', signedIn.status === 200 && !!signedIn.cookie, signedIn);
    const cookie = session;

    const me = await call(env, 'GET', '/me', { cookie });
    step('who_am_i', me.status === 200 && typeof me.json?.person === 'string' && me.json.person.includes('@') && typeof me.json?.tenant === 'string', me);

    const page = await call(env, 'GET', '/', { cookie, html: true });
    step('home_page', page.status === 200 && /text\/html/i.test(page.type), page);

    // The ledger route answers a signed-in person with the shape the model check reads. Filtered to a run nobody has,
    // its answer stays small however many calls the twin has made, so a long ledger is never cut into broken JSON.
    const ledger = await call(env, 'GET', '/ledger/calls?run=ops-watcher-probe', { cookie });
    step('ledger_reads', ledger.status === 200 && Array.isArray(ledger.json?.calls), ledger);

    // The model turn needs a chat of its own, so asking for one adds the step that writes.
    const turn = replyOn(env) && !!commit && (await Promise.resolve(reply(commit)).catch(() => false)) === true;
    if (fresh || turn || deep(commit)) {
      const chat = await call(env, 'POST', '/chats', { cookie });
      step('opens_a_chat', chat.status === 201 && typeof chat.json?.chatId === 'string', chat);
      if (turn) {
        answer = await modelTurn(env, { origin: ORIGIN, cookie, chatId: chat.json.chatId, call, ms: replyMs }).catch((e) => ({ ok: false, code: `REPLY_${String(e?.name ?? 'ERROR').toUpperCase()}`.slice(0, 60), model: null, provider: null, at: null }));
        const after = await call(env, 'GET', '/health').catch(() => null);
        const now = typeof after?.json?.deploy === 'string' ? after.json.deploy : null;
        if (now !== commit) answer = { ok: false, code: now ? 'REPLY_TWIN_CHANGED' : 'REPLY_HEALTH_UNREAD', model: null, provider: null, at: null };
      }
    }

    const out = await call(env, 'POST', '/logout', { cookie });
    if (out.status === 204) session = null;
    step('sign_out', out.status === 204, out);
    const after = await call(env, 'GET', '/me', { cookie });
    step('old_session_is_refused', refused(after), after);
    return { ok: true, commit, failed: null, steps, deep: wrote(steps), reply: answer };
  } catch (e) {
    const failed = steps.find((s) => !s.ok)?.name ?? 'error';
    if (failed === 'error') steps.push({ name: 'error', ok: false, status: null, code: String(e?.name ?? 'Error').slice(0, 60) });
    // A run that stops while signed in still signs out, so a failure leaves no session behind.
    if (session) await call(env, 'POST', '/logout', { cookie: session }).catch(() => null);
    return { ok: false, commit, failed, steps, deep: wrote(steps), reply: answer };
  }
}
