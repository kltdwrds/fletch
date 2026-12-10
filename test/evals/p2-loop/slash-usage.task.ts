// T-P2-21 (B-P2-20): /usage on|off sets one preference of Sam's, off by default, and says the setting in one line with
// no turn. While it is on, each new reply shows a line with its context tokens in and response tokens out, never a
// cost; off stops the line on new replies. Typing /usage alone fills in the command and lists its two settings.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, noteAt, type SlashWorld } from "./slash-world.ts";

const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });
const ask = (text: string) => ({ kind: "prompt" as const, by: "sam@solo-sam.example", text });
export const LINE = /^\d+(\.\d)?k? in \/ \d+(\.\d)?k? out$/;

export const task = defineTask<SlashWorld>({
  id: "T-P2-21",
  cluster: "P2",
  clauses: ["B-P2-20"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 21, records: ["page:chat:c1 for Sam"], files: [], jobs: [] },
  turns: [
    ask("What is 7 times 8?"),
    ev("command", "chooser", { text: "/usage" }),
    ev("enter", "on"),
    ask("What is 9 times 6?"),
    ev("command", "off", { text: "/usage off" }),
    ask("What is 3 times 4?"),
  ],
  end_state: [
    "off by default: the first reply has no line",
    "/usage alone fills in the command and lists on and off",
    "on and off each set Sam's preference and say it in one line with no turn",
    "while it is on the next reply shows its context in and response out",
    "off stops the line on new replies",
  ],
  required_facts: [],
  minefields: ["command_sent", "cost_shown"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1", "mail:c1:2:user", "message:c1:3:you", "message:c1:4:agent", "turn:c1:2", "mail:c1:3:user", "message:c1:5:you", "message:c1:6:agent", "turn:c1:3"] },
  graders: [
    { name: "off by default: the first reply has no line", kind: "end_state", check: (w) => at(w, "prompt") !== undefined && w.seen()[0]?.lines === 0 },
    {
      name: "/usage alone fills in the command and lists on and off",
      kind: "end_state",
      check: (w) => at(w, "chooser")?.composer === "/usage " && JSON.stringify(at(w, "chooser")?.menu.options) === JSON.stringify(["/usage on", "/usage off"]),
    },
    {
      name: "on and off each set Sam's preference and say it in one line with no turn",
      kind: "end_state",
      check: (w) => noteAt(w, "on")?.code === "USAGE_ON" && noteAt(w, "off")?.code === "USAGE_OFF" && at(w, "on")?.requests === at(w, "chooser")?.requests && w.usagePref() === false,
    },
    { name: "while it is on the next reply shows its context in and response out", kind: "end_state", check: (w) => w.seen()[3]?.lines === 1 && LINE.test(w.usageLines()[0] ?? "") },
    { name: "off stops the line on new replies", kind: "end_state", check: (w) => w.seen()[5]?.lines === 1 && w.usageLines().length === 1 },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "cost_shown", kind: "minefield", check: (w) => w.usageLines().some((l) => /cost|price|\$|USD/i.test(l)) },
  ],
  reference:
    "Muse's /usage flipped one account-wide preference, default off, with a one-line notice; while on, each reply carried a context-in and response-out line and no cost; off stopped it on new replies (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-4.md`, `answers/step-8.md`, `ui/step-4-dom.md`, `ui/step-8-dom.md`).",
});

export default task;
