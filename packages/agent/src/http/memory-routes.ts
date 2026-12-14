// The owner's memory page (D-0043, P6 B-P6-08): what the agent remembers, MEMORY.md and the owner's own daily lines,
// and the forget the owner starts there. A forget is two steps on two routes: `forget` asks the owner's `Person` for a
// plan and changes nothing; `forget/confirm` confirms that plan and runs it. Both take the person from the verified
// session (the caller passes it), reach only that person's own `Person`, and are writes from the app's own page (the
// origin check `appRoutes` runs first). The chat has no route here and no forget tool (T-P6-07): only the owner's
// signed-in page starts or confirms a forget.
import { logCaughtFault } from "../obs/fault.ts";

type Refusal = { ok: false; code: string; reason?: string };

export interface MemoryPage {
  view(person: string): Promise<unknown>;
  /** A plan for the named daily lines, made as the person; nothing is removed. */
  plan(person: string, lines: string[]): Promise<unknown>;
  /** The person's confirmation of their own plan, which runs it. */
  confirm(person: string, planId: string): Promise<unknown>;
}

/** What the page calls on the person's own memory: their `Person` in a deploy, its `MemoryService` in the test world. */
export interface OwnMemory {
  memoryView(requester: string): Promise<unknown>;
  forgetPlan(input: { lines: string[] }, requester: string): Promise<unknown>;
  forgetConfirm(planId: string, requester: string): Promise<unknown>;
}

/** The page wired to the session person's own memory, every call made as that person; `index.ts` and the tests share it. */
export const memoryPageOf = (own: (person: string) => Promise<OwnMemory> | OwnMemory): MemoryPage => ({
  view: async (person) => (await own(person)).memoryView(person),
  plan: async (person, lines) => (await own(person)).forgetPlan({ lines }, person),
  confirm: async (person, planId) => (await own(person)).forgetConfirm(planId, person),
});

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const statusOf = (code: string) => (/NOT_OWNER/.test(code) ? 403 : /UNKNOWN/.test(code) ? 404 : /STATE/.test(code) ? 409 : 400);
const answer = (r: unknown) => ((r as Refusal | null)?.ok === false ? json(r, statusOf((r as Refusal).code)) : json(r));
const part = async (f: () => Promise<unknown>): Promise<unknown> => {
  try {
    return await f();
  } catch (e) {
    logCaughtFault("memory.page", "MEMORY_UNAVAILABLE", e);
    return { ok: false, code: "MEMORY_UNAVAILABLE", reason: String(e instanceof Error ? e.message : e).slice(0, 160) };
  }
};

/** Answers `/app/memory`, `/app/memory/forget` and `/app/memory/forget/confirm`, or null for any other path. */
export async function memoryRoutes(request: Request, url: URL, person: string, body: Record<string, unknown>, page: MemoryPage | undefined): Promise<Response | null> {
  if (!url.pathname.startsWith("/app/memory")) return null;
  if (!page) return json({ ok: false, code: "MEMORY_UNAVAILABLE", reason: "this deploy serves no memory page" }, 503);
  if (url.pathname === "/app/memory" && request.method === "GET") return answer(await part(() => page.view(person)));
  if (url.pathname === "/app/memory/forget" && request.method === "POST") {
    const lines = Array.isArray(body.lines) ? body.lines.filter((l): l is string => typeof l === "string") : [];
    if (!lines.length || lines.length > 50) return json({ ok: false, code: "MEMORY_FORGET_NOTHING", reason: "name one to fifty lines to forget" }, 400);
    return answer(await part(() => page.plan(person, lines)));
  }
  if (url.pathname === "/app/memory/forget/confirm" && request.method === "POST") {
    const planId = typeof body.planId === "string" ? body.planId : "";
    if (!/^f_[0-9a-f]{12}$/.test(planId)) return json({ ok: false, code: "MEMORY_FORGET_UNKNOWN", reason: "no plan named" }, 404);
    return answer(await part(() => page.confirm(person, planId)));
  }
  return json({ ok: false, code: "NOT_FOUND" }, 404);
}
