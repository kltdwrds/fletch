// The Feed and Ideas tabs' routes (P20): the brief and the units in one read, the person's own brief edit, Generate,
// Love, Discuss and Delete on a unit, and the Ideas tab with the person's pick and dismissal. Every call is the
// person's, decided by their own `Person` (`feed/store.ts`); a Discuss or a pick only counts here, and the page sends
// the person's message to the main chat itself (delta 5).
import type { FeedCall, FeedResult } from "../feed/store.ts";

const UNIT_PATH = /^\/app\/feed\/(unit_[0-9a-f-]{36})\/(love|delete)$/;
const IDEA_PATH = /^\/app\/ideas\/(idea_[0-9a-f-]{36})(?:\/(pick|dismiss))?$/;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const statusOf = (code: string) => (/NOT_OWNER|PERSON_ONLY/.test(code) ? 403 : /NOT_FOUND/.test(code) ? 404 : 400);
const answer = (r: FeedResult) => (r.ok ? json(r) : json(r, statusOf(r.code)));

export async function feedRoutes(request: Request, url: URL, body: Record<string, unknown>, call: ((c: FeedCall) => Promise<FeedResult>) | undefined): Promise<Response | null> {
  const p = url.pathname;
  if (!(p === "/app/feed" || p.startsWith("/app/feed/") || p === "/app/ideas" || p.startsWith("/app/ideas/"))) return null;
  if (!call) return json({ ok: false, code: "FEED_UNAVAILABLE", reason: "this deploy keeps no feed" }, 400);
  const get = request.method === "GET";
  if (p === "/app/feed" && get) {
    const brief = await call({ op: "brief" });
    if (!brief.ok) return answer(brief);
    const units = await call({ op: "units" });
    return units.ok ? json({ ...brief, ...units }) : answer(units);
  }
  if (p === "/app/feed/prompt" && !get) return answer(await call({ op: "brief-set", text: String(body.text ?? "") }));
  if (p === "/app/feed/generate" && !get) return answer(await call({ op: "generate" }));
  const unit = UNIT_PATH.exec(p);
  if (unit && !get) return answer(await call({ op: unit[2] === "delete" ? "unit-delete" : "love", id: unit[1] as string }));
  if (p === "/app/ideas" && get) return answer(await call({ op: "ideas" }));
  const idea = IDEA_PATH.exec(p);
  if (idea && !idea[2] && get) return answer(await call({ op: "idea", id: idea[1] as string }));
  if (idea && idea[2] && !get) return answer(await call({ op: idea[2] === "pick" ? "idea-pick" : "idea-dismiss", id: idea[1] as string }));
  return json({ code: "NOT_FOUND" }, 404);
}
