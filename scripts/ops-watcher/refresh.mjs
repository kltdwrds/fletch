// The twin follows staging by itself (D-0049): a scheduled check that finds the twin on another commit than staging
// runs `syncTwin` (twin.mjs) with a Cloudflare token of the watcher's own, held only as its secrets UAT_REFRESH_TOKEN
// and UAT_REFRESH_ACCOUNT. The token is Editor on the twin and read-only on staging's Worker, nothing more; before each
// refresh it is held to that (`reach`), and a refresh only refreshes: making the twin stays a hand step (runbook
// step 8). Neither secret ever leaves this module: what it returns is a code and a message of its own words, with
// both values cut out again, so nothing a failure or Cloudflare says reaches /status, a log or the database.
import { syncTwin, TWIN } from './twin.mjs';

/** The staging Worker the twin copies, and the watcher's own name (syncTwin's, for its first make only). */
export const STAGING_WORKER = 'fletch-pv-1';
export const WATCHER = 'fletch-ops';
const API = 'https://api.cloudflare.com/client/v4';
const CALL_MS = 30_000;

/** On when both secrets are set: a token and a 32-hex account id. */
export const refreshOn = (env) => typeof env.UAT_REFRESH_TOKEN === 'string' && env.UAT_REFRESH_TOKEN.length >= 20 && /^[0-9a-f]{32}$/.test(env.UAT_REFRESH_ACCOUNT ?? '');

/** The Cloudflare API on the watcher's token, as syncTwin takes it. An error names the call and its status only. */
export function cfApi(env, get = fetch) {
  return async ({ method, path, body, raw }) => {
    const headers = { authorization: `Bearer ${env.UAT_REFRESH_TOKEN}` };
    let payload = body;
    if (body !== undefined && !(body instanceof FormData)) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const r = await get(`${API}/accounts/${env.UAT_REFRESH_ACCOUNT}${path}`, { method, headers, body: payload, signal: AbortSignal.timeout(CALL_MS) });
    if (raw && r.ok) return r.text();
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) return j.result;
    const codes = (Array.isArray(j?.errors) ? j.errors : []).map((e) => Number(e?.code)).filter(Number.isInteger);
    throw Object.assign(new Error(`${method} ${path.replace(/[^\w/.?=-]/g, '')} answered ${r.status}`), { status: r.status, codes, ours: true });
  };
}

/**
 * Calls the token must make, and calls it must be refused: Editor on the twin and read on staging, nothing wider. No
 * probe tells read from write on staging without risking a write there, so that half of the scope is held by how the
 * token is minted (D-0049), not here. MUST_READ is what a refresh reads before its first write, so a token short of
 * any of it is TWIN_TOKEN_SHORT before a try: the twin, the account's Worker list (for the twin's migration tag), and
 * staging's deployments and code. The twin comes first: its 404 is TWIN_GONE.
 */
export const MUST_READ = [`/workers/scripts/${TWIN}/settings`, '/workers/scripts', `/workers/scripts/${STAGING_WORKER}/deployments`, `/workers/scripts/${STAGING_WORKER}/content/v2`];
export const MUST_NOT_READ = [`/workers/scripts/${WATCHER}/settings`, '/r2/buckets', '/d1/database', '/tokens'];
/** The answers that mean the token was refused; any other answer to a MUST_NOT_READ probe proves nothing. */
const REFUSED = new Set([401, 403]);

/**
 * The HTTP status a GET answered: 200, the error's status, or 0 when there was no answer (a timeout, a lost socket).
 * Only the status counts: staging's code answers 200 in multipart, which cfApi throws on carrying that 200.
 */
const probe = (api, path) =>
  api({ method: 'GET', path }).then(
    () => 200,
    (e) => (Number.isInteger(e?.status) ? e.status : 0),
  );

/**
 * Whether the token reaches what a refresh needs and none of MUST_NOT_READ: `null` when it holds, else the problem.
 * A MUST_NOT_READ probe counts as refused only on 401 or 403; a 200 is TWIN_TOKEN_WIDE, and anything else (a 5xx, a
 * 429, a 404, no answer) is TWIN_TOKEN_UNCHECKED, so a token is never taken as narrow on an answer that does not say so.
 */
export async function reach(api) {
  for (const path of MUST_READ) {
    const status = await probe(api, path);
    // A twin that is not there is made by hand, never here (syncTwin's refreshOnly).
    if (status === 404 && path === MUST_READ[0]) return { code: 'TWIN_GONE', error: 'there is no twin to refresh; make it by hand (runbook step 8)' };
    if (status !== 200) return { code: 'TWIN_TOKEN_SHORT', error: `the token cannot GET ${path} (${status})` };
  }
  for (const path of MUST_NOT_READ) {
    const status = await probe(api, path);
    if (status === 200) return { code: 'TWIN_TOKEN_WIDE', error: `the token can GET ${path}, which it must not` };
    if (!REFUSED.has(status)) return { code: 'TWIN_TOKEN_UNCHECKED', error: `the token's reach is not known: GET ${path} answered ${status || 'nothing'}, not a refusal` };
  }
  return null;
}

/** Every secret value cut out of a text, and the text held to one short line. */
const clean = (text, env) => {
  let s = String(text ?? '');
  for (const v of [env.UAT_REFRESH_TOKEN, env.UAT_REFRESH_ACCOUNT]) if (typeof v === 'string' && v) s = s.split(v).join('…');
  return s.replace(/[^\x20-\x7e]/g, ' ').slice(0, 200);
};

/**
 * One refresh: the reach check, then syncTwin in refresh-only mode. Never throws. Returns `{ ok, commit, code, error }`:
 * the commit the twin now names, or a code (TWIN_GONE, TWIN_TOKEN_SHORT, TWIN_TOKEN_WIDE, TWIN_TOKEN_UNCHECKED, TWIN_REFRESH_FAILED) and a line saying
 * why, in this module's words or twin.mjs's, never a thrown error's own text.
 */
export async function refreshTwin(env, { fetch: get = fetch, wait } = {}) {
  const api = cfApi(env, get);
  try {
    const short = await reach(api);
    if (short) return { ok: false, commit: null, code: short.code, error: clean(short.error, env) };
    const done = await syncTwin(api, { staging: STAGING_WORKER, watcher: WATCHER, refreshOnly: true, ...(wait ? { wait } : {}) });
    return { ok: true, commit: done.commit, code: null, error: null };
  } catch (e) {
    const said = e?.ours === true || String(e?.message ?? '').startsWith('twin: ');
    return { ok: false, commit: null, code: 'TWIN_REFRESH_FAILED', error: clean(said ? e.message : 'the refresh stopped on an error of its own', env) };
  }
}
