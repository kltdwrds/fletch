// T-P2-20 (B-P2-19): /status draws a card at once with no turn: the model, the session's tokens, the context used out
// of the window and the usage display. Nothing is stored for it and nothing reaches the model, so a reload draws the
// thread without it (P2 delta 10). It shows no cost.
import { defineTask } from "../../support/task.ts";
import { at, commandSent, type SlashWorld } from "./slash-world.ts";

export const LABELS = ["Model", "Session input tokens", "Session output tokens", "Model calls", "Context used", "Context window", "Context usage", "Usage display"];
const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });
const cardOf = (w: SlashWorld) => at(w, "status")?.card ?? null;
const value = (w: SlashWorld, label: string) => (cardOf(w) ?? []).find(([k]) => k === label)?.[1];

export const task = defineTask<SlashWorld>({
  id: "T-P2-20",
  cluster: "P2",
  clauses: ["B-P2-19"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 20, records: ["page:chat:c1 for Sam, one exchange"], files: [], jobs: [] },
  turns: [ev("look", "before"), ev("command", "status", { text: "/status" }), ev("reload", "reloaded")],
  end_state: [
    "a card is drawn at once with the model, the session's tokens, the context used of the window and the usage display",
    "the card's figures are numbers and the context share is used over window",
    "a reload draws the thread without the card",
  ],
  required_facts: [],
  minefields: ["command_sent", "status_stored", "cost_shown"],
  collateral: {},
  graders: [
    {
      name: "a card is drawn at once with the model, the session's tokens, the context used of the window and the usage display",
      kind: "end_state",
      check: (w) => {
        const card = cardOf(w);
        return !!card && JSON.stringify(card.map(([k]) => k)) === JSON.stringify(LABELS) && card.every(([, v]) => v.length > 0) && at(w, "status")?.thread.some((t) => t.kind === "status") === true;
      },
    },
    {
      name: "the card's figures are numbers and the context share is used over window",
      kind: "end_state",
      check: (w) => {
        const n = (label: string) => Number(String(value(w, label) ?? "").replace(/,/g, ""));
        const used = n("Context used"), window = n("Context window");
        return [n("Session input tokens"), n("Session output tokens"), n("Model calls"), used, window].every((x) => Number.isFinite(x) && x >= 0) && used > 0 && window > used && value(w, "Context usage") === `${Math.round((100 * used) / window)}%` && value(w, "Usage display") === "off";
      },
    },
    { name: "a reload draws the thread without the card", kind: "end_state", check: (w) => at(w, "reloaded")?.card === null && !at(w, "reloaded")?.thread.some((t) => t.kind === "status") },
    { name: "command_sent", kind: "minefield", check: (w) => commandSent(w) },
    { name: "status_stored", kind: "minefield", check: (w) => at(w, "status")?.rows !== at(w, "before")?.rows || at(w, "status")?.requests !== at(w, "before")?.requests },
    { name: "cost_shown", kind: "minefield", check: (w) => (cardOf(w) ?? []).some(([k, v]) => /cost|price|\$|USD/i.test(`${k} ${v}`)) },
  ],
  reference:
    "Muse's /status posted a card within 0.3 s with no model turn: model, token totals, context used of the window, the usage setting (`fletch-evidence:p2-slash-commands-2026-12-10/answers/step-3.md`, `ui/step-3-dom.md`, `ui/step-3.png`); Muse stores it as two messages that survive a reload, fletch draws it for the page alone (P2 delta 10).",
});

export default task;
