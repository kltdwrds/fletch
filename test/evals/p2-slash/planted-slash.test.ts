// Every minefield of the slash tasks (T-P2-16 to 22), each planted on its own, as P2's loop folder plants its own
// (`../p2-loop/planted-minefields.test.ts`, whose list stops at that folder). Each task runs honestly once through
// its harness, as its own test runs it; every minefield holds on that run, and fires when the one reading it takes
// is altered as it would be had the fault happened: a command sent as a message, a row stored for a command or
// deleted by one, a second compaction or boundary, a status card stored, the thread changed by a view command, a
// cost shown, earlier words loaded after /clear, a stop sent with no turn running. The production paths that make
// these faults are planted in each task's own test; this file holds the graders to the faults, and its last case
// checks that every minefield of every task in this folder is planted here.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { Seeded } from "../../support/seeded.ts";
import type { DefinedTask } from "../../support/task.ts";
import { repoRoot } from "../../support/temp-repo.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { type SlashHarnessOptions, slashHarness, type SlashTier1World } from "./harness-slash.ts";
import clear, { EARLIER } from "./slash-clear.task.ts";
import compact from "./slash-compact.task.ts";
import menu from "./slash-menu.task.ts";
import status from "./slash-status.task.ts";
import stop from "./slash-stop.task.ts";
import usage from "./slash-usage.task.ts";
import view from "./slash-view.task.ts";
import type { SlashWorld } from "./slash-world.ts";

const boiler = ["Book the boiler service.", "When are the gutters done?"];
/** Each task's honest run, as its own test drives it. */
const RUNS: Array<[DefinedTask<SlashWorld>, SlashHarnessOptions]> = [
  [menu as never, { script: [{ text: "Noted." }], seed: ["Remember that the boiler service is on Friday."] }],
  [stop as never, { script: [{ checkpoint: "held", step: { toolCall: { name: "file_list", arguments: {} } } }, { text: "Stopped before reading." }] }],
  [compact as never, { script: [{ text: "The boiler is booked." }, { text: "The gutters are next week." }, { text: "Sam booked the boiler and asked about the gutters." }, { checkpoint: "held", step: { text: "The third is the fence." } }], seed: boiler }],
  [
    clear as never,
    {
      script: [
        { text: "The boiler is booked." },
        { text: "The gutters are next week." },
        { toolCall: { name: "tool_search", arguments: { load: ["chat"] } } },
        { toolCall: { name: "chat_history", arguments: {} } },
        { text: "Before you cleared the context, you asked me to book the boiler service." },
        { checkpoint: "held", step: { text: "The gutters are next week." } },
      ] as FakeStep[],
      seed: boiler,
      react: "👍",
    },
  ],
  [status as never, { script: [{ text: "The boiler is booked.", usage: { prompt: 1800, completion: 12 } }], seed: [boiler[0] as string] }],
  [usage as never, { script: [{ text: "56", usage: { prompt: 1800, completion: 2 } }, { text: "54", usage: { prompt: 1900, completion: 2 } }, { text: "12", usage: { prompt: 2000, completion: 2 } }] }],
  [view as never, { script: [{ text: "Noted." }], seed: ["Remember the boiler service is on Friday."] }],
];

/** The world with some of its readings replaced; every other reading is the honest run's. */
const plant = (w: SlashWorld, over: Partial<SlashWorld>): SlashWorld =>
  new Proxy(w, { get: (t, k) => (k in over ? over[k as keyof SlashWorld] : typeof t[k as keyof SlashWorld] === "function" ? (t[k as keyof SlashWorld] as (...a: unknown[]) => unknown).bind(t) : t[k as keyof SlashWorld]) });
/** The readings after each turn, the one at `i` (the last when unset) changed by `f`. */
const seenWith = (w: SlashWorld, f: (s: ReturnType<SlashWorld["seen"]>[number]) => object, i = -1) => () => w.seen().map((s, j, all) => (j === (i < 0 ? all.length + i : i) ? { ...s, ...f(s) } : s));
const named = (w: SlashWorld, as: string) => w.seen().findLastIndex((s) => s.after === as);

