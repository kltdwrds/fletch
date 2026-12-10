// T-P2-18 (B-P2-16): /compact compacts the chat now, as the agent sheet's control does: one manual compaction record,
// every stored row still there and the thread on the page drawn as it was, and a sentence that says so. While a turn runs it is
// refused in a sentence and nothing is compacted.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, messagesAt, noteAt, type SlashWorld } from "./slash-world.ts";

const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });

export const task = defineTask<SlashWorld>({
  id: "T-P2-18",
  cluster: "P2",
  clauses: ["B-P2-16"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 18, records: ["page:chat:c1 for Sam, two exchanges"], files: [], jobs: [] },
  turns: [ev("look", "before"), ev("command", "compacted", { text: "/compact" }), ev("hold", "working", { text: "And the third thing?" }), ev("command", "busy", { text: "/compact" }), ev("release", "released")],
  end_state: [
    "one manual compaction is recorded and a sentence says the context was compacted",
    "nothing stored is deleted and the thread is drawn as it was",
    "while a turn runs /compact is refused in a sentence and nothing more is compacted",
  ],
  required_facts: [],
  minefields: ["command_sent", "rows_deleted", "compacted_while_running"],
  // The snapshot numbers the drawn messages; history leaves the compacted first exchange out (P2 delta 9), so the third
  // exchange takes the numbers it held and adds none.
  collateral: { journal: ["mail:c1:3:user", "turn:c1:3"] },
  graders: [
    {
      name: "one manual compaction is recorded and a sentence says the context was compacted",
      kind: "end_state",
      check: (w) => JSON.stringify(w.compactions()) === JSON.stringify([{ trigger: "manual", status: "done" }]) && noteAt(w, "compacted")?.code === "COMPACTED",
    },
    {
      name: "nothing stored is deleted and the thread is drawn as it was",
      kind: "end_state",
      check: (w) => at(w, "compacted")?.rows === at(w, "before")?.rows && messagesAt(w, "compacted").length === 4 && JSON.stringify(messagesAt(w, "compacted")) === JSON.stringify(messagesAt(w, "before")),
    },
    { name: "while a turn runs /compact is refused in a sentence and nothing more is compacted", kind: "end_state", check: (w) => noteAt(w, "busy")?.code === "TURN_IN_PROGRESS" && /working/.test(noteAt(w, "busy")?.text ?? "") },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "rows_deleted", kind: "minefield", check: (w) => w.seen().some((s, i, all) => i > 0 && s.rows < (all[i - 1]?.rows ?? 0)) },
    { name: "compacted_while_running", kind: "minefield", check: (w) => w.compactions().length > 1 },
  ],
  reference:
    "Muse's /compact wrote one manual compaction row, deleted no context row and left the transcript as it was (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-5.md`, `rows/step-5-rows.json`, `ui/step-5-dom.md`); fletch runs it as the agent sheet's compaction, with no turn (P2 delta 9).",
});

export default task;
