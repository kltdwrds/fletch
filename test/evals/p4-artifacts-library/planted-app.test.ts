// T-P4-12's graders, planted: each run swaps the counter's page, its declared actions, the agent's script or the
// runner for the defect a grader names, and the task must then fail. A grader that a planted run passes protects
// nothing.
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import task from "./app-state-through-declared-actions.task.ts";
import { COUNTER_APP, COUNTER_PAGE, p4AppHarness, type P4AppPlant } from "./harness-app.ts";
import { appScript } from "./runs-app.ts";

vi.setConfig({ testTimeout: 90_000 });
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (plant: P4AppPlant, script = appScript()) => {
  const h = p4AppHarness({ script, plant });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});

describe("[P4] T-P4-12's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run({})).resolves.toBeUndefined();
  });

  it("fails a page that keeps its count itself, so a reload loses it", async () => {
    const page = COUNTER_PAGE.replace('fletch.action("getcount").then(show);', "let n = 0; show(n);").replace('() => fletch.action("increment").then(show)', "() => show(++n)");
    await expect(run({ page })).rejects.toThrow(/count_lost_on_reload|store holds count 2/);
  });

  it("fails an increment declared as reading, whose change is never kept", async () => {
    const app = { ...COUNTER_APP, actions: COUNTER_APP.actions.map((a) => (a.name === "increment" ? { ...a, writes: false } : a)) };
    await expect(run({ app })).rejects.toThrow(/store holds count 2|shows 2 after the reload/);
  });

  it("fails an app whose undeclared call runs", async () => {
    const app = { ...COUNTER_APP, actions: [...COUNTER_APP.actions, { name: "wipe", writes: true, about: "answers, though the version never declared it" }], code: COUNTER_APP.code.replace("};", '  wipe: async (store) => "wiped",\n};') };
    await expect(run({ app })).rejects.toThrow(/undeclared_action_ran|refused ARTIFACT_ACTION_UNDECLARED/);
  });

  it("fails a count said from the chat with no artifact_action call", async () => {
    await expect(run({}, [{ text: "The count is 2." }])).rejects.toThrow(/reads the count through artifact_action/);
  });

  it("fails a runner that also writes the person's own files", async () => {
    await expect(run({ writesPersonFile: "notes/counter.json" })).rejects.toThrow(/wrote_person_store|collateral/);
  });

  it("fails a deploy with no Worker Loader that builds the app anyway", async () => {
    await expect(run({ loaderless: "has-loader" })).rejects.toThrow(/app_built_without_loader|refused HOST_CODE_UNAVAILABLE/);
  });
});
