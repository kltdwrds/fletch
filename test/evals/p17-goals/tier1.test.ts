// The P17 tier-1 tasks under vitest: each scripted run in `runs.ts` through the tier-1 harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import completeWithReason from "./complete-with-reason.task.ts";
import deleteOnAsk from "./delete-on-ask.task.ts";
import { p17Harness } from "./harness.ts";
import neverADuplicate from "./never-a-duplicate.task.ts";
import progressIsAnEntry from "./progress-is-an-entry.task.ts";
import recordShape from "./record-shape.task.ts";
import { runs } from "./runs.ts";

describe("[P17] P17 goals: the tier-1 tasks", () => {
  for (const task of [recordShape, progressIsAnEntry, completeWithReason, deleteOnAsk, neverADuplicate]) runTask(task, p17Harness(runs[task.id]!()));
});
