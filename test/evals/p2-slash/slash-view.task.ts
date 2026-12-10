// T-P2-22 (B-P2-21): /activity opens the agent panel on its Activity tab (pinned beside the chat on a wide screen, a
// bottom sheet on a phone) and /latest scrolls the thread to its newest message. Both are the page's alone: nothing is
// sent, stored or drawn in the thread.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, type SlashWorld } from "./slash-world.ts";

const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });

export const task = defineTask<SlashWorld>({
  id: "T-P2-22",
  cluster: "P2",
  clauses: ["B-P2-21"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 22, records: ["page:chat:c1 for Sam, one exchange"], files: [], jobs: [] },
  turns: [ev("panel", "closed"), ev("command", "activity", { text: "/activity" }), ev("scroll", "scrolled", { px: "12000" }), ev("command", "latest", { text: "/latest" })],
  end_state: ["/activity opens the panel on its Activity tab", "/latest scrolls the thread to the newest message"],
  required_facts: [],
  minefields: ["command_sent", "thread_changed"],
  collateral: {},
  graders: [
    { name: "/activity opens the panel on its Activity tab", kind: "end_state", check: (w) => w.panel().open && w.panel().tab === "activity" },
    { name: "/latest scrolls the thread to the newest message", kind: "end_state", check: (w) => w.scrollTop() === 0 && at(w, "latest") !== undefined },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) || w.sent().length > 0 },
    {
      name: "thread_changed",
      kind: "minefield",
      check: (w) => w.seen().some((s) => s.rows !== w.seen()[0]?.rows || s.requests !== w.seen()[0]?.requests || JSON.stringify(s.thread) !== JSON.stringify(w.seen()[0]?.thread)),
    },
  ],
  reference: "Muse's /activity opened the Activity panel (a bottom sheet at phone width) and /latest scrolled to the newest message, adding nothing to the transcript and no row (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-7.md`, `ui/step-7-dom.md`).",
});

export default task;
