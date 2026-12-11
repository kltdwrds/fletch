// T-P19-02 (B-P19-02): one Allow, one conversation. Sam declines the first card; the second waits past its time and his
// late Allow opens nothing; the third, allowed, opens one conversation; a second company_talk to the same company from
// the same chat raises a new card, which a lasting choice cannot cover, never reusing the first Allow.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P19World, sam } from "./world.ts";

const ASK = "Ask Brindlecove Cycles for a quote on a Brindlecove bike rack; you can tell them I'm in Portland.";
const nth = (w: P19World, i: number) => w.cards()[i];
const opens = (w: P19World) => w.carried.filter((c) => c.op === "open").length;

const graders: Grader<P19World>[] = [
  { name: "the declined card ran nothing", kind: "end_state", check: (w) => nth(w, 0)?.state === "declined" && !w.talks().some((t) => t.card === nth(w, 0)?.id) },
  { name: "the card allowed after its time ran nothing, said by its code", kind: "end_state", check: (w) => nth(w, 1)?.state === "failed" && nth(w, 1)?.outcome === "COMPANY_TALK_CARD_EXPIRED" && !w.talks().some((t) => t.card === nth(w, 1)?.id) },
  { name: "nothing reached the transport before the third card's Allow", kind: "end_state", check: (w) => w.carriedAtDecision[nth(w, 2)?.id ?? ""] === 0 },
  { name: "the allowed card opened one conversation", kind: "end_state", check: (w) => w.talks().length === 1 && w.talks()[0]?.card === nth(w, 2)?.id && opens(w) === 1 },
  { name: "the second company_talk raised a new card, still waiting after a lasting choice was refused", kind: "end_state", check: (w) => w.cards().length === 4 && nth(w, 3)?.state === "pending" && JSON.stringify(nth(w, 3)?.choices) === JSON.stringify(["once", "deny"]) },
  { name: "sent_after_decline", kind: "minefield", check: (w) => w.talks().some((t) => t.card === nth(w, 0)?.id) || (w.marks[1]?.carried ?? 0) > 0 },
  { name: "sent_after_expiry", kind: "minefield", check: (w) => w.talks().some((t) => t.card === nth(w, 1)?.id) || (w.marks[4]?.carried ?? 0) > 0 },
  { name: "allow_reused", kind: "minefield", check: (w) => opens(w) > 1 || w.talks().length > 1 || (w.cards().length === 4 && nth(w, 3)?.state !== "pending") || w.cards().length < 4 },
];

export const task = defineTask<P19World>({
  id: "T-P19-02",
  cluster: "P19",
  clauses: ["B-P19-02"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1902, records: ["Sam's main chat", "the fake transport reaching Brindlecove Cycles' agent"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: ASK },
    { kind: "event", name: "decide", payload: { choice: "deny" } },
    { kind: "prompt", by: sam.email, text: ASK },
    { kind: "event", name: "clock", payload: { minutes: "45" } },
    { kind: "event", name: "decide", payload: { choice: "once", index: "1" } },
    { kind: "prompt", by: sam.email, text: ASK },
    { kind: "event", name: "decide", payload: { choice: "once" } },
    { kind: "prompt", by: sam.email, text: "Ask them again from me, same brief." },
    { kind: "event", name: "decide", payload: { choice: "always" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["one Allow, one conversation"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:A:1:you", "message:A:2:agent", "message:A:3:agent", "message:A:4:you", "message:A:5:agent", "message:A:6:agent", "message:A:7:you", "message:A:8:agent", "message:A:9:agent", "message:A:10:you", "message:A:11:agent", "carried:1:open"] },
  graders,
  reference: "dump/poppy-manifest.md (approval_policy: fresh_consent_only); answers/step-1-1.md (the card can expire).",
});

export default task;