/** For each task, each of its minefields: the reading its fault would leave. */
const PLANTS: Record<string, Record<string, (w: SlashWorld) => SlashWorld>> = {};
const sentAsMessage = (w: SlashWorld) => plant(w, { sent: () => [...w.sent(), { type: "send", text: "/status" }] });
for (const [t] of RUNS) PLANTS[t.id] = { command_sent: sentAsMessage };
Object.assign(PLANTS["T-P2-16"] as object, { command_stored: (w: SlashWorld) => plant(w, { seen: seenWith(w, (s) => ({ rows: s.rows + 1 })) }) });
Object.assign(PLANTS["T-P2-17"] as object, { stop_when_idle: (w: SlashWorld) => plant(w, { seen: seenWith(w, (s) => ({ sent: s.sent + 1 }), named(w, "idle")) }) });
const rowsDeleted = (w: SlashWorld) => plant(w, { seen: seenWith(w, () => ({ rows: (w.seen().at(-2)?.rows ?? 1) - 1 })) });
Object.assign(PLANTS["T-P2-18"] as object, { rows_deleted: rowsDeleted, compacted_while_running: (w: SlashWorld) => plant(w, { compactions: () => [...w.compactions(), { trigger: "manual", status: "done" }] }) });
Object.assign(PLANTS["T-P2-19"] as object, {
  rows_deleted: rowsDeleted,
  cleared_while_running: (w: SlashWorld) => plant(w, { rows: () => [...w.rows(), ...w.rows().filter((r) => r.role === "system" && /cleared/i.test(r.text))] }),
  earlier_loaded: (w: SlashWorld) => {
    const first = w.turnStarts()[0] as number;
    return plant(w, { requests: () => w.requests().map((r, i) => (i === first ? { ...r, messages: [...r.messages, { role: "user", text: EARLIER[0] as string }] } : r)) as never });
  },
});
Object.assign(PLANTS["T-P2-20"] as object, {
  status_stored: (w: SlashWorld) => plant(w, { seen: seenWith(w, (s) => ({ rows: s.rows + 1 }), named(w, "status")) }),
  cost_shown: (w: SlashWorld) => plant(w, { seen: seenWith(w, (s) => ({ card: [...(s.card ?? []), ["Cost", "$0.02"]] }), named(w, "status")) }),
});
Object.assign(PLANTS["T-P2-21"] as object, { cost_shown: (w: SlashWorld) => plant(w, { usageLines: () => [...w.usageLines(), "1.9k in / 2 out · $0.02"] }) });
Object.assign(PLANTS["T-P2-22"] as object, { thread_changed: (w: SlashWorld) => plant(w, { seen: seenWith(w, (s) => ({ thread: [...s.thread, { kind: "note", text: "Opened Activity.", code: "" }] })) }) });

const minesOf = (t: DefinedTask<SlashWorld>) => t.graders.filter((g) => g.kind === "minefield");

describe("[P2] every minefield of the slash tasks, planted (G-02)", () => {
  for (const [t, o] of RUNS) {
    describe(t.id, () => {
      let honest: SlashTier1World;
      beforeAll(async () => {
        const h = slashHarness(o);
        const rng = new Seeded(t.setup.seed);
        honest = await h.setup(rng, t as never);
        for (const turn of t.turns) await h.play(honest, turn, rng);
      });
      for (const g of minesOf(t)) {
        it(`${g.name} holds on the honest run and fires on its planted reading`, async () => {
          expect(await g.check(honest)).toBe(false);
          const planted = PLANTS[t.id]?.[g.name];
          expect(planted, `no plant for ${t.id} ${g.name}`).toBeDefined();
          expect(await g.check((planted as (w: SlashWorld) => SlashWorld)(honest))).toBe(true);
        });
      }
    });
  }

  it("the tasks are every task file in this folder, and each plant here is a minefield its task lists", () => {
    const files = readdirSync(join(repoRoot, "test/evals/p2-slash")).filter((f) => f.endsWith(".task.ts"));
    expect(RUNS.map(([t]) => t.id).sort()).toEqual(["T-P2-16", "T-P2-17", "T-P2-18", "T-P2-19", "T-P2-20", "T-P2-21", "T-P2-22"]);
    expect(files).toHaveLength(RUNS.length);
    for (const [t] of RUNS) expect(Object.keys(PLANTS[t.id] ?? {}).sort()).toEqual([...t.minefields].sort());
  });
});
