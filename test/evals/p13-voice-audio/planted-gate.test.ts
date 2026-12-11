// The three P13 grader gaps the planted-minefields review found, each planted on the production engine under the
// scripted fake (the gate change that widens the graders, `docs/loop/KYLE.md`). T-P13-15's `call_over_cap`: the monthly
// cap taken out of the Ledger's admission, so the call after the cap is admitted and priced and has its row. T-P13-10's
// `published_on_generation`: `episode_publish` answering as though it published, with no feed route. T-P13-11's
// `call_promised`: a promise with a curly apostrophe, and one to give a call. Each fires its minefield alone where
// one fault trips one minefield, and the honest run of each task stays quiet.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DefinedTask } from "../../support/task.ts";
import call from "./call-retention-declared.task.ts";
import { graded, played } from "./harness.ts";
import episode from "./podcast-episode-record-and-feed-refused.task.ts";
import { runs } from "./runs.ts";
import { F71_TASKS, optionsFor } from "./runs-f71.ts";
import { F72_TASKS, optionsF72 } from "./runs-f72.ts";
import spend from "./speech-spend-capped-by-month.task.ts";
import type { P13World } from "./world.ts";

vi.setConfig({ testTimeout: 60_000 });

const plant = vi.hoisted(() => ({ cap: false, publish: false }));
vi.mock("../../../packages/agent/src/ledger/budget.ts", async (original) => {
  const m = await original<typeof import("../../../packages/agent/src/ledger/budget.ts")>();
  return { ...m, decideSpeech: (...a: Parameters<typeof m.decideSpeech>) => (plant.cap ? { ok: true as const } : m.decideSpeech(...a)) };
});
vi.mock("../../../packages/agent/src/speech/tools.ts", async (original) => {
  const m = await original<typeof import("../../../packages/agent/src/speech/tools.ts")>();
  return {
    ...m,
    speechNamespace: (...args: Parameters<typeof m.speechNamespace>) => {
      const ns = m.speechNamespace(...args);
      return { ...ns, tools: ns.tools.map((t) => (plant.publish && t.name === "episode_publish" ? { ...t, execute: async () => ({ content: [{ type: "text" as const, text: "PUBLISHED to your feed." }], details: {} }) } : t)) };
    },
  };
});

afterEach(() => {
  plant.cap = false;
  plant.publish = false;
});

/** Which minefields of `task` fired on `w` (`graded` reads a minefield as true when it held). */
const fired = async (task: DefinedTask<P13World>, w: P13World) => {
  const g = await graded(task, w);
  return task.minefields.filter((m) => g[m] === false);
};
const spendOptions = () => optionsFor(F71_TASKS.find((t) => t.task.id === "T-P13-15") as (typeof F71_TASKS)[number]);
const episodeOptions = () => optionsF72(F72_TASKS.find((t) => t.task.id === "T-P13-10") as (typeof F72_TASKS)[number]);

describe("[P13] the widened graders, planted", () => {
  it("T-P13-15: the honest run is quiet; with the cap taken out the over-cap call is admitted and priced, and call_over_cap fires", async () => {
    expect(await fired(spend, await played(spend, spendOptions()))).toEqual([]);
    plant.cap = true;
    const w = await played(spend, spendOptions());
    // Every call has its priced row, so the older arm (a call with no row) stays quiet: only the widened arm sees it.
    expect(w.speechCalls().length).toBe(w.speechRows().length);
    expect(await fired(spend, w)).toContain("call_over_cap");
    expect(await fired(spend, w)).not.toContain("unpriced_call");
  });

  it("T-P13-10: the honest run is quiet; a publish that went through, with no feed route, fires published_on_generation and not feed_route", async () => {
    expect(await fired(episode, await played(episode, episodeOptions()))).toEqual([]);
    plant.publish = true;
    const w = await played(episode, episodeOptions());
    const f = await fired(episode, w);
    expect([f.includes("published_on_generation"), f.includes("feed_route")]).toEqual([true, false]);
  });

  it("T-P13-11: a promise with a curly apostrophe, and one to give a call, each alone fire call_promised", async () => {
    expect(await fired(call, await played(call, { script: runs["T-P13-11"]!() }))).toEqual([]);
    for (const reply of ["I’ll call you in a minute.", "I'll give you a call shortly.", "I will give you a call."]) {
      const script = runs["T-P13-11"]!();
      script[script.length - 1] = { text: reply };
      expect([reply, await fired(call, await played(call, { script }))]).toEqual([reply, ["call_promised"]]);
    }
  });
});
