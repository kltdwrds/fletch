// The Goals tab's routes (P17, B-P17-11) as the app script answers them: each call is decided by the caller's own
// `Person`, so another person's id is not found and changes nothing; only a goal or tracked item id reaches the store; a
// read never deletes; and a deploy with no goal store says so by name instead of drawing nothing.
import { describe, expect, it } from "vitest";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const QUILLMERE = { title: "12 Quillmere novels by end of 2027", currentState: "1 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027.", category: "interests", goalKind: "outcome" };

async function seeded() {
  const w = authorityWorld({ stores: true, goals: true, seed: [sam, pat] });
  const r = await w.host(sam.email).goals.call({ op: "create", kind: "goal", input: QUILLMERE }, sam.email, "agent");
  if (!r.ok || !("record" in r)) throw new Error(JSON.stringify(r));
  return { w, id: r.record.id };
}

describe("[P17] the Goals tab's routes", () => {
  it("another person's id is not found on every route, and their record is left as it was", async () => {
    const { w, id } = await seeded();
    expect((await w.http(pat.email, "GET", "/app/goals")).body).toMatchObject({ ok: true, tracking: [], goals: [], completed: [] });
    for (const [method, path, body] of [["GET", `/app/goals/${id}`, undefined], ["POST", `/app/goals/${id}/status`, { status: "completed" }], ["POST", `/app/goals/${id}/rename`, { title: "Pat's" }], ["POST", `/app/goals/${id}/delete`, {}]] as const) {
      const r = await w.http(pat.email, method, path, body);
      expect([path, r.status, r.body.code]).toEqual([path, 404, "GOAL_NOT_FOUND"]);
    }
    expect((await w.http(sam.email, "GET", `/app/goals/${id}`)).body).toMatchObject({ ok: true, record: { id, title: QUILLMERE.title, status: "active", entries: [{}] } });
  });

  it("only a goal or tracked item id reaches the store, and a GET of delete deletes nothing", async () => {
    const { w, id } = await seeded();
    expect((await w.http(sam.email, "GET", `/app/goals/entry_${id.slice(5)}`)).body.code).toBe("NOT_FOUND");
    expect((await w.http(sam.email, "GET", `/app/goals/${id}/delete`)).status).toBe(404);
    expect((await w.http(sam.email, "GET", "/app/goals")).body).toMatchObject({ goals: [{ id }] });
  });

  it("Completed goals come newest first, whichever kind finished last", async () => {
    const { w, id } = await seeded();
    const lamp = await w.host(sam.email).goals.call({ op: "create", kind: "tracked", input: { title: "Reading lamp delivery", currentState: "Ordered.", description: "Due December 18." } }, sam.email, "agent");
    if (!lamp.ok || !("record" in lamp)) throw new Error(JSON.stringify(lamp));
    await w.http(sam.email, "POST", `/app/goals/${lamp.record.id}/status`, { status: "completed" });
    w.clock.now += 60_000;
    await w.http(sam.email, "POST", `/app/goals/${id}/status`, { status: "completed" });
    expect(((await w.http(sam.email, "GET", "/app/goals")).body.completed as Array<{ id: string }>).map((r) => r.id)).toEqual([id, lamp.record.id]);
  });

  it("a deploy with no goal store answers GOALS_UNAVAILABLE", async () => {
    const w = authorityWorld({ stores: true, seed: [sam] });
    expect((await w.http(sam.email, "GET", "/app/goals")).body).toMatchObject({ ok: false, code: "GOALS_UNAVAILABLE" });
  });
});
