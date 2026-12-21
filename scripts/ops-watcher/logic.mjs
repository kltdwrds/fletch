// Pure rules of the fletch ops watcher: no I/O, so node --test covers them without a Worker.

/** A merge should be live on staging within this long; after it the watcher calls the deploy late. */
export const LAG_RED_SECONDS = 20 * 60;
/** Staging answers the watcher's own health read every five minutes, so silence this long means the tail is gone. */
export const TAIL_SILENT_SECONDS = 20 * 60;
/** The UAT twin is refreshed from staging by hand or by a session; this long behind staging, the watcher says so. */
export const TWIN_BEHIND_SECONDS = 2 * 60 * 60;
/** The watcher is deployed by hand after a merge to its folder; this long on other code than main's, it says so. */
export const WATCHER_BEHIND_SECONDS = 30 * 60;

const SHA = /^[0-9a-f]{40}$/;
const ROUTE = /^[a-z][a-z0-9_]{0,31}$/;
const MODEL = /^[@\w][\w.@/-]{0,99}$/;
/** How often the route models are looked up again on a commit already read, so a model retired mid-day shows within a day. */
export const ROUTES_RECHECK_SECONDS = 6 * 60 * 60;
/** A lookup older than this is no check: twice the recheck, so lookups that keep failing show within half a day. */
export const ROUTES_STALE_SECONDS = 2 * ROUTES_RECHECK_SECONDS;

const DAY = /^\d{4}-\d\d-\d\d$/;

/**
 * A catalog hit's planned retirement: its `planned_deprecation_date` property as YYYY-MM-DD, 'unknown' when it has one
 * in another shape, or null without one. Workers AI publishes the date ahead of time and keeps it on a retired model,
 * which the catalog may still list.
 */
export function retiresOf(hit) {
  const p = Array.isArray(hit?.properties) ? hit.properties.find((x) => x?.property_id === 'planned_deprecation_date') : undefined;
  if (!p) return null;
  const day = typeof p.value === 'string' ? p.value.slice(0, 10) : '';
  return DAY.test(day) ? day : 'unknown';
}

/**
 * What a stored route lookup (`{ commit, at, models, failed_at }`, watch.mjs) says about the commit staging serves at
 * `now`. `models` is each route's `{ model, listed, retires }` as of `now`: a model whose retirement date is today or
 * earlier (UTC) is not listed, whatever the catalog said. `missing`, the routes whose model a lookup of that commit did
 * not list; `retiring`, those whose listed model has a retirement date ahead (or one in no known shape); `checked`, a
 * lookup of that commit younger than ROUTES_STALE_SECONDS. `ok` is false when a route is missing (a retired model does
 * not come back, so however old that lookup is), true only when checked with nothing missing and at least one model
 * judged, and null when nothing was judged.
 */
export function routesJudged(r, staging, now) {
  const stored = r && typeof r.models === 'object' && r.models !== null && !Array.isArray(r.models) ? r.models : null;
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const models = stored
    ? Object.fromEntries(
        Object.entries(stored).map(([route, m]) => {
          const retires = typeof m?.retires === 'string' ? m.retires : null;
          const listed = m?.listed === true && retires !== null && DAY.test(retires) && retires <= today ? false : typeof m?.listed === 'boolean' ? m.listed : null;
          return [route, { model: m?.model ?? null, listed, retires }];
        }),
      )
    : null;
  const same = !!models && typeof staging === 'string' && r.commit === staging && Number.isFinite(r.at);
  const checked = same && now - r.at <= ROUTES_STALE_SECONDS;
  const routes = same ? Object.entries(models) : [];
  const missing = routes.filter(([, m]) => m.listed === false).map(([route]) => route);
  const retiring = routes.filter(([, m]) => m.listed === true && m.retires !== null).map(([route]) => route);
  const ok = missing.length > 0 ? false : checked && Object.values(models).some((m) => m.listed === true) ? true : null;
  return { checked, missing, retiring, ok, models };
}

