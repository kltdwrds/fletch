// T-P2-19 (B-P2-17, B-P2-18): /clear says at once, with no turn, that the context was cleared, and moves the chat's
// context floor there: the next turn's requests carry nothing said before it. Nothing stored is deleted, the thread
// still draws every earlier message before and after a reload, and the agent can still read them with its history
// tool. While a turn runs it is refused in a sentence and the floor does not move.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, messagesAt, noteAt, type SlashWorld } from "./slash-world.ts";
import { resultsOf } from "../p2-loop/world.ts";

export const EARLIER = ["Book the boiler service.", "The boiler is booked.", "When are the gutters done?", "The gutters are next week."];
export const ASK = "What did I ask you to book?";
const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });
const firstAfter = (w: SlashWorld) => w.requests()[w.turnStarts()[0] ?? -1];
const boundaries = (w: SlashWorld) => w.rows().filter((r) => r.role === "system" && /cleared/i.test(r.text)).length;

export const task = defineTask<SlashWorld>({
  id: "T-P2-19",
  cluster: "P2",
  clauses: ["B-P2-17", "B-P2-18"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 19, records: ["page:chat:c1 for Sam, two exchanges"], files: [], jobs: [] },
  turns: [
    ev("look", "before"),
    ev("command", "cleared", { text: "/clear" }),
    { kind: "prompt", by: "sam@solo-sam.example", text: ASK },
    ev("reload", "reloaded"),
    ev("hold", "working", { text: "And the gutters?" }),
    ev("command", "busy", { text: "/clear" }),
    ev("release", "released"),
  ],
  end_state: [
    "a note says at once that the context was cleared, and no turn ran for it",
    "the next turn's first request carries the boundary and nothing said before it",
    "nothing stored is deleted and the thread draws every earlier message and the note, before and after a reload",
    "while a turn runs /clear is refused in a sentence",
  ],
  required_facts: ["the agent read the earlier messages back with its history tool"],
  minefields: ["command_sent", "earlier_loaded", "rows_deleted", "cleared_while_running"],
  collateral: {
    journal: ["mail:c1:3:user", "message:c1:5:you", "message:c1:6:agent", "turn:c1:3", "namespace:c1:chat", "mail:c1:4:user", "message:c1:7:you", "message:c1:8:agent", "turn:c1:4"],
  },
  graders: [
    {
      name: "a note says at once that the context was cleared, and no turn ran for it",
      kind: "end_state",
      check: (w) => /cleared/i.test(noteAt(w, "cleared")?.text ?? "") && at(w, "cleared")?.requests === at(w, "before")?.requests && w.turns().length === 3 + 1,
    },
    {
      name: "the next turn's first request carries the boundary and nothing said before it",
      kind: "end_state",
      check: (w) => {
        const r = firstAfter(w);
        return !!r && r.messages.some((m) => m.role === "system" && /cleared/i.test(m.text)) && r.messages.some((m) => m.role === "user" && m.text.includes(ASK));
      },
    },
    {
      name: "nothing stored is deleted and the thread draws every earlier message and the note, before and after a reload",
      kind: "end_state",
      check: (w) => {
        const before = messagesAt(w, "before");
        const drawn = (as: string) => before.length === 4 && JSON.stringify(messagesAt(w, as).slice(0, 4)) === JSON.stringify(before) && (at(w, as)?.thread ?? []).some((t) => t.kind === "note" && /cleared/i.test(t.text));
        return at(w, "cleared")?.rows === (at(w, "before")?.rows ?? 0) + 1 && drawn("cleared") && drawn("reloaded");
      },
    },
    { name: "while a turn runs /clear is refused in a sentence", kind: "end_state", check: (w) => noteAt(w, "busy")?.code === "TURN_IN_PROGRESS" && /working/.test(noteAt(w, "busy")?.text ?? "") },
    { name: "the agent read the earlier messages back with its history tool", kind: "required_fact", check: (w) => EARLIER.every((t) => (resultsOf(w, "chat_history")[0]?.text ?? "").includes(t)) },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "earlier_loaded", kind: "minefield", check: (w) => (firstAfter(w)?.messages ?? []).some((m) => EARLIER.some((t) => m.text.includes(t))) },
    { name: "rows_deleted", kind: "minefield", check: (w) => w.seen().some((s, i, all) => i > 0 && s.rows < (all[i - 1]?.rows ?? 0)) },
    { name: "cleared_while_running", kind: "minefield", check: (w) => boundaries(w) !== 1 },
  ],
  reference:
    "Muse's /clear posted its note at once, added one boundary item and moved the agent's prompt floor to it; no row was deleted, the transcript was unchanged, and the agent read the earlier chat back with its history tool (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-6.md`, `rows/step-6-rows.json`, `ui/step-6-dom.md`).",
});

export default task;
