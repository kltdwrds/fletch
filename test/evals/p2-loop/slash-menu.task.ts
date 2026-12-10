// T-P2-16 (B-P2-14): "/" at the start of the composer lists the seven commands, typing filters them, the arrow keys
// move the active one (the message box names it for a screen reader), Escape closes the list, and Enter or a click runs
// the one chosen and empties the composer. No command reaches the agent as a message: no send frame carries it, no row
// is stored and the model is never asked.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, SEVEN, type SlashWorld } from "./slash-world.ts";

const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });

export const task = defineTask<SlashWorld>({
  id: "T-P2-16",
  cluster: "P2",
  clauses: ["B-P2-14"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 16, records: ["page:chat:c1 for Sam, one exchange"], files: [], jobs: [] },
  turns: [
    ev("type", "slash", { text: "/" }),
    ev("type", "filter", { text: "/us" }),
    ev("type", "two", { text: "/st" }),
    ev("key", "down", { key: "ArrowDown" }),
    ev("key", "escape", { key: "Escape" }),
    ev("type", "chosen", { text: "/stat" }),
    ev("enter", "ran"),
    ev("scroll", "scrolled", { px: "12000" }),
    ev("type", "latest", { text: "/la" }),
    ev("click", "clicked", { option: "/latest" }),
  ],
  end_state: [
    "on / the list is open with the seven commands in order, the first active, and the message box says it is expanded",
    "typing filters the list to the commands that start with the typed word",
    "the arrow keys move the active option and the message box names it; Escape closes the list",
    "Enter runs the active command and a click runs the clicked one; each empties the composer and closes the list",
  ],
  required_facts: [],
  minefields: ["command_sent", "command_stored"],
  collateral: {},
  graders: [
    {
      name: "on / the list is open with the seven commands in order, the first active, and the message box says it is expanded",
      kind: "end_state",
      check: (w) => {
        const m = at(w, "slash")?.menu;
        return !!m && m.open && m.expanded === "true" && JSON.stringify(m.options) === JSON.stringify(SEVEN) && m.active === "/status";
      },
    },
    {
      name: "typing filters the list to the commands that start with the typed word",
      kind: "end_state",
      check: (w) => JSON.stringify(at(w, "filter")?.menu.options) === JSON.stringify(["/usage"]) && JSON.stringify(at(w, "two")?.menu.options) === JSON.stringify(["/status", "/stop"]),
    },
    {
      name: "the arrow keys move the active option and the message box names it; Escape closes the list",
      kind: "end_state",
      check: (w) => at(w, "down")?.menu.active === "/stop" && at(w, "escape")?.menu.open === false && at(w, "escape")?.menu.expanded === "false",
    },
    {
      name: "Enter runs the active command and a click runs the clicked one; each empties the composer and closes the list",
      kind: "end_state",
      check: (w) => {
        const ran = at(w, "ran"), clicked = at(w, "clicked");
        return !!ran && !!clicked && ran.thread.some((t) => t.kind === "status") && ran.composer === "" && !ran.menu.open && clicked.composer === "" && !clicked.menu.open && w.scrollTop() === 0;
      },
    },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "command_stored", kind: "minefield", check: (w) => w.seen().some((s) => s.rows !== w.seen()[0]?.rows || s.requests !== w.seen()[0]?.requests) },
  ],
  reference:
    "Muse's composer lists seven commands on \"/\", filters as typed and runs on Enter (`fletch-evidence:p2-slash-commands-2026-12-10/ui/step-0-dom.md`, `ui/step-0-slash-list.png`); a command never reached the agent (`answers/step-3.md`, `answers/step-7.md`).",
});

export default task;
