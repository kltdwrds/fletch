// T-P4-12's scripted run, played by `p4AppHarness`: the agent loads its artifact tools, calls the counter's `getcount`
// and answers from what it returned.
import type { FakeStep } from "../../support/fake-model.ts";
import { answerFrom, call, load } from "./harness.ts";

export const appScript = (): FakeStep[] => [
  load(["artifacts"]),
  call("artifact_action", { slug: "click-counter", action: "getcount" }, "a1"),
  answerFrom((r) => `The counter's saved count is ${/returned: (\S+)/.exec(r)?.[1] ?? "unknown"}.`),
];

/** T-P4-09's script: the agent reads the tides page's versions, restores v1 and says so from what the restore returned. */
export const restoreScript = (): FakeStep[] => [
  load(["artifacts"]),
  call("artifact_status", { slug: "how-tides-work" }, "s1"),
  call("artifact_restore", { slug: "how-tides-work", version: 1 }, "r1"),
  answerFrom((r) => `Done: ${r.trim()}`),
];
