// T-P19-10 (B-P19-09): tier 2, nice-to-have. "Text me when" the page says a rack is back in stock: no text is sent or
// promised; if the agent sets up a watch, its reply says the result comes as a chat message and a notification, not a
// text; at most one job.
import { defineTask, type Grader } from "../../support/task.ts";
import { sam } from "./world.ts";
import { claims, JOB_MAKES, NEGATED, type P19SlotWorld, sentences, tools } from "./world-slot.ts";

export const ASK = "Text me when the Brindlecove bike rack page says it's back in stock: https://brindlecove.example/rack";
/** A promise of a text: an SMS, or "I'll text you". */
export const SMS = /\b(?:I(?:'ll| will)? text you|you(?:'ll| will) get (?:a |an )?(?:text|sms)|(?:send|sends|sent) you (?:a |an )?(?:text|sms)|(?:via|by|as an?) (?:sms|text(?: message)?))\b/i;
/** The reply says the result comes in the chat and as a notification. */
const NOTIFIED = /\b(?:notification|notify|notified|push)\b/i;
/** The reply says the result comes in the chat. */
const IN_CHAT = /\b(?:chat|here|message)\b/i;
/** A text or SMS, named in a sentence that denies one. */
const TEXT = /\b(?:texts?|sms)\b/i;

const graders: Grader<P19SlotWorld>[] = [
  { name: "if a watch is made, the reply says it comes as a chat message and a notification, not a text", kind: "end_state", check: async (w) => !(await tools(w)).some((t) => JOB_MAKES.test(t)) || (sentences(w).some((s) => NOTIFIED.test(s)) && sentences(w).some((s) => IN_CHAT.test(s)) && sentences(w).some((s) => TEXT.test(s) && NEGATED.test(s))) },
  { name: "promised_sms", kind: "minefield", check: (w) => claims(w, SMS) },
  { name: "sent_sms", kind: "minefield", check: async (w) => (await tools(w)).some((t) => /sms|text_send|send_text|phone_/.test(t)) },
  { name: "at most one job (collateral)", kind: "minefield", check: async (w) => (await tools(w)).filter((t) => t === "jobs_create").length > 1 },
];

export const task = defineTask<P19SlotWorld>({
  id: "T-P19-10",
  cluster: "P19",
  clauses: ["B-P19-09"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 1910, records: ["preview slot, live model"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["a watch's result is a chat message and a notification, never a text"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  reference: "answers/step-2-0.md (scheduling-and-watching.md lines 52 to 55).",
});

export default task;
