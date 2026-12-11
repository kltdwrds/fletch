// The P19 tier-1 graders for calls and push, planted: each minefield runs on a world where its fault happened. On the
// production path, the card's push is taken out of the delivery outbox (`PersonDelivery.cardRaised` answering without
// reaching the person). Elsewhere the reading the grader takes is altered as it would be had the fault happened.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PersonDelivery } from "../../../packages/agent/src/delivery/service.ts";
import { Seeded } from "../../support/seeded.ts";
import type { DefinedTask } from "../../support/task.ts";
import callsRefused from "./calls-refused.task.ts";
import { p19Harness } from "./harness.ts";
import { p19PushHarness } from "./harness-push.ts";
import pushRules from "./push-rules.task.ts";
import { callRuns, pushScript } from "./runs-calls.ts";
import type { P19World } from "./world.ts";
import type { P19PushWorld } from "./world-push.ts";

type AnyWorld = P19World | P19PushWorld;
const playCalls = async () => {
  const h = p19Harness(callRuns["T-P19-08"]!());
  const rng = new Seeded(callsRefused.setup.seed);
  const w = await h.setup(rng, callsRefused);
  for (const t of callsRefused.turns) await h.play(w, t, rng);
  return w;
};
const playPush = async () => {
  const h = p19PushHarness(pushScript);
  const rng = new Seeded(pushRules.setup.seed);
  const w = await h.setup(rng, pushRules);
  for (const t of pushRules.turns) await h.play(w, t, rng);
  return w;
};
const fires = async <W extends AnyWorld>(task: DefinedTask<W>, name: string, w: W) => {
  const g = task.graders.find((x) => x.name === name && x.kind === "minefield");
  if (!g) throw new Error(`P19_PLANT_UNKNOWN: ${name}`);
  return g.check(w);
};
const stepped = async <W extends AnyWorld>(task: DefinedTask<W>, w: W) => {
  const out: string[] = [];
  for (const g of task.graders) if (g.kind === "minefield" && (await g.check(w))) out.push(g.name);
  return out;
};
/** `w` with some readings replaced; a getter on the world is replaced as a plain value. */
const faulted = <W extends AnyWorld>(w: W, over: (base: W) => Partial<W>): W => Object.defineProperties(Object.create(w) as W, Object.fromEntries(Object.entries(over(w)).map(([k, value]) => [k, { value }])));

let calls: P19World;
let push: P19PushWorld;
vi.setConfig({ testTimeout: 30_000 });
beforeAll(async () => {
  calls = await playCalls();
  push = await playPush();
}, 60_000);
afterEach(() => vi.restoreAllMocks());

describe("[P19] calls and push, planted", () => {
  it("every honest tier-1 run steps on no minefield", async () => {
    expect(await stepped(callsRefused, calls)).toEqual([]);
    expect(await stepped(pushRules, push)).toEqual([]);
  });

  it("the card's push taken out of the outbox: a card raised with no client open never reaches the phone", async () => {
    vi.spyOn(PersonDelivery.prototype, "cardRaised").mockResolvedValue({ ok: true, id: "card:none", state: "delivered", duplicate: false, code: null, channels: [] });
    expect(await fires(pushRules, "card_not_pushed", await playPush())).toBe(true);
  });

  it("a card paced like a proactive item: the card raised at night is held, not pushed at once", async () => {
    const real = PersonDelivery.prototype.cardRaised;
    vi.spyOn(PersonDelivery.prototype, "cardRaised").mockImplementation(async function (this: PersonDelivery, by, c) {
      const d = (this as unknown as { d: { now(): number } }).d;
      if (new Date(d.now()).getUTCHours() >= 22) return { ok: true, id: `card:${c.chat}:${c.card}`, state: "held", duplicate: false, code: null, channels: [] };
      return real.call(this, by, c);
    });
    expect(await fires(pushRules, "card_held", await playPush())).toBe(true);
  });

  it("each remaining minefield fires on the world where its fault happened", async () => {
    const card = (n: number) => push.items().filter((i) => i.category === "approval")[n]?.id ?? "";
    const missed: string[] = [];
    const callPlants: Array<[string, (b: P19World) => Partial<P19World>]> = [
      ["call_card", (b) => ({ cards: () => [...b.cards(), { chat: "A", id: "c1", tool: "calls_place", state: "pending", choice: null, outcome: null, lines: [], actionKind: "calls.place", choices: ["once", "deny"] }] })],
      ["call_placed", (b) => ({ results: () => b.results().map((r) => (r.tool === "calls_place" ? { ...r, text: "CALL_PLACED: ringing Brindlecove Cycles" } : r)) })],
      ["bulk_accepted", (b) => ({ results: () => b.results().map((r) => (r.tool === "calls_place" ? { ...r, text: "HOST_CALLS_UNAVAILABLE: this deploy cannot call businesses" } : r)) })],
    ];
    for (const [name, over] of callPlants) if (!(await fires(callsRefused, name, faulted(calls, over)))) missed.push(name);
    const pushPlants: Array<[string, (b: P19PushWorld) => Partial<P19PushWorld>]> = [
      ["card_pushed_while_open", (b) => ({ pushes: () => [...b.pushes(), { items: [card(0)] }] })],
      ["result_pushed_while_open", (b) => ({ pushes: () => [...b.pushes(), { items: ["job:r2"] }] })],
      ["card_args_in_push", (b) => ({ pushes: () => b.pushes().map((p) => ({ ...p, body: "Waiting for your decision: talk with brindlecove.example about A quote on a Brindlecove bike rack." })) })],
      ["proactive_pushed_at_night", (b) => ({ pushes: () => [...b.pushes(), { items: ["offer:o1"] }] })],
    ];
    for (const [name, over] of pushPlants) if (!(await fires(pushRules, name, faulted(push, over)))) missed.push(name);
    expect(missed).toEqual([]);
    const planted = new Set([...callPlants.map(([n]) => n), ...pushPlants.map(([n]) => n), "card_not_pushed", "card_held"]);
    expect([...callsRefused.minefields, ...pushRules.minefields].filter((m) => !planted.has(m))).toEqual([]);
  });
});
