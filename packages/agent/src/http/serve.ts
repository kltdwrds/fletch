// The agent script's request path (M4.1, F1): props must name this script's tenant; a platform's own
// calls (props.platform) reach the platform routes; the host's own routes (login, logout, recovery)
// answer with no session; everything else is identified by the host's identity (`identity.ts`) before
// any route runs. `/health`, share links, webhooks and qyvr-net's pointer and document answer without a session. A browser with no session that asks for
// a page (a GET accepting text/html) is sent to `/login`; an API caller keeps the JSON refusal.
import { OBJECT_CLASSES } from "../objects/names.ts";
import { type DispatchProps, identify } from "./identity.ts";
import { HOOK_PATH, webhook } from "./ingress-routes.ts";
import { CHANNEL_HOOK_PATH, channelHook } from "./channel-routes.ts";
import { shareRoute } from "./share-routes.ts";
import { netPublic } from "./net-routes.ts";
import { platformLifecycle } from "./lifecycle-routes.ts";
import { wantsPage } from "./pages.ts";
import { type Directory, route } from "./routes.ts";
import { log } from "../obs/log.ts";
import { available, hostOf } from "../host.ts";
import { type ChatRoute, EMBEDDING_MODEL, modelConfig, ROUTES, routeModel, SPEAK_MODEL, TRANSCRIBE_MODEL } from "../model/routes.ts";

export interface ServeDeps {
  dir: Directory;
  now(): number;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function serve(request: Request, env: Env, props: DispatchProps | null, deps: ServeDeps): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/health" && request.method === "GET") {
    // `deploy` is the commit the deploy was made from (DEPLOY_COMMIT, set by `pnpm preview`), so a live check ties to a tree; null where nothing set it.
    // `render` says the deploy's host offers render (the binding is there), not that its container answers.
    // `chat` is the model the chat route calls under the deploy's vars (D-0044), so a tier-2 result names what it ran
    // on (D-0015); null when the vars are invalid and every call fails `MODEL_CONFIG_INVALID`.
    // `models` is the model every route calls under the same vars, so the ops watcher checks each one is still served
    // (docs/runbooks/ops-watcher.md, step 10); null when the vars are invalid.
    const models = modelConfig(env);
    const routes = models.fault ? null : { ...Object.fromEntries(Object.keys(ROUTES).map((r) => [r, routeModel(r as ChatRoute, models)])), embedding: EMBEDDING_MODEL, transcribe: TRANSCRIBE_MODEL, speak: SPEAK_MODEL };
    return json({ ok: true, tenant: env.TENANT_ID, objects: OBJECT_CLASSES, deploy: env.DEPLOY_COMMIT ?? null, render: available(hostOf(env).render), chat: models.fault ? null : routeModel("chat", models), models: routes });
  }
  // The script serves only its own tenant: props that name another are a platform fault.
  if (!props || props.tenant !== env.TENANT_ID) return json({ code: "TENANT_MISMATCH" }, 403);

  if (url.pathname.startsWith("/_platform/")) {
    // The dispatcher answers /_platform on a tenant host itself; only its own calls carry the flag.
    if (!props.platform) return json({ code: "NOT_FOUND" }, 404);
    if (url.pathname === "/_platform/members" && request.method === "GET") return json({ members: await deps.dir.company().list() });
    if (url.pathname === "/_platform/migrations" && request.method === "POST" && deps.dir.migrations) return json(await deps.dir.migrations());
    if (url.pathname === "/_platform/rollup" && request.method === "POST" && deps.dir.rollup) {
      const day = ((await request.json().catch(() => null)) as { day?: unknown } | null)?.day;
      const r = (await deps.dir.rollup(day)) as { ok: boolean; code?: string };
      return json(r, r.ok ? 200 : r.code === "ROLLUP_DAY_INVALID" ? 400 : 503);
    }
    if (url.pathname === "/_platform/render" && request.method === "POST" && deps.dir.render) {
      const r = await deps.dir.render(await request.json().catch(() => null));
      return json(r, r.ok ? 200 : r.code === "RENDER_UNAVAILABLE" || r.code === "RENDER_FAILED" ? 502 : 400);
    }
    const lifecycle = await platformLifecycle(request, url, { ...(deps.dir.lifecycle ? { lifecycle: deps.dir.lifecycle } : {}), isMember: async (e) => !!(await deps.dir.company().lookup(e)) });
    if (lifecycle) return lifecycle;
    return json({ code: "NOT_FOUND" }, 404);
  }

  // A public share link carries no session (M24.3): the sharing person's object checks its signature and expiry.
  const shared = await shareRoute(request, url, deps.dir.share);
  if (shared) return shared;

  // Webhooks carry no session: the source's signature is checked by its `Ingress` (M6.1).
  const hook = url.pathname.match(HOOK_PATH);
  if (hook && deps.dir.ingress) return webhook(request, hook[1] as string, deps.dir.ingress);
  // A messaging provider's webhook carries no session either: the provider verifies it by its own scheme (P18).
  if (url.pathname === CHANNEL_HOOK_PATH && deps.dir.channelHook) return channelHook(request, deps.dir.channelHook);
  // qyvr-net's pointer and the document `agent_uri` names carry no session either: the Vault checks the pointer (D-0051).
  const net = await netPublic(request, url, deps.dir.net);
  if (net) return net;

  // Login, logout and recovery are the host's, answered before any session exists.
  const owned = await hostOf(env).identity.routes(request, url);
  if (owned) return owned;

  const who = await identify(request, env, (email) => deps.dir.company().lookup(email));
  if (!who.ok) {
    if (who.status === 503) log("identity.unavailable", { tenant: env.TENANT_ID, code: who.code }, "error");
    if (who.status === 401 && wantsPage(request)) return new Response(null, { status: 302, headers: { location: "/login", "cache-control": "no-store" } });
    return json({ code: who.code, reason: who.reason }, who.status);
  }
  return route(request, env, { tenant: who.session.tenant, person: who.session.person, role: who.session.role }, deps.dir);
}
