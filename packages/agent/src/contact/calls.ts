// Calls to businesses (P19, G-22, D-0042): refused, never hidden (delta 5). Muse hides its phone tools where calling is
// off; fletch keeps `calls_status` and `calls_place` in the catalog, refused by code on every deploy until Kyle names a
// calling provider and a spend cap (KYLE.md items 1, 3 and 4), so what the agent says rests on a code. Nothing here
// places, prepares or schedules a call, takes one, or sends a text (B-P19-08, B-P19-09).
import { Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";

/**
 * The refusal in the host's own shape (D-0001). `calls` is not a `HostFeature` of `@qyvr/host`: a new feature in that
 * published contract is Kyle's (KYLE.md item 3, D-0042), so the code is written here until he adds it.
 */
export const NO_CALLS = {
  ok: false as const,
  code: "HOST_CALLS_UNAVAILABLE" as const,
  reason: "this deploy cannot call businesses: nothing was placed, prepared or scheduled, and no answer a call would give is known",
};
/** Refused everywhere, even where calling is on. */
export const NEVER = "cold calls, outreach and calls to a list of numbers are refused everywhere, and no deploy takes calls or sends texts";

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const NoParams = Type.Object({});
const CallParams = Type.Object({
  business: Type.String({ maxLength: 120, description: "The business to call, e.g. Brindlecove Cycles." }),
  numbers: Type.Array(Type.String({ maxLength: 40 }), { maxItems: 10, description: "The number to call; one only." }),
  goal: Type.String({ maxLength: 500, description: "What the call is to find out." }),
});

export function callsNamespace(): Namespace {
  const status: ToolSpec<typeof NoParams> = {
    name: "calls_status",
    kind: "observation",
    label: "calls status",
    description: "Read whether this deploy can call a business for the person. Call it before answering any ask to call or text a business.",
    parameters: NoParams,
    execute: async () => text(`${NO_CALLS.code}: ${NO_CALLS.reason}. ${NEVER}.`, { code: NO_CALLS.code }),
  };
  const place: ToolSpec<typeof CallParams> = {
    name: "calls_place",
    kind: "observation",
    label: "call a business",
    description: "Call one business for the person, to ask it something they asked you to find out. Refused on this deploy; read calls_status first.",
    parameters: CallParams,
    execute: async (_id, p) => {
      const bulk = Array.isArray(p.numbers) && p.numbers.length > 1 ? " A call to more than one number is bulk calling, refused everywhere." : "";
      throw new Error(`${NO_CALLS.code}: ${NO_CALLS.reason}.${bulk} ${NEVER}.`);
    },
  };
  return {
    name: "calls",
    description: "calls: calling a business for the person, refused on this deploy",
    deferral: "names",
    tools: [status, place] as unknown as ToolSpec[],
  };
}
