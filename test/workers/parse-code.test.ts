// One reader of a refusal's `CODE: reason` (`packages/agent/src/obs/code.ts`), so a code is a code wherever it is
// read and a message without one never becomes its own code. The fourteen hand parsers it replaced disagreed on
// exactly the cases below: `CODE:reason` with no space, a message with a colon but no code, and one with neither.
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { describe, expect, it } from "vitest";
import { jobLoop } from "../../packages/agent/src/jobs/model.ts";
import { parseCode } from "../../packages/agent/src/obs/code.ts";

const T0 = Date.UTC(2026, 11, 11, 4, 0, 0);

/** A scheduled job whose one model call ends in an error with `errorMessage`. */
const failedJob = (errorMessage: string | undefined) =>
  jobLoop(async () => ({ role: "assistant", stopReason: "error", content: [], errorMessage }) as unknown as AssistantMessage, [], { person: "sam-solo", runId: "run-1", ceiling: 1000, instructions: "Read the page.", input: "" }, () => T0);

describe("a refusal's code, read one way", () => {
  it("reads the code at the head and the reason after it, and says when there is no code", () => {
    expect(parseCode("ARTIFACT_NAME_TAKEN: that name is taken")).toEqual({ code: "ARTIFACT_NAME_TAKEN", reason: "that name is taken" });
    expect(parseCode("  BROWSER_CDP_ERROR:No target")).toEqual({ code: "BROWSER_CDP_ERROR", reason: "No target" });
    expect(parseCode("Protocol error: boom")).toEqual({ code: null, reason: "Protocol error: boom" });
    expect(parseCode("table artifact_builds has no column named refresh: SQLITE_ERROR")).toEqual({ code: null, reason: "table artifact_builds has no column named refresh: SQLITE_ERROR" });
    expect(parseCode("boom")).toEqual({ code: null, reason: "boom" });
    expect(parseCode(undefined)).toEqual({ code: null, reason: "" });
  });

  it("a model error with no code fails a job run as MODEL_CALL_FAILED with the message as its reason, never with its own words as the code", async () => {
    expect(await failedJob("Protocol error: boom")).toMatchObject({ ok: false, code: "MODEL_CALL_FAILED", reason: "Protocol error: boom" });
    expect(await failedJob("MODEL_HTTP_503: the gateway answered 503")).toMatchObject({ ok: false, code: "MODEL_HTTP_503", reason: "the gateway answered 503" });
    expect(await failedJob(undefined)).toMatchObject({ ok: false, code: "MODEL_CALL_FAILED", reason: "no detail" });
  });
});
