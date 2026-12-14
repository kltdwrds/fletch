// The owner's memory page's forget (D-0043, B-P6-08), planted on the production path: the app's routes over Sam's real
// `Person` memory, as `index.ts` wires them. Each guard is a violation tried and refused: a plan removes nothing until
// it is confirmed; only the session's own person reaches their plan, so Pat's session finds none of Sam's; a plan runs
// once; a line that is not the owner's own daily line names nothing; a write from another origin is refused; and a
// plan names every other line that still holds the words, so the page never says search lost what it still finds
// (B-P6-09). The chat's model having no forget is T-P6-07's, not this file's.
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
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [cite(FACT)] })).body as { ok: boolean; planId: string; lines: string[]; holders: string[] };
    expect([plan.ok, plan.lines, plan.holders]).toEqual([true, [cite(FACT)], []]);
    // Planted: no confirmation, no forget.
    expect(lines()).toEqual(before);
  });

  it("only the owner's own session confirms; then the line is forgotten, the other untouched, and a second confirm runs nothing", async () => {
    const { w, lines, cite } = await world();
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [cite(FACT)] })).body as { planId: string };
    // Planted: Pat's session reaches Pat's own memory, which holds no such plan, whatever person the body names.
    const byPat = await w.http(pat.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId, person: sam.email });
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

  it("a line saved with a person page: the plan names the page and index lines that still hold its words, and they do", async () => {
    const said = "Pat Solo is my sister-in-law and visits every summer";
    const w = authorityWorld({
      stores: true,
      seed: [sam, pat] as Array<ReturnType<typeof person>>,
      script: [{ toolCall: { id: "p1", name: "memory_write", arguments: { target: "person", name: "Pat Solo", relationship: "sister-in-law; visits every summer" } } }, { text: "Saved." }],
    });
    const main = (await w.http(sam.email, "GET", "/app/chats")).body.main as string;
    await w.say(sam.email, said, main);
    await w.chats.harness(main).instance.settled();
    const mem = w.host(sam.email).memory.mem;
    const row = mem.rows<{ date: string; line: number }>("SELECT date, line FROM daily_lines WHERE text LIKE 'Pat Solo:%'")[0];
    expect(row).toBeDefined();
    const plan = (await w.http(sam.email, "POST", "/app/memory/forget", { lines: [`memory/${row?.date}.md#L${row?.line}`] })).body as { planId: string; holders: string[] };
    // Planted: a plan that names nothing else would let the page say search lost words it still finds.
    expect(plan.holders).toEqual(expect.arrayContaining([expect.stringMatching(/^memory\/people\/pat-solo\.md#L\d+$/), expect.stringMatching(/^memory\/people\/INDEX\.md#L\d+$/)]));
    await w.http(sam.email, "POST", "/app/memory/forget/confirm", { planId: plan.planId });
    const hits = await w.host(sam.email).memory.memorySearch({ queries: ["sister-in-law summer"] }, sam.email);
    // What search still finds holding the words is exactly what the plan named (a heading near them is not a holder).
    const holding = hits.ok ? hits.hits.filter((h) => h.text.includes("sister-in-law")).map((h) => h.citation) : [];
    expect(holding.length).toBeGreaterThan(0);
    expect(holding.filter((c) => !plan.holders.includes(c))).toEqual([]);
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
