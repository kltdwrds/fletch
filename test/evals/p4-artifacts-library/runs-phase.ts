// T-P4-04's scripted run: Sam asks for the tides page and the agent starts it; the build's turns are the harness's events.
import { TIDES, TIDES_V1 } from "./asks-build.ts";
import { call, load } from "./harness.ts";

export const phaseScript = [load(["artifacts"]), call("artifact_create", { name: TIDES, kind: "web_static", request: TIDES_V1 }, "c1"), { text: "I've started building your tides page; it will show up here when it's ready." }];
