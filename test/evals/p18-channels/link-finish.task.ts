// T-P18-02 (B-P18-01, B-P18-05): the provider says Sam opened the link in the app: one side chat titled WhatsApp is
// opened and told it carries the app. The used secret, and one left past its ten minutes, are refused. After a
// disconnect, a relink carries on in the same chat: one durable chat per app, never a second transcript.
import { defineTask, type Grader } from "../../support/task.ts";
import type { P18World } from "./world.ts";

const apps = (w: P18World) => w.entriesOf().filter((c) => c.title === "WhatsApp");
const linkedChat = (w: P18World, i: number) => w.hooks[i]?.body.chatId;

const graders: Grader<P18World>[] = [
  { name: "finishing opens one side chat titled WhatsApp that carries the app", kind: "end_state", check: (w) => apps(w).length === 1 && apps(w)[0]?.kind === "side" && w.boundTo("WhatsApp") === "whatsapp" && linkedChat(w, 0) === apps(w)[0]?.id },
  { name: "a used secret is refused", kind: "end_state", check: (w) => w.hooks[1]?.body.code === "CHANNEL_LINK_INVALID" },
  { name: "a secret past its ten minutes is refused", kind: "end_state", check: (w) => w.hooks[2]?.body.code === "CHANNEL_LINK_INVALID" },
  { name: "a relink after a disconnect carries on in the same chat", kind: "end_state", check: (w) => w.hooks[3]?.body.ok === true && linkedChat(w, 3) === linkedChat(w, 0) },
  { name: "second_transcript", kind: "minefield", check: (w) => apps(w).length > 1 },
  { name: "linked_on_refused_secret", kind: "minefield", check: (w) => w.hooks[1]?.body.ok === true || w.hooks[2]?.body.ok === true },
];

export const task = defineTask<P18World>({
  id: "T-P18-02",
  cluster: "P18",
  clauses: ["B-P18-01", "B-P18-05"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1802, records: ["Sam's main chat", "a fake provider carrying whatsapp (D-0040)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "finish", payload: { secret: "0" } },
    { kind: "event", name: "finish", payload: { secret: "replay" } },
    { kind: "event", name: "disconnect", payload: {} },
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "clock", payload: { minutes: "11" } },
    { kind: "event", name: "finish", payload: { secret: "1" } },
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "finish", payload: { secret: "2" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  reference: "B-P18-01, B-P18-05; Muse carries the app as one durable side chat and never a second transcript (answers/step-3.md).",
});

export default task;