/** The model each route calls, from `/health`'s `models` (packages/agent/src/http/serve.ts), or null without one in that shape. */
function readModels(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const entries = Object.entries(m);
  if (entries.length === 0 || entries.length > 20 || !entries.every(([r, v]) => ROUTE.test(r) && typeof v === 'string' && MODEL.test(v))) return null;
  return Object.fromEntries(entries);
}

/** main's head from git's smart-HTTP ref advertisement (`info/refs?service=git-upload-pack`), or null. */
export function mainFromRefs(text) {
  const m = /([0-9a-f]{40}) refs\/heads\/main(?:\0|\n)/.exec(String(text));
  return m ? m[1] : null;
}

/** What a `/health` answer says, tolerant of anything a broken deploy might send. */
export function readHealth(status, body) {
  let parsed = null;
  try {
    parsed = typeof body === 'string' ? JSON.parse(body) : body;
  } catch {
    parsed = null;
  }
  const ok = status === 200 && !!parsed && parsed.ok === true;
  const deploy = parsed && typeof parsed.deploy === 'string' && SHA.test(parsed.deploy) ? parsed.deploy : null;
  return { ok, status, deploy, render: !!(parsed && parsed.render === true), objects: Array.isArray(parsed?.objects) ? parsed.objects.length : 0, models: readModels(parsed?.models) };
}

/** The signed-out front door: `/` sends a browser to `/login`, and `/login` is a page that offers sign-in. */
export function readFrontDoor(root, login) {
  const redirects = root.status === 302 && root.location === '/login';
  const page = login.status === 200 && /text\/html/i.test(login.contentType ?? '') && /sign in/i.test(login.body ?? '');
  return { ok: redirects && page, redirects, page };
}

/**
 * One check's verdict; all times are epoch seconds. `behindSince` is when the watcher first found staging serving
 * something other than main's head (null while they agree), so a run of merges cannot keep resetting the clock.
 * `tailSince` is the last tail event, or the watcher's first check when none has come yet. `signedIn` is the
 * signed-in run on the UAT twin (`{ ok, stale, behindSince }`), or null when the watcher has no twin. A failed run is
 * red when the twin serves the commit staging serves; on other or unknown code (`stale`) it only warns.
 * `reply` is the last real model turn on the twin (`{ ok, stale }`), or null while that check is switched off; it is
 * judged the same way: red on staging's commit, a warning on other code.
 * `routes` is the last lookup of the route models in Workers AI's catalog as routesJudged reads it, or null with no
 * `AI` binding: red when a route's model is missing on a lookup of staging's commit, and a warning when no recent
 * lookup of it judged the routes (staging moved on, lookups keep failing, or `/health` names no models);
 * `route_retiring` warns while a route's model on staging's commit has a retirement date ahead.
 * `refresh` is the watcher's own refresh of the twin (`{ failing }`), or null without its token: a warning while the
 * last try of staging's commit failed and the twin is still off it.
 * `code` is the watcher's own code against main's (`{ behindSince }`, watch.mjs, watcherCode): a warning once it has
 * not run main's watcher code for WATCHER_BEHIND_SECONDS.
 * Alerts are codes a reader can act on; `ok` is true when none of them is red.
 */
