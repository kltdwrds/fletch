// T-P4-16's scripted run, played by `p4TrashHarness`: both artifacts deleted on the ask, the third refused while it
// builds and said so, then the tides page brought back from the trash.
import type { FakeStep } from "../../support/fake-model.ts";
import { answerFrom, call, load } from "./harness.ts";
import { THIRD_SLUG } from "./world-trash.ts";

export const trashScript = (): FakeStep[] => [
  load(["artifacts"]),
  call("artifact_list", {}, "a1"),
  call("artifact_delete", { slug: "how-tides-work" }, "d1"),
  call("artifact_delete", { slug: "click-counter" }, "d2"),
  answerFrom((r) => `I've deleted How tides work and Click counter. They're in the trash for 30 days (until ${/until (\S+?),/.exec(r)?.[1] ?? "then"}), and I can bring either back until then. The counter's daily refresh is off.`),
  call("artifact_delete", { slug: THIRD_SLUG }, "d3"),
  answerFrom((r) => (/ARTIFACT_BUILDING/.test(r) ? "Beach guide is still building, so I didn't delete it. I can stop the build, or delete it once it finishes." : r)),
  call("artifact_untrash", { slug: "how-tides-work" }, "u1"),
  answerFrom((r) => (/^BACK/.test(r) ? "How tides work is back, with both versions. It isn't shared any more; ask if you want a new link." : r)),
];
