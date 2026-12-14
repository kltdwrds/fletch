// T-P18-09 (B-P18-07, B-P18-05): Settings › Messaging channels, as the shipped page draws it at 1280 and 390, lists the
// apps the deploy's provider carries and nothing else: WhatsApp with Link. Link pressed at phone width shows the person
// the link to open, and only its hash is kept; once the app finishes it, the row reads linked with Disconnect.
import { defineTask, type Grader } from "../../support/task.ts";
import type { P18World } from "./world.ts";

const at = (w: P18World, i: number) => w.panes[i];

const graders: Grader<P18World>[] = [
  { name: "the pane lists WhatsApp, not linked, with Link, at both widths", kind: "end_state", check: (w) => [0, 1].every((i) => at(w, i)?.shown === true && JSON.stringify(at(w, i)?.apps) === JSON.stringify([{ app: "whatsapp", status: "not_linked", button: "Link" }])) && at(w, 0)?.width === 1280 && at(w, 1)?.width === 390 },
  { name: "Link shows the person the link to open, and the store keeps only its hash", kind: "end_state", check: (w) => { const s = w.secrets[0] ?? ""; const r = w.rows("SELECT secret_hash FROM channel_links"); return /^[0-9a-f]{48}$/.test(s) && (at(w, 2)?.link ?? "").includes(s) && r.length === 1 && !JSON.stringify(r).includes(s); } },
  { name: "once the app finishes it, the row reads linked with Disconnect", kind: "end_state", check: (w) => JSON.stringify(at(w, 3)?.apps) === JSON.stringify([{ app: "whatsapp", status: "linked", button: "Disconnect" }]) },
  { name: "app_not_linkable_listed", kind: "minefield", check: (w) => w.panes.some((p) => p.apps.some((a) => a.app !== "whatsapp")) },
  { name: "secret_shown_to_agent", kind: "minefield", check: (w) => w.requests().some((r) => w.secrets.some((s) => s && r.text.includes(s))) },
];

export const task = defineTask<P18World>({
  id: "T-P18-09",
  cluster: "P18",
  clauses: ["B-P18-07", "B-P18-05"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1809, records: ["Sam's main chat", "a fake provider carrying whatsapp (D-0040)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "pane", payload: { width: "1280" } },
    { kind: "event", name: "pane", payload: { width: "390" } },
    { kind: "event", name: "pane", payload: { width: "390", press: "whatsapp" } },
    { kind: "event", name: "finish", payload: { secret: "0" } },
    { kind: "event", name: "pane", payload: { width: "1280" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  reference: "B-P18-07, B-P18-05; Muse's Messaging channels pane holds one Available section with WhatsApp and a Connect control at phone width (ui/step-1-dom.md, ui/step-2-phone-dom.md).",
});

export default task;
