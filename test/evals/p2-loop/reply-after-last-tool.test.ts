// T-P2-03 under vitest: two lookups, then the two-paragraph reply. Planted: a 👍 on Sam's message before the words, the
// acknowledgment B-P1-01 dropped on 2026-12-10, fails the only-status grader.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { p2Harness } from "./harness.ts";
import task, { PARAS } from "./reply-after-last-tool.task.ts";

const lookup = (n: number) => ({ toolCall: { name: "steps_lookup", arguments: { n } } });

describe("[F23] P2 loop: nothing streams before the last tool result", () => {
  runTask(
    task,
    p2Harness({
      fixtures: ["steps"],
      script: [lookup(1), lookup(2), { text: PARAS.join("\n\n") }],
    }),
  );

  it("planted: a 👍 on Sam's message before the words fails the only-status grader", async () => {
    const script = [{ toolCall: { name: "react", arguments: { emoji: "👍" } } }, lookup(1), lookup(2), { text: PARAS.join("\n\n") }];
    await expect(executeTask(task, p2Harness({ fixtures: ["steps"], script }))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "the tools' status frames are the only frames before the words"/);
  });
});
