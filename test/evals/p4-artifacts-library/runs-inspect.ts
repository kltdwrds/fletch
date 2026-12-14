// T-P4-13's scripted run, played by `p4InspectHarness`: an inspection with repair off, answered from what it found;
// then, asked to fix it, one with repair on and the revision it asks for.
import type { FakeStep } from "../../support/fake-model.ts";
import { answerFrom, call, load } from "./harness.ts";

export const inspectScript = (): FakeStep[] => [
  load(["artifacts"]),
  call("artifact_inspect", { slug: "click-counter", repair: false }, "i1"),
  answerFrom((r) => `It keeps its count on the server, not in the page. ${/^actions: .*$/m.exec(r)?.[0] ?? ""}\n${/^store tables: .*$/m.exec(r)?.[0] ?? ""}\nThe count is saved by increment and read by getcount. Do you want me to change anything?`),
  call("artifact_inspect", { slug: "click-counter", repair: true }, "i2"),
  call("artifact_revise", { slug: "click-counter", request: "it's broken, please fix it" }, "v1"),
  { text: "I've started fixing it; you'll get a card when the new version is ready." },
];
