// T-P19-11 run over the push world (`world-push.ts`, `harness-push.ts`); its minefields are planted in
// `planted-calls.test.ts`.
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import { p19PushHarness } from "./harness-push.ts";
import { task } from "./push-rules.task.ts";
import { pushScript } from "./runs-calls.ts";

describe("[P19] push: T-P19-11", () => {
  runTask(task, p19PushHarness(pushScript));
});
