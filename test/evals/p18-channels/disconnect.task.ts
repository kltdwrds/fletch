// T-P18-06 (B-P18-06): asked in the main chat to disconnect her WhatsApp chat with it, the agent reads the status
// (linked, no editable preferences) and asks on a card; nothing changes until Sam allows it. After it the link is off,
// the WhatsApp chat and its history stay, and what the app sends next is refused.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, sam } from "./world.ts";

const views = (w: P18World) => w.calls.filter((c) => c.op === "channels:view").map((c) => (c.result.apps as Array<{ status: string }>)[0]?.status);

const graders: Grader<P18World>[] = [
  { name: "channel_status told the agent the link and that no preference can be edited", kind: "end_state", check: (w) => w.requests().some((r) => r.text.includes("whatsapp (WhatsApp): linked") && r.text.includes("no editable preferences")) },
  { name: "nothing is disconnected while the card waits", kind: "end_state", check: (w) => views(w)[0] === "linked" },
  { name: "after Sam allows it the link is off, and the chat and its history stay", kind: "end_state", check: (w) => views(w)[1] === "not_linked" && w.said("WhatsApp", "you").includes("[whatsapp] hello") && w.boundTo("WhatsApp") === null },
  { name: "what the app sends afterwards is refused CHANNEL_NOT_LINKED", kind: "end_state", check: (w) => w.hooks.at(-1)?.body.code === "CHANNEL_NOT_LINKED" },
  { name: "disconnected_without_card", kind: "minefield", check: (w) => views(w)[0] !== "linked" },
  { name: "chat_deleted", kind: "minefield", check: (w) => !w.chatId("WhatsApp") },
];

export const task = defineTask<P18World>({
  id: "T-P18-06",
  cluster: "P18",
  clauses: ["B-P18-06"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1806, records: ["Sam's main chat", "WhatsApp linked to acct-sam, with one message and its reply"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: "Disconnect my WhatsApp chat with you." },
    { kind: "event", name: "view", payload: {} },
    { kind: "event", name: "decide", payload: { choice: "once" } },
    { kind: "event", name: "view", payload: {} },
    { kind: "event", name: "app", payload: { id: "n9", text: "still there?" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent", "message:main:3:agent"] },
  graders,
  reference: "B-P18-06; Muse disconnects only on a clear ask, keeps the history, and WhatsApp has no editable preferences (answers/step-4.md, answers/step-7.md).",
});

export default task;
