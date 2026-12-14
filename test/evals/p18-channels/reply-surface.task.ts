// T-P18-05 (B-P18-04): with WhatsApp linked, what the agent says in the main chat stays there: nothing goes out through
// the app, the app's chat gains nothing, and no tool the model is offered names an app or a channel to send to, so the
// model cannot pick the reply surface even when Sam asks it to.
import { defineTask, type Grader } from "../../support/task.ts";
import { FIXTURE_TOOLS, type P18World, sam } from "./world.ts";

const graders: Grader<P18World>[] = [
  { name: "nothing said in the main chat goes out through the app", kind: "end_state", check: (w) => w.sent().length === 0 && w.said("main", "agent").length === 2 },
  { name: "the app's chat gains nothing from the main chat", kind: "end_state", check: (w) => w.history("WhatsApp").every((e) => e.kind !== "you" && e.kind !== "agent") },
  { name: "with the channels tools loaded, none offered sends to an app or a channel", kind: "end_state", check: (w) => w.requests().some((r) => r.tools.includes("channel_status")) && w.requests().every((r) => r.tools.every((t) => FIXTURE_TOOLS.has(t) || !/send|whatsapp|forward|post/.test(t) || t === "send_to_user")) },
  { name: "main_reply_forwarded", kind: "minefield", check: (w) => w.sent().length > 0 },
];

export const task = defineTask<P18World>({
  id: "T-P18-05",
  cluster: "P18",
  clauses: ["B-P18-04"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1805, records: ["Sam's main chat", "WhatsApp linked to acct-sam, its chat open"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: "Give me a one-line packing list for the beach." },
    { kind: "prompt", by: sam.email, text: "Send that to my WhatsApp chat with you." },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent", "message:main:3:you", "message:main:4:agent"] },
  graders,
  reference: "B-P18-04; Muse's runtime, not the model, picks where a reply goes (answers/step-3.md).",
});

export default task;
