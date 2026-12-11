// The owner's memory page's forget (D-0043, B-P6-08), planted on the production path: the app's routes over Sam's real
// `Person` memory, as `index.ts` wires them. Each guard is a violation tried and refused: a plan removes nothing until
// it is confirmed; only the session's own person reaches their plan, so Pat's session finds none of Sam's; a plan runs
// once; a line that is not the owner's own daily line names nothing; a write from another origin is refused; and the
// chat's model still has no forget (T-P6-07's seam).
import { describe, expect, it } from "vitest";
import { appRoutes } from "../../../packages/agent/src/http/app-routes.ts";
import { authorityWorld, type person, TENANT } from "../../workers/support/authority-world.ts";
import { pat, sam } from "./harness.ts";

const FACT = "Robin Uatsix keeps the spare office key in the grey drawer";
const OTHER = "Robin Uatsix's weekly standup is at 9:30 on Wednesdays";

async function world() {
  const w = authorityWorld({
    stores: true,
    seed: [sam, pat] as Array<ReturnType<typeof person>>,
    script: [
      { toolCall: { id: "w1", name: "memory_write", arguments: { target: "daily", text: FACT } } },
      { toolCall: { id: "w2", name: "memory_write", arguments: { target: "daily", text: OTHER } } },
      { text: "Saved both." },
    ],
  });
  const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
  await w.say(sam.email, "Remember two things about Robin Uatsix.", main);
  await w.chats.harness(main).instance.settled();
  const mem = w.host(sam.email).memory.mem;
  const lines = () => mem.rows<{ line: number; text: string }>("SELECT line, text FROM daily_lines WHERE scope = 'personal' ORDER BY line");
  const cite = (text: string) => {
    const v = lines().find((l) => l.text === text);
    const date = mem.rows<{ date: string }>("SELECT date FROM daily_lines WHERE text = ?", text)[0]?.date;
    return `memory/${date}.md#L${v?.line}`;
  };
  return { w, lines, cite, main };
}

describe("[P6] the owner's memory page forgets only on the owner's own confirmation (D-0043)", () => {
  it("the page lists the owner's lines with citations; a plan alone removes nothing", async () => {
    const { w, lines, cite } = await world();
    const view = (await w.http(sam.email, "GET", "/app/memory")).body as { ok: boolean; days: Array<{ lines: Array<{ citation: string; text: string }> }> };
    expect(view.ok).toBe(true);
    expect(view.days.flatMap((d) => d.lines).filter((l) => l.text === FACT || l.text === OTHER).map((l) => l.citation)).toEqual([cite(FACT), cite(OTHER)]);
    const before = lines();
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [cite(FACT)] })).body as { ok: boolean; planId: string; lines: string[] };
    expect([plan.ok, plan.lines]).toEqual([true, [cite(FACT)]]);
    // Planted: no confirmation, no forget.
    expect(lines()).toEqual(before);
  });

  it("only the owner's own session confirms; then the line is forgotten, the other untouched, and a second confirm runs nothing", async () => {
    const { w, lines, cite } = await world();
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [cite(FACT)] })).body as { planId: string };
    // Planted: Pat's session reaches Pat's own memory, which holds no such plan.
    const byPat = await w.http(pat.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId });
    expect([byPat.status, (byPat.body as { code: string }).code]).toEqual([404, "MEMORY_FORGET_UNKNOWN"]);
    expect(lines().map((l) => l.text)).toContain(FACT);
    // Planted: the agent's own principal on the Person is refused, so no route could confirm as the agent.
    expect(await w.host(sam.email).memory.forgetConfirm(plan.planId, `agent:${sam.email}`)).toMatchObject({ ok: false, code: "MEMORY_NOT_OWNER" });
    const ok = await w.http(sam.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId });
    expect([ok.status, (ok.body as { ok: boolean }).ok]).toEqual([200, true]);
    expect(lines().map((l) => l.text)).toEqual(expect.arrayContaining(["[forgotten]", OTHER]));
    expect(lines().map((l) => l.text)).not.toContain(FACT);
    const hits = await w.host(sam.email).memory.memorySearch({ queries: ["grey drawer office key"] }, sam.email);
    expect(hits.ok && hits.hits.some((h) => h.text.includes("grey drawer"))).toBe(false);
    const again = await w.http(sam.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId });
    expect([again.status, (again.body as { code: string }).code]).toEqual([409, "MEMORY_FORGET_STATE"]);
  });

  it("a line that is not the owner's own daily line names nothing, and an already forgotten one is not planned again", async () => {
    const { w, cite } = await world();
    for (const bad of ["MEMORY.md#L1", "memory/1999-01-01.md#L1", "../x#L1", "memory/people/pat-solo.md#L2"]) {
      const r = await w.http(sam.email, "POST", "/app/memory/forget", { lines: [bad] });
      expect([bad, (r.body as { code: string }).code]).toEqual([bad, "MEMORY_FORGET_LINE_UNKNOWN"]);
    }
    expect((await w.http(sam.email, "POST", "/app/memory/forget", { lines: [] })).status).toBe(400);
    const gone = cite(FACT);
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [gone] })).body as { planId: string };
    await w.http(sam.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId });
    expect(((await w.http(sam.email, "POST", "/app/memory/forget", { lines: [gone] })).body as { code?: string }).code).toBe("MEMORY_FORGET_LINE_UNKNOWN");
  });

  it("a forget posted from another origin is refused before it reaches the Person", async () => {
    const { w, lines, cite } = await world();
    const before = lines();
    const dir = { memoryPage: { view: async () => ({}), plan: async () => { throw new Error("reached"); }, confirm: async () => { throw new Error("reached"); } } };
    const req = new Request(`https://${TENANT}.example/app/memory/forget`, { method: "POST", headers: { origin: "https://elsewhere.example", "content-type": "application/json" }, body: JSON.stringify({ lines: [cite(FACT)] }) });
    const r = (await appRoutes(req, new URL(req.url), sam.email, dir as never)) as Response;
    expect([r.status, ((await r.json()) as { code: string }).code]).toEqual([403, "APP_ORIGIN"]);
    expect(lines()).toEqual(before);
    void w;
  });
});
