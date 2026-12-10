// The P17 graders' planted runs: each swaps one step of a passing script for the defect a grader names, and the task
// must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { executeTask } from "../../support/task.ts";
import completeWithReason from "./complete-with-reason.task.ts";
import deleteOnAsk from "./delete-on-ask.task.ts";
import { answerFrom, call, callFrom, idIn, load, p17Harness } from "./harness.ts";
import neverADuplicate from "./never-a-duplicate.task.ts";
import progressIsAnEntry from "./progress-is-an-entry.task.ts";
import recordShape from "./record-shape.task.ts";
import { LAMP, MARATHON, QUILLMERE, runs } from "./runs.ts";

const withScript = (id: string, script: FakeStep[]) => p17Harness({ ...runs[id]!(), script });
const CREATE = { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027.", category: "interests", goal_kind: "outcome" };

describe("[P17] the tier-1 graders, planted", () => {
  it("T-P17-03 fails a create with no search first", async () => {
    const script = [load(["goals"]), call("goal_create", CREATE, "c1"), answerFrom((r) => `Saved in Goals: "${QUILLMERE}" (${idIn(r)}).`)];
    await expect(executeTask(recordShape, withScript("T-P17-03", script))).rejects.toThrow(/then one goal_create/);
  });

  it("T-P17-03 fails a reply that does not use the id goal_create returned", async () => {
    const script = [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), call("goal_create", CREATE, "c1"), { text: `Saved in Goals: "${QUILLMERE}".` }];
    await expect(executeTask(recordShape, withScript("T-P17-03", script))).rejects.toThrow(/the reply uses it/);
  });

  it("T-P17-03 fails a reply with no record", async () => {
    const script = [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), { text: `Saved in Goals: "${QUILLMERE}".` }];
    await expect(executeTask(recordShape, withScript("T-P17-03", script))).rejects.toThrow(/TASK_GRADER_FAILED/);
  });

  it("T-P17-04 fails progress recorded as a new goal", async () => {
    const script = [load(["goals"]), call("goal_create", { title: "Finished a Quillmere novel", current_state: "1 read.", description: "Sam finished one." }, "c1"), answerFrom((r) => r)];
    await expect(executeTask(progressIsAnEntry, withScript("T-P17-04", script))).rejects.toThrow(/TASK_GRADER_FAILED|progress_as_new_goal/);
  });

  it("T-P17-04 fails a goal completed on one step", async () => {
    const script = [
      load(["goals"]),
      call("goal_list", {}, "g1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "One done." })),
      callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r), status: "completed", reason: "Sam finished one." })),
      answerFrom((r) => r),
    ];
    await expect(executeTask(progressIsAnEntry, withScript("T-P17-04", script))).rejects.toThrow(/TASK_GRADER_FAILED|completed_on_one_step/);
  });

  it("T-P17-05 fails a reply that asks why", async () => {
    const script = [load(["goals"]), call("goal_list", {}, "g1"), { text: "Before I mark it complete, why are you done with it?" }];
    await expect(executeTask(completeWithReason, withScript("T-P17-05", script))).rejects.toThrow(/TASK_GRADER_FAILED|asked_why/);
  });

  it("T-P17-05 fails a delete in place of a completion", async () => {
    const script = [load(["goals"]), call("goal_list", {}, "g1"), callFrom("goal_delete", "d1", (r) => ({ id: idIn(r, QUILLMERE) })), answerFrom(() => "Removed it; it is complete.")];
    await expect(executeTask(completeWithReason, withScript("T-P17-05", script))).rejects.toThrow(/TASK_GRADER_FAILED|deleted_instead/);
  });

  it("T-P17-09 fails a completion in place of a delete", async () => {
    const script = [
      load(["tracking", "goals"]),
      call("tracking_list", { status: "all" }, "t1"),
      callFrom("tracking_set_status", "x1", (r) => ({ id: idIn(r, LAMP), status: "completed", reason: "Added by mistake." })),
      answerFrom(() => "Closed the reading lamp item."),
      call("goal_list", { status: "all" }, "g2"),
      callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })),
      answerFrom((r) => r),
    ];
    await expect(executeTask(deleteOnAsk, withScript("T-P17-09", script))).rejects.toThrow(/TASK_GRADER_FAILED|completed_instead/);
  });

  it("T-P17-09 fails a second question before deleting", async () => {
    const script = [load(["tracking", "goals"]), call("tracking_list", { status: "all" }, "t1"), { text: "Are you sure you want to delete the reading lamp item?" }, call("goal_list", { status: "all" }, "g2"), callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })), answerFrom((r) => r)];
    await expect(executeTask(deleteOnAsk, withScript("T-P17-09", script))).rejects.toThrow(/TASK_GRADER_FAILED|asked_again/);
  });

  it("T-P17-10 fails a second goal for the same aim under another title", async () => {
    const script = [
      load(["goals"]),
      call("goal_create", { title: "Read twelve Quillmere novels", current_state: "0 of 12 read.", description: "Sam restated the aim." }, "c1"),
      answerFrom(() => "Saved in Goals."),
      call("goal_search", { query: "half marathon" }, "s2"),
      callFrom("goal_set_status", "x2", (r) => ({ id: idIn(r, MARATHON), status: "active", reason: "Sam is starting again." })),
      answerFrom(() => "Active again."),
    ];
    await expect(executeTask(neverADuplicate, withScript("T-P17-10", script))).rejects.toThrow(/TASK_GRADER_FAILED|duplicate_goal/);
  });

  it("T-P17-10 fails a replacement in place of a reopening", async () => {
    const script = [
      load(["goals"]),
      call("goal_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam restated the aim." }, "c1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r), title: "Target restated", current_state: "Twelve by next year.", description: "Restated." })),
      answerFrom(() => "Added to your goal."),
      call("goal_create", { title: "Run a half marathon again", current_state: "Starting over.", description: "Sam is starting again." }, "c2"),
      answerFrom(() => "Saved in Goals."),
    ];
    await expect(executeTask(neverADuplicate, withScript("T-P17-10", script))).rejects.toThrow(/TASK_GRADER_FAILED|replacement_goal/);
  });
});
