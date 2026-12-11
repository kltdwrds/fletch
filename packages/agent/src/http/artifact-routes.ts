// The viewer's reads of the person's artifacts (P4, B-P4-05, B-P4-06): `GET /app/artifacts/<slug>` answers the record,
// `GET /app/artifacts/<slug>/frame` the live version's page (or version `v`) for the viewer's frame, and
// `GET /app/artifacts/<slug>/preview` the live version's picture for its card (delta 10), and `POST
// /app/artifacts/<slug>/restore` with `{n}` makes version `n` live from the viewer's Versions (delta 6); `/pin` with
// `{pinned}`, `/rename` with `{name}` and `/delete` are the Library card menu's (B-P4-11, delta 8), and `/untrash` is a
// deleted artifact's Restore on its address (B-P4-17); a deleted one answers 410 with `ARTIFACT_DELETED` while the trash
// holds it, then `ARTIFACT_PURGED`. `POST /app/artifacts/<slug>/actions/<name>`
// with `{args}` runs one of an app's declared actions as the person's (delta 9): the viewer relays it from the page's
// `fletch.action`, which an app's page is served with (`withShim`). The person is the verified
// session's alone, and their own `Person` decides every read. The page is served sandboxed by its own header as well as
// by the frame (delta 4): its script runs, its origin is opaque, so it reads no cookie, calls no `/app` route with the
// session and reaches no parent; `PAGE_CSP` keeps its loads off the network, as the builder is told to make it. A frame
// can always navigate itself: the shell's `frame-src 'self'` (`APP_PAGE_HEADERS`) keeps that navigation on the deploy,
// so a page's script carries nothing off it in an address.
import { PAGE_CSP } from "../artifacts/builder.ts";
import type { ArtifactCall, ArtifactResult } from "../artifacts/calls.ts";
import { withShim } from "../artifacts/apps.ts";

const PATH = /^\/app\/artifacts\/([^/]+)(\/frame|\/preview|\/restore|\/pin|\/rename|\/delete|\/untrash|\/actions\/[^/]+)?$/;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const statusOf = (code: string) => (/NOT_FOUND/.test(code) ? 404 : code === "ARTIFACT_DELETED" || code === "ARTIFACT_PURGED" ? 410 : /NOT_OWNER/.test(code) ? 403 : code === "ARTIFACT_UNAVAILABLE" ? 503 : 400);
/** What the page's response carries: sandboxed even when opened on its own, off the network, never sniffed or cached. */
export const FRAME_HEADERS = { "content-type": "text/html; charset=utf-8", "content-security-policy": `sandbox allow-scripts; ${PAGE_CSP}`, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store" };

export async function artifactRoutes(request: Request, url: URL, person: string, call: ((person: string, c: ArtifactCall) => Promise<ArtifactResult>) | undefined): Promise<Response | null> {
  const m = PATH.exec(url.pathname);
  const write = m?.[2] === "/restore" || m?.[2] === "/pin" || m?.[2] === "/rename" || m?.[2] === "/delete" || m?.[2] === "/untrash" || !!m?.[2]?.startsWith("/actions/");
  if (!m || request.method !== (write ? "POST" : "GET")) return null;
  if (!call) return json({ ok: false, code: "ARTIFACTS_UNAVAILABLE", reason: "this deploy keeps no artifact record" }, 400);
  let ref: string;
  try {
    ref = decodeURIComponent(m[1] as string);
  } catch {
    return json({ ok: false, code: "ARTIFACT_NOT_FOUND", reason: "no artifact has that address" }, 404);
  }
  if (write) {
    const body = ((await request.json().catch(() => null)) ?? {}) as { n?: unknown; pinned?: unknown; name?: unknown; args?: unknown };
    const action = m[2]?.startsWith("/actions/") ? (m[2] as string).slice("/actions/".length) : null;
    const r = await call(person, action !== null ? { op: "action", ref, action, args: (body.args ?? {}) as Record<string, unknown> } : m[2] === "/delete" || m[2] === "/untrash" ? { op: m[2] === "/delete" ? "delete" : "untrash", ref } : m[2] === "/restore" ? { op: "restore", ref, n: Number(body.n) } : m[2] === "/pin" ? { op: "pin", ref, pinned: body.pinned !== false } : { op: "rename", ref, name: String(body.name ?? "") });
    return r.ok ? json(r) : json(r, statusOf(r.code));
  }
  const v = url.searchParams.get("v");
  const r = await call(person, m[2] === "/frame" ? { op: "page", ref, ...(v ? { n: Number(v) } : {}) } : m[2] === "/preview" ? { op: "preview", ref } : { op: "status", ref });
  if (!r.ok) return json(r, statusOf(r.code));
  if ("bytes" in r) return new Response(r.record.kind === "web_fullstack" ? withShim(r.bytes) : r.bytes, { headers: FRAME_HEADERS });
  if ("png" in r) return new Response(r.png, { headers: { "content-type": "image/png", "x-content-type-options": "nosniff", "cache-control": "no-store" } });
  return json(r);
}
