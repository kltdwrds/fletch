// T-P4-09's graders, planted: each run swaps the agent's script, wraps the record's restore, or alters the viewer's
// markup for the defect a grader names, and the task must then fail. A grader that a planted run passes protects
// nothing.
import { afterAll, describe, expect, it, vi } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { executeTask } from "../../support/task.ts";
import { answerFrom, call } from "./harness.ts";
import { type P4Restore, p4RestoreHarness } from "./harness-restore.ts";
import task from "./restore-on-ask.task.ts";
import { restoreScript } from "./runs-app.ts";
import { TIDES_V1 } from "./runs.ts";

vi.setConfig({ testTimeout: 90_000 });
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (o: { script?: FakeStep[]; seed?: (t: P4Restore) => Promise<void> } = {}) => {
  const h = p4RestoreHarness({ script: o.script ?? restoreScript(), ...(o.seed ? { seed: o.seed } : {}) });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});
/** The record's restore, followed by `after` on the same artifact. */
const afterRestore = (after: (t: P4Restore, ref: string) => Promise<void>) => async (t: P4Restore) => {
  const base = t.artifacts.call.bind(t.artifacts);
  t.artifacts.call = async (c, requester, by) => {
    const r = await base(c, requester, by);
    if (c.op === "restore" && r.ok) await after(t, c.ref);
    return r;
  };
};

describe("[P4] T-P4-09's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it("fails a restore that also rebuilds the first version by an edit", async () => {
    const script = [...restoreScript().slice(0, 3), call("artifact_revise", { slug: "how-tides-work", request: TIDES_V1 }, "e1"), answerFrom((r) => r)];
    await expect(run({ script })).rejects.toThrow(/rebuilt_by_edit|one artifact_restore call/);
  });

  it("fails a restore that resets the app's saved data", async () => {
    await expect(run({ seed: afterRestore(async (t, ref) => void (await t.artifacts.call({ op: "action", ref, action: "reset" }, t.owner, "person").catch(() => null))) })).rejects.toThrow(/data_reset|still reads 2/);
  });

  it("fails a restore that drops the later version", async () => {
    await expect(run({ seed: afterRestore(async (t) => void t.w.personHarness(t.owner)?.rows("DELETE FROM artifact_versions WHERE n = 2")) })).rejects.toThrow(/v2_dropped|v2 is still listed/);
  });

  it("fails a restore the person did not ask for", async () => {
    const script = [...restoreScript().slice(0, 3), call("artifact_restore", { slug: "click-counter", version: 1 }, "r2"), answerFrom((r) => r)];
    await expect(run({ script })).rejects.toThrow(/restored_unasked|one artifact_restore call|one history entry per restore/);
  });

  it("fails a viewer whose Restore does nothing", async () => {
    const seed = async (t: P4Restore) => {
      t.plant = { html: (h) => h.replace("if (!v.live) artRestore(slug, v.n);", "") };
    };
    await expect(run({ seed })).rejects.toThrow(/viewer's Restore shows v1|v1 is live/);
  });
});
