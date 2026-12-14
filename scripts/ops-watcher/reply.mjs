// One real model turn on the UAT twin: the only check in the loop that proves a model answers on staging's code.
// It spends on the chat provider's key (Muse Ember through Meta, D-0044), so it runs only when the watcher's
// UAT_MODEL_TURN var is exactly "on", which is Kyle's yes, and then at most MAX_ATTEMPTS times per commit the twin
// serves. It sends one short message on the chat socket and passes only when the turn ends `turn_done` with reply
// text and the twin's ledger holds an ok `chat` call for that turn with output tokens. It keeps the model's and
// provider's names, the time and a refusal code; never a word of the reply.

export const REPLY_TEXT = 'This is the fletch ops watcher checking that the chat model answers. Reply with the one word: pong.';
/** How long a turn gets to end before the check calls it failed. */
export const REPLY_MS = 90_000;
/** Attempts per commit: a passing turn is never repeated, and a failing one is tried again at most this often. */
export const MAX_ATTEMPTS = 3;
/** Paid turns in one UTC day, whatever the commits: a twin whose commit flips cannot spend past it. */
export const MAX_PER_DAY = 6;
/** Commits whose tries are remembered, newest last; an older one could be tried again, under the day's cap. */
export const KEEP_COMMITS = 20;
/**
 * A claimed try with no result after this long ended without one (a crash, a lost write): it counts as failed. Counted
 * from the claim. The slowest walk after a claim (a chat opened, the socket upgrade, REPLY_MS, the ledger, /health,
 * sign-out, each on its own limit) is under five minutes, so a live turn is never taken over.
 */
export const PENDING_SECONDS = 900;
/** A model or provider name as the status page may show it; anything else is kept as null. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;

/** Whether the watcher may send a model turn at all: only on the exact word, so a typo or a leftover var stays off. */
export const replyOn = (env) => env?.UAT_MODEL_TURN === 'on';

const ENDS = new Set(['turn_done', 'turn_failed', 'turn_stopped']);
const code = (c) => (typeof c === 'string' && c ? c.slice(0, 60) : null);

/**
 * Sends the turn on the chat `chatId` over the `UAT` binding as the signed-in `cookie`, and reads the ledger with
 * `call` (uat.mjs's). Returns `{ ok, code, model, provider, at }`, `at` in epoch seconds when the call finished.
 */
export async function modelTurn(env, { origin, cookie, chatId, call, ms = REPLY_MS }) {
  const failed = (c) => ({ ok: false, code: c, model: null, provider: null, at: null });
  if (!replyOn(env)) return failed('REPLY_OFF');
  // The upgrade's own limit outlasts the turn's, so it can never cut a slow turn short.
  const r = await env.UAT.fetch(`${origin}/chats/${chatId}/ws`, { headers: { upgrade: 'websocket', cookie, origin }, signal: AbortSignal.timeout(ms + 15000) });
  const ws = r.webSocket;
  if (!ws) return failed(`REPLY_SOCKET_${r.status}`);
  ws.accept();
  const id = crypto.randomUUID();
  const end = await new Promise((resolve) => {
    let turn = null;
    const timer = setTimeout(() => resolve({ type: 'timeout' }), ms);
    const done = (f) => {
      clearTimeout(timer);
      resolve(f);
    };
    ws.addEventListener('message', (e) => {
      let f;
      try {
        f = JSON.parse(typeof e.data === 'string' ? e.data : '');
      } catch {
        return;
      }
      if (f?.type === 'turn_started' && f.id === id) turn = f.turn;
      else if (f?.type === 'refused' && f.id === id) done(f);
      else if (turn && f?.turn === turn && ENDS.has(f.type)) done({ ...f, turn });
    });
    ws.addEventListener('close', () => done({ type: 'closed' }));
    ws.send(JSON.stringify({ type: 'send', id, text: REPLY_TEXT }));
  });
  try {
    ws.close(1000, 'checked');
  } catch {}
  if (end.type === 'timeout') return failed('REPLY_TIMEOUT');
  if (end.type === 'closed') return failed('REPLY_SOCKET_CLOSED');
  if (end.type !== 'turn_done') return failed(code(end.code) ?? `REPLY_${end.type.toUpperCase()}`);
  if (!(end.chars > 0)) return failed('REPLY_EMPTY');
  const ledger = await call(env, 'GET', `/ledger/calls?run=${encodeURIComponent(end.turn)}`, { cookie });
  const calls = Array.isArray(ledger.json?.calls) ? ledger.json.calls : [];
  const answered = calls.filter((c) => c?.route === 'chat' && c.status === 'ok' && c.outputTokens > 0).at(-1);
  if (!answered) return failed('REPLY_NOT_IN_LEDGER');
  const at = Number(answered.finishedAt ?? answered.at);
  const name = (v, n) => (typeof v === 'string' && v.length <= n && NAME.test(v) ? v : null);
  return { ok: true, code: null, model: name(answered.model, 80), provider: name(answered.provider, 40), at: Number.isFinite(at) ? Math.floor(at > 1e12 ? at / 1000 : at) : null };
}
