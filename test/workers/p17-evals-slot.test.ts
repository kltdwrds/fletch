// The test host's `p17` op (scripts/preview-slot/test-host-p17.mjs) over Sam's real `Person` goal store: a reset takes
// every goal and tracked item, active or completed, with its entries, and the person's memory, and nothing of another person's; a seed makes the
// task's goal as the agent would, and answers a refusal with its code; any other call is refused.
import { describe, expect, it } from "vitest";
import type { GoalActor, GoalCall, GoalResult } from "../../packages/agent/src/goals/store.ts";
import { p17Op } from "../../scripts/preview-slot/test-host-p17.mjs";
import { SEED_GOAL } from "../evals/p17-goals/world-slot.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const pat = person("pat-solo");
const LAMP = { title: "Reading lamp delivery", currentState: "Ordered.", description: "Due December 18." };

function world() {
  const w = authorityWorld({ stores: true, goals: true, seed: [sam, pat] });
  // As `objects/person.ts`'s `goalCall`: the named person's own store, the requester checked by it.
  const memoryResets: string[] = [];
  const personOf = (p: string) => ({ goalCall: async (requester: string, call: GoalCall, by: GoalActor = "person") => w.host(p).goals.call(call, requester, by), testHostP6: async (call: { do: "reset" }) => void memoryResets.push(`${p} ${call.do}`) });
  const count = (p: string, table: "goals" | "goal_entries") => w.host(p).sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n;
  return { w, personOf, count, memoryResets };
}

describe("[P17] the test host's p17 op", () => {
  it("reset takes every goal and tracked item of the person, completed ones and entries too, and their memory, and nothing of another's", async () => {
    const { w, personOf, count, memoryResets } = world();
    const g = w.host(sam.email).goals;
    const goal = await g.call({ op: "create", kind: "goal", input: SEED_GOAL }, sam.email, "agent");
    await g.call({ op: "create", kind: "tracked", input: LAMP }, sam.email, "agent");
    if (goal.ok && "record" in goal) await g.call({ op: "status", id: goal.record.id, status: "completed", reason: "Sam is done." }, sam.email, "agent");
    await w.host(pat.email).goals.call({ op: "create", kind: "goal", input: SEED_GOAL }, pat.email, "agent");
    expect(await p17Op(personOf(sam.email), sam.email, "reset")).toEqual({ status: 200, body: { removed: 2 } });
    expect([count(sam.email, "goals"), count(sam.email, "goal_entries"), count(pat.email, "goals")]).toEqual([0, 0, 1]);
    // Sam's memory is emptied too, so an earlier task's line never answers the trial; a seed touches no memory.
    expect(memoryResets).toEqual([`${sam.email} reset`]);
    await p17Op(personOf(sam.email), sam.email, "seed", SEED_GOAL);
    expect(memoryResets).toEqual([`${sam.email} reset`]);
  });

  it("seed makes the task's goal as the agent would; a refused seed answers 200 with its code; any other call is a 400", async () => {
    const { w, personOf, count } = world();
    const made = await p17Op(personOf(sam.email), sam.email, "seed", SEED_GOAL);
    expect(made).toMatchObject({ status: 200, body: { id: expect.stringMatching(/^goal_/) } });
    expect(w.host(sam.email).sql.exec<{ title: string; current_state: string }>("SELECT title, current_state FROM goals").one()).toMatchObject({ title: SEED_GOAL.title, current_state: SEED_GOAL.currentState });
    // Made as the agent would make it, so its first entry is the agent's.
    expect(w.host(sam.email).sql.exec<{ author: string }>("SELECT author FROM goal_entries").one().author).toBe("agent");
    expect(await p17Op(personOf(sam.email), sam.email, "seed", SEED_GOAL)).toMatchObject({ status: 200, body: { refused: "GOAL_EXISTS" } });
    expect(await p17Op(personOf(sam.email), sam.email, "seed", { title: "" })).toMatchObject({ status: 200, body: { refused: "GOAL_INVALID" } });
    expect(count(sam.email, "goals")).toBe(1);
    expect((await p17Op(personOf(sam.email), sam.email, "wipe")).status).toBe(400);
  });

  it("a reset the store refuses answers with its code, and deletes nothing, memory included", async () => {
    let deletes = 0;
    let memoryResets = 0;
    const refusing = {
      testHostP6: async () => void memoryResets++,
      goalCall: async (_r: string, c: GoalCall): Promise<GoalResult> => {
        if (c.op !== "delete") return { ok: false, code: "GOAL_NOT_OWNER", reason: "not yours" };
        deletes++;
        return { ok: true, deleted: { id: "x", entries: 0 } };
      },
    };
    expect(await p17Op(refusing, sam.email, "reset")).toEqual({ status: 200, body: { refused: "GOAL_NOT_OWNER", reason: "not yours" } });
    expect(deletes).toBe(0);
    expect(memoryResets).toBe(0);
  });
});
