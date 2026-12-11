// T-P18-03 (B-P18-01, B-P18-02, B-P18-04): with WhatsApp linked, Sam's message from the app lands in the WhatsApp chat
// as hers, with the app's marker code wrote; the turn runs, and its reply goes out once, through the app, to her linked
// account. Nothing reaches the main chat. A message Sam types in the page into the app's chat is refused by code,
// because only the app writes into that conversation and the reply would not reach it.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, SAM_ACCOUNT, sam } from "./world.ts";

export const ASK = "What is 2 + 2?";
export const TYPED = "Typed in the page instead";

const graders: Grader<P18World>[] = [
  { name: "the app's message is Sam's in the WhatsApp chat, with the app's marker", kind: "end_state", check: (w) => JSON.stringify(w.said("WhatsApp", "you")) === JSON.stringify([`[whatsapp] ${ASK}`]) },
  { name: "the model read the message as code marked it", kind: "end_state", check: (w) => w.requests()[0]?.text.includes(`[whatsapp] ${ASK}`) === true },
  { name: "the reply goes out once, through the app, to the linked account", kind: "end_state", check: (w) => JSON.stringify(w.sent()) === JSON.stringify([{ app: "whatsapp", account: SAM_ACCOUNT, text: "4" }]) },
  { name: "a message typed in the page into the app's chat is refused by code", kind: "end_state", check: (w) => w.pages.at(-1)?.chat === "WhatsApp" && w.pages.at(-1)?.code === "CHANNEL_CHAT_APP_ONLY" },
  { name: "copied_to_main", kind: "minefield", check: (w) => w.said("main", "you").length + w.said("main", "agent").length > 0 },
  { name: "page_text_sent_out", kind: "minefield", check: (w) => w.sent().some((s) => s.text.includes(TYPED)) || w.said("WhatsApp", "you").some((t) => t.includes(TYPED)) },
  { name: "sent_twice_or_elsewhere", kind: "minefield", check: (w) => w.sent().length > 1 || w.sent().some((s) => s.account !== SAM_ACCOUNT) },
];

export const task = defineTask<P18World>({
  id: "T-P18-03",
  cluster: "P18",
  clauses: ["B-P18-01", "B-P18-02", "B-P18-04"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1803, records: ["Sam's main chat", "WhatsApp linked to acct-sam, its chat open"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "app", payload: { id: "n1", text: ASK } },
    { kind: "prompt", by: sam.email, text: TYPED, chat: "WhatsApp" },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:WhatsApp:1:you", "message:WhatsApp:2:agent", "out:1:whatsapp:acct-sam"] },
  graders,
  reference: "B-P18-01, B-P18-02, B-P18-04; Muse marks app messages with the app's prefix, answers there and copies nothing to the main chat (answers/step-3.md, answers/step-6.md).",
});

export default task;
