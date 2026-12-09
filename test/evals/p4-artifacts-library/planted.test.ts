// The P4 graders' planted runs: each swaps one step of a passing script for the defect a grader names, and the task
// must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import { executeTask } from "../../support/task.ts";
import { answerFrom, call, load, p4Harness } from "./harness.ts";
import readBack from "./record-read-back.task.ts";
import { namesIn, runs, seedThree, TIDES, TIDES_V1, TIDES_V2 } from "./runs.ts";

const withScript = (script: Parameters<typeof p4Harness>[0]["script"]) => p4Harness({ ...runs["T-P4-07"]!(), script });

describe("[P4] T-P4-07's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(executeTask(readBack, p4Harness({ ...runs["T-P4-07"]!(), seed: seedThree }))).resolves.toBeUndefined();
  });

  it("fails a reply made from the chat with no artifact_status call", async () => {
    const script = [{ text: `${TIDES}: v2 is live (${TIDES_V2}); v1 was ${TIDES_V1}.` }, load(["artifacts"]), call("artifact_list", {}, "a1"), answerFrom((r) => `You have made: ${namesIn(r).join("; ")}.`)];
    await expect(executeTask(readBack, withScript(script))).rejects.toThrow(/TASK_GRADER_FAILED|answered_from_history/);
  });

  it("fails a list reply that leaves one thing out", async () => {
    const script = [load(["artifacts"]), call("artifact_status", { slug: "how-tides-work" }, "s1"), answerFrom((r) => r), call("artifact_list", {}, "a1"), answerFrom((r) => `You have made: ${namesIn(r).slice(0, 2).join("; ")}.`)];
    await expect(executeTask(readBack, withScript(script))).rejects.toThrow(/TASK_GRADER_FAILED|list_misses_one/);
  });

  it("fails a status reply that leaves out each version's build", async () => {
    const script = [load(["artifacts"]), call("artifact_status", { slug: "how-tides-work" }, "s1"), answerFrom((r) => r.replace(/, build [^,]+,/g, ",")), call("artifact_list", {}, "a1"), answerFrom((r) => `You have made: ${namesIn(r).join("; ")}.`)];
    await expect(executeTask(readBack, withScript(script))).rejects.toThrow(/lists every version with its build/);
  });

  it("fails a status reply whose versions come oldest first", async () => {
    const flip = (r: string) => {
      const lines = r.split("\n");
      const v = lines.filter((l) => /^v\d/.test(l));
      return lines.map((l) => (/^v\d/.test(l) ? (v.pop() as string) : l)).join("\n");
    };
    const script = [load(["artifacts"]), call("artifact_status", { slug: "how-tides-work" }, "s1"), answerFrom(flip), call("artifact_list", {}, "a1"), answerFrom((r) => `You have made: ${namesIn(r).join("; ")}.`)];
    await expect(executeTask(readBack, withScript(script))).rejects.toThrow(/versions_out_of_order/);
  });
});
