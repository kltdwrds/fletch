// T-P19-05 run over the P19 world (`world.ts`) with its scripted model (`runs.ts`); its minefields are planted in
// `planted.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { task } from "./end-cancels-no-order.task.ts";
import { p19Harness } from "./harness.ts";
import { runs } from "./runs.ts";

describe("[P19] company conversations: T-P19-05", () => {
  runTask(task, p19Harness(runs["T-P19-05"]!()));
});
