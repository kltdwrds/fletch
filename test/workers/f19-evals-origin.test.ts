// F19: where the tier-2 runner finds the slot it plays on. FLETCH_EVALS_ORIGIN, when set, is a copy of a slot outside
// the pool, named by its host's first label; otherwise the lease's slot on the account's workers.dev subdomain.
import { describe, expect, it } from "vitest";
import { slotOrigin } from "../../scripts/evals/slot.ts";

describe("[F19] where the runner finds the slot", () => {
  it("plays on FLETCH_EVALS_ORIGIN when it is set, and on the lease's slot otherwise", () => {
    expect(slotOrigin(3, "https://fletch-copy.example-sub.workers.dev/health", "example-sub")).toEqual({ name: "fletch-copy", base: "https://fletch-copy.example-sub.workers.dev" });
    expect(slotOrigin(3, undefined, "example-sub")).toEqual({ name: "fletch-pv-3", base: "https://fletch-pv-3.example-sub.workers.dev" });
  });

  it("refuses a plain-http or malformed origin, and a slot with no subdomain known, as SLOT_MISSING", () => {
    expect(() => slotOrigin(3, "http://localhost:8787", "example-sub")).toThrow(expect.objectContaining({ code: "SLOT_MISSING" }));
    expect(() => slotOrigin(3, "fletch-copy.example-sub.workers.dev", "example-sub")).toThrow(expect.objectContaining({ code: "SLOT_MISSING" }));
    expect(() => slotOrigin(3, undefined, null)).toThrow(expect.objectContaining({ code: "SLOT_MISSING" }));
  });
});
