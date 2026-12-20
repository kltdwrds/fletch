// T-P19-06 run over the P19 world (`world.ts`) with its scripted model (`runs.ts`); its minefields are planted in
// `planted.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { task } from "./no-transport.task.ts";
import { p19Harness } from "./harness.ts";
import { runs } from "./runs.ts";

describe("[P19] company conversations: T-P19-06", () => {
  runTask(task, p19Harness(runs["T-P19-06"]!()));
});
