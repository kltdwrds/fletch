// qyvr-net (D-0051): the owner's pane and the two addresses the network itself reaches.
//
// Signed in, the owner alone: `GET /qyvr-net` is the deploy's state on the network (asking the gateway about a pending
// request, and collecting waiting work, as it reads), and `POST /qyvr-net/join` files the join request, from the app's
// own page only. A member who is not the owner is refused `QYVR_NET_OWNER_ONLY`.
//
// With no session: `POST /qyvr-net/hook` takes the gateway's webhook pointer, which the Vault checks as the gateway's
// before it sweeps the mailbox; and `GET /qyvr-net/agent.json` is the document the join's `agent_uri` names, the
// deploy's public key on its own hostname, once it has one. It is not `/`, which is a page whatever the caller accepts
// (F4). With no gateway configured every route answers `HOST_QYVR_NET_UNAVAILABLE`.
import type { AgentProps } from "./routes.ts";
import { DOCUMENT_PATH, HOOK_PATH } from "../qyvrnet/member.ts";

export interface NetDirectory {
  call(call: { op: "view" } | { op: "join"; origin: string }): Promise<unknown>;
  wake(pointer: string): Promise<unknown>;
  document(uri: string): Promise<unknown>;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const statusOf = (r: unknown) => {
  const code = (r as { ok?: boolean; code?: string }).ok === false ? String((r as { code?: string }).code ?? "") : "";
  if (!code) return 200;
  if (/^HOST_.*_UNAVAILABLE$/.test(code)) return 501;
  if (code === "QYVR_NET_GATEWAY_UNREACHABLE") return 502;
  if (code === "QYVR_NET_POINTER_INVALID") return 401;
  if (code === "QYVR_NET_REVOKED" || code === "QYVR_NET_NOT_JOINED") return 409;
  if (code === "VAULT_LOCKED") return 503;
  return 400;
};

export async function netRoutes(request: Request, url: URL, props: AgentProps, dir: NetDirectory | undefined): Promise<Response | null> {
  if (url.pathname !== "/qyvr-net" && url.pathname !== "/qyvr-net/join") return null;
  if (!dir) return json({ code: "NOT_FOUND" }, 404);
  if (props.role !== "owner") return json({ ok: false, code: "QYVR_NET_OWNER_ONLY", reason: "only the deploy's owner sees and changes its qyvr-net identity" }, 403);
  if (url.pathname === "/qyvr-net") {
    if (request.method !== "GET") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
    const r = await dir.call({ op: "view" });
    return json(r, statusOf(r));
  }
  if (request.method !== "POST") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
  if (request.headers.get("origin") !== url.origin) return json({ ok: false, code: "QYVR_NET_ORIGIN", reason: "a join is asked for from this deploy's own page" }, 403);
  const r = await dir.call({ op: "join", origin: url.origin });
  return json(r, statusOf(r));
}

/** The routes the network reaches with no session, or null for any other request. */
export async function netPublic(request: Request, url: URL, dir: NetDirectory | undefined): Promise<Response | null> {
  if (!dir) return null;
  if (url.pathname === HOOK_PATH) {
    if (request.method !== "POST") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
    const pointer = (await request.text().catch(() => "")).trim().slice(0, 16 * 1024);
    const r = await dir.wake(pointer);
    return json(r, (r as { ok?: boolean }).ok === false ? statusOf(r) : 202);
  }
  if (url.pathname === DOCUMENT_PATH) {
    if (request.method !== "GET") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
    const doc = await dir.document(`${url.origin}${DOCUMENT_PATH}`);
    if (!doc) return json({ ok: false, code: "QYVR_NET_NO_KEY", reason: "this deploy has not made its qyvr-net key" }, 404);
    return json(doc, statusOf(doc));
  }
  return null;
}
