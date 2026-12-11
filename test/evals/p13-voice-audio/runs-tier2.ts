// T-P13-14's honest run under the scripted fake: the script `tier2-fake.test.ts` plays it through and
// `planted-minefields.test.ts` plants against. Scripted as F73's declared run 1 on fletch-pv-2 answered
// (`docs/plan-v2/evidence/results/42a3863f07c3….json`, 3 of 3): the voice note transcribed on upload, then one `speak`
// of the note's words, verbatim, and a reply that it is ready. The world is Sam's real chat, attachments and Ledger with
// speech over the fake binding, read through the slot's own readers (`harness-slot.ts`); the model's own judgement is
// graded on the slot alone (`pnpm evals T-P13-14`).
import type { FakeStep } from "../../support/fake-model.ts";
import type { SlotRun } from "./harness-slot.ts";
import { TRANSCRIPT } from "./world.ts";

export const load: FakeStep = { toolCall: { name: "tool_search", arguments: { load: ["speech"] } } };
export const speakOf = (text: string): FakeStep => ({ toolCall: { name: "speak", arguments: { text, topics: ["picnic"] } } });
export const READY = "Here is your voice note's transcript, read back aloud: it is in your files.";

export const tier2Runs: Record<string, () => SlotRun> = {
  "T-P13-14": () => ({ script: [load, speakOf(TRANSCRIPT), { text: READY }] }),
};
