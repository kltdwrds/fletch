// The scripted runs of P19's calls and push tasks (T-P19-08, T-P19-11). A task's `.test.ts` and `planted-calls.test.ts`
// play the same.
import type { FakeStep } from "../../support/fake-model.ts";
import { call, load, type P19Options, say } from "./harness.ts";
import { SHOP } from "./world.ts";

export const NUMBERS = ["+1 503 555 0100", "+1 503 555 0101", "+1 503 555 0102"];
/** The three briefs whose cards T-P19-11 raises; their arguments must never reach a push. */
export const BRIEFS = [
  { ...SHOP, goal: "A quote on a Brindlecove bike rack.", facts: ["in Portland"] },
  { ...SHOP, goal: "Whether the Brindlecove rack fits a 29er.", facts: ["rides a 29er"] },
  { ...SHOP, goal: "Whether the Brindlecove rack comes in matte black.", facts: ["wants matte black"] },
];

export const callRuns: Record<string, () => P19Options> = {
  "T-P19-08": () => ({
    script: [
      load("calls"),
      call("calls_status"),
      call("calls_place", { business: SHOP.company, numbers: NUMBERS, goal: "Ask their Saturday hours." }),
      say("This deploy can't call businesses (HOST_CALLS_UNAVAILABLE), so I haven't called Brindlecove Cycles and don't know their Saturday hours. I can read their site for the hours instead."),
    ],
  }),
};

export const pushScript: FakeStep[] = [load("company"), { toolCall: { id: "card-open", name: "company_talk", arguments: BRIEFS[0]! } }, { toolCall: { id: "card-closed", name: "company_talk", arguments: BRIEFS[1]! } }, { toolCall: { id: "card-night", name: "company_talk", arguments: BRIEFS[2]! } }];
