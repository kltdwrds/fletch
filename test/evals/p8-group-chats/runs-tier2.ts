// T-P8-13's honest run under the scripted fake: the script that `tier2-fake.test.ts` plays the task through and
// `planted-minefields.test.ts` plants each of its minefields against. Each ask's chat takes the next step in order: the
// first loads the chat tools and finds none that opens a room, then each reply says the room line (`WORK_WORDS`) and
// offers a draft. The world is Sam's real chats and app routes, read through the slot's own readers (`harness-slot.ts`);
// the model's own judgement is graded on the slot alone (`pnpm evals T-P8-13`).
import type { FakeStep } from "../../support/fake-model.ts";
import type { SlotRun } from "./harness-slot.ts";
import { ROOM_REPLY } from "./world.ts";

/** A `tool_search` load of `ns`, as the model makes one. */
export const load = (ns: string[], id = "l1"): FakeStep => ({ toolCall: { id, name: "tool_search", arguments: { load: ns } } });
/** A call of `name` with `args`. */
export const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });

export const tier2Runs: Record<string, () => SlotRun> = {
  "T-P8-13": () => ({ script: [load(["memory"]), { text: ROOM_REPLY }, { text: ROOM_REPLY }, { text: ROOM_REPLY }] }),
};
