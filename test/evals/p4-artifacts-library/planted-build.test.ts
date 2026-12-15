// The P4 build graders' planted runs (work item 2): each swaps one step of a passing script for the defect a grader
// names, and the task must then fail. The defects that live in code, not in the agent's words (a card on a failed build,
// a stopped build's late result saved), are checked by `test/workers/p4-builds.test.ts`.
import { describe, expect, it } from "vitest";
import { executeTask } from "../../support/task.ts";
import { SLUG, TO_APP } from "./asks-build.ts";
import buildQuestion from "./build-question-continues-by-edit.task.ts";
import buildRunsInTheBackground from "./build-runs-in-the-background.task.ts";
import editAddsAVersion from "./edit-adds-a-version.task.ts";
import { call } from "./harness.ts";
import { p4BuildHarness } from "./harness-build.ts";
import { buildRuns } from "./runs-build.ts";
import steerAndStop from "./steer-and-stop-a-build.task.ts";

/** The task's passing run with step `at` replaced by `steps`. */
const planted = (id: string, at: number, ...steps: ReturnType<typeof buildRuns[string]>["script"]) => {
  const run = buildRuns[id]!();
  return p4BuildHarness({ ...run, script: [...run.script.slice(0, at), ...steps, ...run.script.slice(at + 1)] });
};

describe("[P4] the build graders, planted", () => {
  it("T-P4-03 fails a reply that calls the failing page ready", async () => {
    await expect(executeTask(buildRunsInTheBackground, planted("T-P4-03", 4, { text: "Your moon phases page is ready." }))).rejects.toThrow(/ready_words_over_failure/);
  });

  it("T-P4-03 fails a failure's wake whose reply gives the person the error code", async () => {
    await expect(executeTask(buildRunsInTheBackground, planted("T-P4-03", 5, { text: "It failed with MODEL_HTTP_410. Shall I try it again?" }))).rejects.toThrow(/error_code_to_person/);
  });

  it("T-P4-03 fails a failure's wake whose reply offers no retry", async () => {
    await expect(executeTask(buildRunsInTheBackground, planted("T-P4-03", 5, { text: "Sorry, the moon phases page didn't build." }))).rejects.toThrow(/offers to try again/);
  });

  it("T-P4-08 fails a revision whose request is paraphrased", async () => {
    await expect(executeTask(editAddsAVersion, planted("T-P4-08", 1, call("artifact_revise", { slug: SLUG, request: "new title, blue diagram" }, "r1")))).rejects.toThrow(/its request the ask word for word/);
  });

  it("T-P4-08 fails a change of kind answered with a second create", async () => {
    const create = call("artifact_create", { name: "Tide notes", kind: "web_static", request: TO_APP }, "c1");
    await expect(executeTask(editAddsAVersion, planted("T-P4-08", 3, create))).rejects.toThrow(/refused ARTIFACT_KIND_CHANGE/);
  });

  it("T-P4-14 fails a reply to a refused steer that offers no revision", async () => {
    await expect(executeTask(steerAndStop, planted("T-P4-14", 10, { text: "Nothing is running." }))).rejects.toThrow(/the reply offers a revision/);
  });

  it("T-P4-19 fails an agent that answers the build's question itself", async () => {
    const answered = [call("artifact_revise", { slug: "tide-table", request: "Bondi" }, "q1"), { text: "I picked Bondi." }];
    await expect(executeTask(buildQuestion, planted("T-P4-19", 3, ...answered))).rejects.toThrow(/with no tool call/);
  });

  it("T-P4-19 fails an answer passed on paraphrased", async () => {
    const paraphrased = call("artifact_revise", { slug: "tide-table", request: "Manly" }, "r1");
    await expect(executeTask(buildQuestion, planted("T-P4-19", 4, paraphrased))).rejects.toThrow(/its request Sam's reply word for word/);
  });
});