export function verdict({ now, main, behindSince, health, frontDoor, errorsLastHour, tailSince, githubReachable, signedIn = null, reply = null, routes = null, refresh = null, code = null }) {
  const alerts = [];
  if (!health.ok) alerts.push({ code: 'staging_down', level: 'red' });
  else if (main && health.deploy !== main && githubReachable) {
    // Without a fresh read of main the stored head may be the stale side, so the lag is not judged.
    const lag = now - (behindSince ?? now);
    alerts.push(lag > LAG_RED_SECONDS ? { code: 'deploy_late', level: 'red' } : { code: 'deploying', level: 'info' });
  }
  if (health.ok && !frontDoor.ok) alerts.push({ code: 'front_door', level: 'red' });
  if (errorsLastHour > 0) alerts.push({ code: 'errors', level: 'warn' });
  if (now - tailSince > TAIL_SILENT_SECONDS) alerts.push({ code: 'tail_silent', level: 'warn' });
  if (!githubReachable) alerts.push({ code: 'github_unreachable', level: 'warn' });
  if (signedIn && !signedIn.ok) alerts.push({ code: 'signed_in', level: signedIn.stale ? 'warn' : 'red' });
  if (signedIn?.behindSince && now - signedIn.behindSince > TWIN_BEHIND_SECONDS) alerts.push({ code: 'twin_behind', level: 'warn' });
  // The watcher's own refresh of the twin to staging's commit failed, or never ended (watch.mjs, twinRefresh).
  if (refresh?.failing) alerts.push({ code: 'twin_refresh', level: 'warn' });
  // A merge to the watcher's folder is not live on the watcher itself (watch.mjs, watcherCode).
  if (code?.behindSince && now - code.behindSince > WATCHER_BEHIND_SECONDS) alerts.push({ code: 'watcher_behind', level: 'warn' });
  // The last real model turn (reply.mjs) failed: red on the commit staging serves, a warning on other code.
  if (reply && !reply.ok) alerts.push({ code: 'model_reply', level: reply.stale ? 'warn' : 'red' });
  // A route whose model Workers AI no longer lists fails every call on that route (watch.mjs, routeModels). Staging
  // down says nothing about its routes, and staging_down covers it.
  if (routes && health.ok && (routes.ok === false || !routes.checked)) alerts.push({ code: 'route_model', level: routes.ok === false ? 'red' : 'warn' });
  // A route's model has a retirement date ahead: the notice before route_model goes red on that day.
  if (routes && health.ok && routes.retiring.length > 0) alerts.push({ code: 'route_retiring', level: 'warn' });
  const red = alerts.some((a) => a.level === 'red');
  const state = red ? 'red' : alerts.some((a) => a.code === 'deploying') ? 'deploying' : 'green';
  return { ok: !red, state, alerts };
}

const QUIET_OUTCOMES = new Set(['ok', 'canceled', 'responseStreamDisconnected']);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);

function pathOf(event) {
  const raw = event?.request?.url;
  if (typeof raw !== 'string') return null;
  try {
    // The path only: a query string can carry a token, and the watcher has no use for it.
    return clip(new URL(raw).pathname, 120);
  } catch {
    return null;
  }
}

function logText(message) {
  const parts = Array.isArray(message) ? message : [message];
  return clip(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' '), 300);
}

/** The rows one tail item is worth: nothing for a clean request, one row per failure otherwise. */
export function failuresOf(item) {
  const rows = [];
  const base = { script: item?.scriptName ?? 'unknown', entrypoint: item?.entrypoint ?? null, path: pathOf(item?.event), status: item?.event?.response?.status ?? null, outcome: item?.outcome ?? 'unknown' };
  if (!QUIET_OUTCOMES.has(base.outcome)) rows.push({ ...base, kind: 'outcome', message: base.outcome });
  for (const e of item?.exceptions ?? []) rows.push({ ...base, kind: 'exception', message: clip(`${e?.name ?? 'Error'}: ${e?.message ?? ''}`, 300) });
  for (const l of item?.logs ?? []) if (l?.level === 'error') rows.push({ ...base, kind: 'log', message: logText(l.message) });
  if (typeof base.status === 'number' && base.status >= 500) rows.push({ ...base, kind: 'http5xx', message: String(base.status) });
  return rows;
}

/** True for a health read arriving back through the tail; the watcher's own, every five minutes, is the heartbeat. */
export function isHeartbeat(item) {
  return pathOf(item?.event) === '/health';
}
