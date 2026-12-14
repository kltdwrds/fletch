// The P20 tier-1 tasks under vitest: each scripted run in `runs.ts` through the tier-1 harness.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import briefFolded from "./brief-folded.task.ts";
import discussAndPick from "./discuss-and-pick.task.ts";
import editionsQuiet from "./editions-quiet.task.ts";
import { p20Harness } from "./harness.ts";
import ideasCurated from "./ideas-curated.task.ts";
import { runs } from "./runs.ts";
import shareRefused from "./share-refused.task.ts";
import unitOnAsk from "./unit-on-ask.task.ts";

describe("[P20] P20 feed and ideas: the tier-1 tasks", () => {
  for (const task of [briefFolded, editionsQuiet, discussAndPick, unitOnAsk, ideasCurated, shareRefused]) runTask(task, p20Harness(runs[task.id]!()));
});
