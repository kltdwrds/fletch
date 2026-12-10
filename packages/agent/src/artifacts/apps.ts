// An app's server side (P4 delta 9, D-0036, D-0037): a `web_fullstack` version carries its declared actions and the
// code that runs them, kept on its version row. The app's saved state is one JSON store of named tables per app in the
// owner's Person SQLite (`artifact_stores`), and each action call is one call record (`artifact_calls`). An action runs
// as a Dynamic Worker on the Worker Loader through Code Mode's runner (`code/run.ts`), with its own egress
// (`AppEgress`) as its only network, which carries none of the person's credentials: it gets the action's arguments and a copy of the store, and the store it hands back is kept only when
// the action is declared as writing. The app's code never holds SQL, so it reaches nothing of the person's but its own
// store. The page calls an action through `fletch.action(name, args)`, a shim the frame is served with, which the
// viewer relays to `POST /app/artifacts/<slug>/actions/<name>` under the person's session.
import { type CodeApi, RESULT_MAX, SCRIPT_MAX } from "../code/run.ts";

export const APP_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_stores (
  artifact TEXT PRIMARY KEY, store TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS artifact_calls (
  id TEXT PRIMARY KEY, artifact TEXT NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL, at INTEGER NOT NULL, outcome TEXT NOT NULL
)`;
/** An app's refresh schedules (B-P4-20): each is one P7 job, by its id, that calls the app's `refresh` action. */
export const SCHEDULES_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_schedules (
  job TEXT PRIMARY KEY, artifact TEXT NOT NULL, created_at INTEGER NOT NULL
)`;
/** The action a refresh schedule calls: a writing action every app with a schedule declares. */
export const REFRESH_ACTION = "refresh";
/** A version's server side, as JSON, on its row; null for a static page. */
export const APP_VERSION_COLUMNS = { app: "TEXT" };

export const ACTION_NAME = /^[a-z][a-z0-9_]{0,39}$/;
export const ACTIONS_MAX = 20;
/**
 * The largest store an app keeps, as JSON: an action hands its whole store back with its result, and Code Mode refuses a
 * result over `RESULT_MAX`, so the store leaves 16 KB of that for the action's own result.
 */
export const STORE_MAX = RESULT_MAX - 16 * 1024;
/** The largest result an action returns, as JSON: with the store and the envelope it fits under `RESULT_MAX`. */
export const ACTION_RESULT_MAX = 15 * 1024;

/** One declared action: its name, whether it may change the store, and what it does in words. */
export interface AppAction {
  name: string;
  writes: boolean;
  about: string;
}

/** An app version's server side: its declared actions, the code that defines them, and the store a first version starts with. */
export interface AppSide {
  actions: AppAction[];
  /** JavaScript that declares `const actions = { <name>: async (store, args) => result, ... }`. */
  code: string;
  store: Record<string, unknown>;
}

/** Why an app's server side cannot be kept, or null. */
export function checkApp(app: AppSide): string | null {
  if (!Array.isArray(app?.actions) || app.actions.length === 0) return "an app declares at least one action";
  if (app.actions.length > ACTIONS_MAX) return `an app declares at most ${ACTIONS_MAX} actions`;
  const names = new Set<string>();
  for (const [i, a] of app.actions.entries()) {
    // The builder's own text stays out: this reason reaches the chat in the build's notice.
    if (!ACTION_NAME.test(String(a?.name))) return "an action's name is lowercase letters, digits and _, starting with a letter";
    if (names.has(a.name)) return `action ${i + 1} repeats an earlier action's name`;
    names.add(a.name);
    if (typeof a.writes !== "boolean") return `action ${i + 1} does not say whether it writes`;
  }
  if (typeof app.code !== "string" || !app.code.trim()) return "an app has the code of its actions";
  if (app.code.length > CODE_MAX) return `an app's code is at most ${CODE_MAX} characters`;
  if (!app.store || typeof app.store !== "object" || Array.isArray(app.store)) return "an app's first store is an object of named tables";
  if (JSON.stringify(app.store).length > STORE_MAX) return `an app's store is at most ${STORE_MAX} characters`;
  return null;
}

/** The body Code Mode runs: the app's code, then the one action asked for over the store it was handed. */
export function actionScript(code: string): string {
  return `${code}
;const __fn = typeof actions === "object" && actions !== null && Object.hasOwn(actions, input.action) ? actions[input.action] : undefined;
if (typeof __fn !== "function") throw new Error("the app's code defines no action " + input.action);
const __store = input.store;
const __result = await __fn(__store, input.args ?? {});
const __out = __result === undefined ? null : __result;
if ((JSON.stringify(__out) ?? "null").length > ${ACTION_RESULT_MAX}) throw new Error("the action's result is over ${ACTION_RESULT_MAX} characters, so nothing it changed was kept");
return { result: __out, store: __store };`;
}

/** The largest code an app keeps: what its action's script holds besides the code still fits under `SCRIPT_MAX`. */
export const CODE_MAX = SCRIPT_MAX - actionScript("").length;

export type ActionRun = { ok: true; result: unknown; store: Record<string, unknown> } | { ok: false; code: string; reason: string };
/** Runs one action of an app's code over a copy of its store. */
/**
 * Runs one action of an app's code over a copy of its store, reaching the network under `purpose` (by default
 * `APP_PURPOSE`, an action's), or none with null.
 */
export type AppRunner = (code: string, input: { action: string; args: Record<string, unknown>; store: Record<string, unknown> }, purpose?: string | null) => Promise<ActionRun>;

/** The purpose an action the person or the agent calls reaches the network under: no credential, and only the hosts any caller reaches. */
export const APP_PURPOSE = "app_action";

/** How long one action may take, end to end: past it the action fails, and the app's queue moves on. */
export const ACTION_WAIT_MS = 30_000;

/**
 * The runner on Code Mode's Dynamic Workers (`appCodeFor`); a deploy with no Worker Loader refuses with its host code.
 * An action that runs past `waitMs`, such as one whose public read never answers, fails rather than holding the app's
 * queue, and with it the version a build is saving.
 */
export function codeRunner(codeFor: (purpose: string | null) => Pick<CodeApi, "run">, waitMs = ACTION_WAIT_MS): AppRunner {
  return async (text, input, purpose = APP_PURPOSE) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((r) => (timer = setTimeout(() => r(null), waitMs)));
    const r = await Promise.race([codeFor(purpose).run({ script: actionScript(text), input }), late]).finally(() => clearTimeout(timer));
    if (!r) return { ok: false, code: "APP_ACTION_TIMEOUT", reason: `the action did not finish within ${waitMs / 1000} seconds` };
    if (!r.ok) return { ok: false, code: r.code, reason: r.reason };
    const out = r.result as { result?: unknown; store?: unknown } | null;
    if (!out || typeof out.store !== "object" || out.store === null || Array.isArray(out.store)) return { ok: false, code: "CODE_RESULT_NOT_JSON", reason: "the action handed back no store" };
    return { ok: true, result: out.result ?? null, store: out.store as Record<string, unknown> };
  };
}

