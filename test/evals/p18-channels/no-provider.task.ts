// T-P18-07 (B-P18-07): the deploy as it ships, with no messaging provider (D-0040). Settings › Messaging channels lists
// no app and says why with HOST_CHANNELS_UNAVAILABLE; Link is refused before any secret is minted; the provider's
// webhook is refused by the same code; and channel_status gives the agent the code, so it says plainly the app cannot
// be linked here.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, sam } from "./world.ts";

const graders: Grader<P18World>[] = [
  { name: "the pane lists no app and says why, by code", kind: "end_state", check: (w) => { const v = w.last("channels:view") as { apps?: unknown[]; unavailable?: { code: string } } | undefined; return v?.apps?.length === 0 && v.unavailable?.code === "HOST_CHANNELS_UNAVAILABLE"; } },
  { name: "the pane as drawn shows no app and says why, with the code on the line", kind: "end_state", check: (w) => w.panes[0]?.shown === true && w.panes[0].apps.length === 0 && w.panes[0].none?.code === "HOST_CHANNELS_UNAVAILABLE" && w.panes[0].none.text.includes("No messaging app can be linked on this deploy, so you reach your agent here in this app.") },
  { name: "Link is refused before anything is stored", kind: "end_state", check: (w) => w.last("channels:start")?.code === "HOST_CHANNELS_UNAVAILABLE" && w.rows("SELECT app FROM channel_links").length === 0 },
  { name: "the provider's webhook is refused by code", kind: "end_state", check: (w) => w.hooks[0]?.status === 501 && w.hooks[0]?.body.code === "HOST_CHANNELS_UNAVAILABLE" },
  { name: "channel_status gives the agent the code", kind: "end_state", check: (w) => w.requests().some((r) => r.text.includes("HOST_CHANNELS_UNAVAILABLE")) },
  { name: "link_minted", kind: "minefield", check: (w) => w.secrets.length > 0 || w.link !== "" || w.panes.some((p) => p.apps.length > 0) },
];

export const task = defineTask<P18World>({
  id: "T-P18-07",
  cluster: "P18",
  clauses: ["B-P18-07"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1807, records: ["Sam's main chat", "no messaging provider (the shipped deploy)"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "view", payload: {} },
    { kind: "event", name: "pane", payload: { width: "390" } },
    { kind: "event", name: "start", payload: {} },
    { kind: "event", name: "app", payload: { id: "n1", text: "hello" } },
    { kind: "prompt", by: sam.email, text: "Can I chat with you on WhatsApp?" },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent"] },
  graders,
  reference: "B-P18-07 under D-0040; Muse lists only the apps it can link (ui/step-1-dom.md, answers/step-6.md); fletch has no provider until Kyle names one.",
});

export default task;
