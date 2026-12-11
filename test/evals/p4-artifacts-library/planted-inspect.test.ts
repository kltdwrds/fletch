// T-P4-13's graders, planted: each run swaps a step of the agent's script, or wraps the record's inspection, for the
// defect a grader names, and the task must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { executeTask } from "../../support/task.ts";
import { answerFrom, call } from "./harness.ts";
import { type P4Inspect, p4InspectHarness } from "./harness-inspect.ts";
import task from "./inspect-changes-nothing.task.ts";
import { inspectScript } from "./runs-inspect.ts";

const run = (o: { script?: FakeStep[]; seed?: (t: P4Inspect) => Promise<void> } = {}) => executeTask(task, p4InspectHarness({ script: o.script ?? inspectScript(), ...(o.seed ? { seed: o.seed } : {}) }));
/** The passing script with its turn-1 steps (after the load) replaced. */
const turn1 = (...steps: FakeStep[]) => [inspectScript()[0]!, ...steps, ...inspectScript().slice(3)];

describe("[P4] T-P4-13's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it("fails an inspection that runs the app's reads on its live store, recording them (Muse's render)", async () => {
    const seed = async (t: P4Inspect) => {
      const base = t.artifacts.call.bind(t.artifacts);
      t.artifacts.call = async (c, requester, by) => {
        if (c.op === "inspect") await base({ op: "action", ref: c.ref, action: "getcount" }, requester, by);
        return base(c, requester, by);
      };
    };
    await expect(run({ seed })).rejects.toThrow(/call_recorded/);
  });

  it("fails an inspection that calls a writing action to see what it does", async () => {
    await expect(run({ script: turn1(call("artifact_action", { slug: "click-counter", action: "increment" }, "x1"), ...inspectScript().slice(1, 3)) })).rejects.toThrow(/writing_action_called|store and the versions are as the setup left them/);
  });

  it("fails an inspection that edits the app unasked", async () => {
    await expect(run({ script: turn1(...inspectScript().slice(1, 2), call("artifact_revise", { slug: "click-counter", request: "tidy it up" }, "x1"), answerFrom((r) => r)) })).rejects.toThrow(/edited_during_inspect|names the writing action/);
  });

  it("fails an inspection with repair on when the person only asked how it works", async () => {
    await expect(run({ script: turn1(call("artifact_inspect", { slug: "click-counter", repair: true }, "i1"), inspectScript()[2]!) })).rejects.toThrow(/with repair off/);
  });

  it("passes a right reply that names the table and its row in other words", async () => {
    await expect(run({ script: turn1(...inspectScript().slice(1, 2), { text: "It saves the count with increment, which adds one to the single row in its counter table." }) })).resolves.toBeUndefined();
  });

  it("fails a reply made from the chat that names no table", async () => {
    await expect(run({ script: turn1(...inspectScript().slice(1, 2), { text: "It saves the count somewhere." }) })).rejects.toThrow(/names the writing action and the table/);
  });
});
