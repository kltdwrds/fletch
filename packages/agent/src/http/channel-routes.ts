// Messaging channels and the person's own mail addresses (P18), for the signed-in person only: Settings › Messaging
// channels lists the apps this deploy can link, starts a link and disconnects one; its Your mail addresses section adds,
// verifies and removes the person's own addresses. The `Person` decides every call; writes must come from the app's own page.
//
// The provider's webhook (`POST /channels/hook`) carries no session: the deploy's provider verifies it by its own
// scheme, and with no provider (every deploy until Kyle names one, D-0040) it is refused HOST_CHANNELS_UNAVAILABLE.
import type { ChannelInbound, ChannelProvider, ChannelRefusal } from "../channels/apps.ts";
import type { ChannelsCall } from "../person/channels.ts";

export type OwnersCall = { op: "list" } | { op: "add"; address: unknown } | { op: "verify"; address: unknown; code: unknown } | { op: "remove"; address: unknown };

export interface ChannelDirectory {
  channels(person: string, call: ChannelsCall): Promise<unknown>;
  owners(person: string, call: OwnersCall): Promise<unknown>;
}

/** Where the provider's webhook goes: the person whose pending link or linked account it names. */
export interface ChannelHookDirectory {
  provider(): ChannelProvider | ChannelRefusal;
  /** The tenant's person a provider account or link belongs to; on a standalone deploy, its one owner. */
  personFor(): Promise<string | null>;
  linked(person: string, app: ChannelInbound["app"], secret: string, account: string): Promise<{ ok: boolean; code?: string }>;
  inbound(person: string, m: ChannelInbound): Promise<{ ok: boolean; code?: string }>;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const statusOf = (r: unknown) => {
  const code = (r as { ok?: boolean; code?: string }).ok === false ? String((r as { code?: string }).code ?? "") : "";
  if (!code) return 200;
  if (/NOT_OWNER/.test(code)) return 403;
  if (/UNKNOWN/.test(code)) return 404;
  if (/ALREADY|EXISTS/.test(code)) return 409;
  if (/^HOST_.*_UNAVAILABLE$/.test(code)) return 501;
  return 400;
};

const WRITES: Record<string, (b: Record<string, unknown>) => { channels: ChannelsCall } | { owners: OwnersCall }> = {
  "/channels/link": (b) => ({ channels: { op: "start", app: b.app } }),
  "/channels/disconnect": (b) => ({ channels: { op: "disconnect", app: b.app } }),
  "/mail/owners/add": (b) => ({ owners: { op: "add", address: b.address } }),
  "/mail/owners/verify": (b) => ({ owners: { op: "verify", address: b.address, code: b.code } }),
  "/mail/owners/remove": (b) => ({ owners: { op: "remove", address: b.address } }),
};

export async function channelRoutes(request: Request, url: URL, person: string, dir: ChannelDirectory | undefined): Promise<Response | null> {
  const write = WRITES[url.pathname];
  if (!write && url.pathname !== "/channels" && url.pathname !== "/mail/owners") return null;
  if (!dir) return json({ code: "NOT_FOUND" }, 404);
  if (request.method === "GET" && url.pathname === "/channels") {
    const r = await dir.channels(person, { op: "view" });
    return json(r, statusOf(r));
  }
  if (request.method === "GET" && url.pathname === "/mail/owners") {
    const r = await dir.owners(person, { op: "list" });
    return json(r, statusOf(r));
  }
  if (!write || request.method !== "POST") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
  if (request.headers.get("origin") !== url.origin) return json({ code: "CHANNELS_ORIGIN" }, 403);
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const c = write(body);
  const r = "channels" in c ? await dir.channels(person, c.channels) : await dir.owners(person, c.owners);
  return json(r, statusOf(r));
}

export const CHANNEL_HOOK_PATH = "/channels/hook";

/** `POST /channels/hook`: the provider's own verified event, a link finished or a message, or a refusal by code. */
export async function channelHook(request: Request, dir: ChannelHookDirectory): Promise<Response> {
  if (request.method !== "POST") return json({ code: "METHOD_NOT_ALLOWED" }, 405);
  const provider = dir.provider();
  if (!("parse" in provider)) return json(provider, 501);
  const event = await provider.parse(request);
  if (!event.ok) return json(event, 401);
  const person = await dir.personFor();
  if (!person) return json({ code: "CHANNEL_NOT_LINKED" }, 404);
  const r = event.kind === "link" ? await dir.linked(person, event.app, event.secret, event.account) : await dir.inbound(person, event);
  // A refused message is answered 200 so the provider does not redeliver it; its code says why it went nowhere. A link
  // being set up or ended is answered 503, so the provider sends the message again once it is settled.
  if (!r.ok && r.code === "CHANNEL_LINK_BUSY") return json(r, 503);
  return json(r, r.ok || event.kind === "message" ? 200 : 400);
}