/**
 * The script an app's page is served with first: `fletch.action(name, args)`, relayed by the viewer that frames it. Each
 * call carries the key the viewer put in the frame's address, read once as the page starts, so a document the frame is
 * later navigated to (a link the person follows) runs none of the app's actions.
 */
export const APP_SHIM = `<script>(()=>{const key=location.hash.slice(1);window.fletch=Object.freeze({action(name,args){return new Promise((resolve,reject)=>{const id=Math.random().toString(36).slice(2);const on=(e)=>{const d=e.data;if(e.source!==parent||!d||d.fletch!=="action-result"||d.id!==id)return;removeEventListener("message",on);if(d.ok)resolve(d.result);else reject(Object.assign(new Error(d.reason||d.code),{code:d.code}));};addEventListener("message",on);parent.postMessage({fletch:"action",key,id,name:String(name),args:args||{}},"*");});}});})();</script>`;

/** An app's page with the shim as its first script. */
export function withShim(page: Uint8Array): Uint8Array {
  const html = new TextDecoder().decode(page);
  // `<head>` or `<html>` with its attributes, never `<header>`: the shim goes before every script of the page.
  const at = /<head(?:\s[^>]*)?>/i.exec(html) ?? /<html(?:\s[^>]*)?>/i.exec(html);
  return new TextEncoder().encode(at ? html.slice(0, at.index + at[0].length) + APP_SHIM + html.slice(at.index + at[0].length) : APP_SHIM + html);
}
