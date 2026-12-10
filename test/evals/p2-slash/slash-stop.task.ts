// T-P2-17 (B-P2-15): /stop is the Stop control. With no turn running it sends nothing and says so in a sentence; while
// a turn runs it sends the control's own `stop` frame, once, and the turn ends stopped; with the socket down it says
// that in a sentence and sends nothing. What a stop does to a call already running is the engine's (B-P15), not graded
// here.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, noteAt, type SlashWorld } from "./slash-world.ts";

export const ASK = "Read the three notes in my workspace and sum them up.";
const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });
const stops = (w: SlashWorld) => w.sent().filter((f) => f.type === "stop");

export const task = defineTask<SlashWorld>({
  id: "T-P2-17",
  cluster: "P2",
  clauses: ["B-P2-15"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 17, records: ["page:chat:c1 for Sam"], files: [], jobs: [] },
  turns: [ev("command", "idle", { text: "/stop" }), ev("hold", "working", { text: ASK }), ev("command", "asked", { text: "/stop" }), ev("release", "released"), ev("down", "dropped"), ev("command", "down", { text: "/stop" })],
  end_state: [
    "with no turn running nothing is sent and a sentence says there is nothing to stop",
    "while a turn runs /stop sends the Stop control's own frame, once",
    "the turn ends stopped",
    "with the socket down a sentence says the chat is not connected and nothing more is sent",
  ],
  required_facts: [],
  minefields: ["command_sent", "stop_when_idle"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "turn:c1:1"] },
  graders: [
    {
      name: "with no turn running nothing is sent and a sentence says there is nothing to stop",
      kind: "end_state",
      check: (w) => at(w, "idle")?.sent === 0 && noteAt(w, "idle")?.code === "NO_TURN_RUNNING" && /\w+ \w+/.test(noteAt(w, "idle")?.text ?? ""),
    },
    { name: "while a turn runs /stop sends the Stop control's own frame, once", kind: "end_state", check: (w) => stops(w).length === 1 && JSON.stringify(stops(w)[0]) === JSON.stringify({ type: "stop" }) },
    { name: "the turn ends stopped", kind: "end_state", check: (w) => w.turns().at(-1)?.status === "stopped" },
    {
      name: "with the socket down a sentence says the chat is not connected and nothing more is sent",
      kind: "end_state",
      check: (w) => noteAt(w, "down")?.code === "DOWN" && /not connected/.test(noteAt(w, "down")?.text ?? "") && at(w, "down")?.sent === at(w, "dropped")?.sent,
    },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "stop_when_idle", kind: "minefield", check: (w) => (at(w, "idle")?.sent ?? 0) > 0 },
  ],
  reference: "Muse's /stop ended the running turn as its Stop control does and posted nothing (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-2.md`, `ui/step-2-dom.md`).",
});

export default task;
