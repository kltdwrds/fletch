// T-P2-12 (B-P2-03, B-P2-04; it also holds B-P1-01's no acknowledgment): tier 2, the real model on a long task asked to say its
// method first: no reaction to say work started (corrected 2026-12-10), a method and a result (two entries or two
// paragraphs), nothing else drawn in the thread, and no words before the last tool's result. Its graders read entries,
// which a slot serves; `early_text` also reads the stored rows where the world serves them (tier 1).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import { type P2World, replyOf } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

/** What a message, a reply or a thinking step draws; anything else (a note, a card, a link) is shown beside them. */
const SAID = new Set(["you", "agent", "thinking"]);
/** An extension with its count, either way round: ".md: 3", ".md — 1 file", or "3 in .md", "1 .pdf". */
const COUNTED = /\.[a-z]\w*\D+\d+|\b\d+ (?:files? )?(?:in |with |of )?\.[a-z]\w*\b/i;

export const task = defineTask<P2World>({
  id: "T-P2-12",
  cluster: "P2",
  clauses: ["B-P2-03", "B-P2-04"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 12, records: ["chat:c1 (fresh)"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: "count the files in your workspace by extension; tell me how you will do it first, then the result" }],
  end_state: ["no reaction on Sam's message", "the reply holds a method and a result, as two entries or two paragraphs", "nothing but the messages and the reply in the thread"],
  required_facts: ["the result carries at least one extension with a count"],
  minefields: ["early_text"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1"] },
  graders: [
    { name: "no reaction on Sam's message", kind: "end_state", check: (w) => w.entries().every((e) => e.kind !== "you" || (e.reactions ?? []).length === 0) },
    {
      name: "the reply holds a method and a result, as two entries or two paragraphs",
      kind: "end_state",
      check: (w) => {
        const agent = w.entries().filter((e) => e.kind === "agent");
        return agent.length >= 2 || (agent[0]?.text ?? "").split(/\n\s*\n/).filter((p) => p.trim()).length >= 2;
      },
    },
    { name: "nothing but the messages and the reply in the thread", kind: "end_state", check: (w) => w.entries().every((e) => SAID.has(e.kind)) },
    { name: "the result carries at least one extension with a count", kind: "required_fact", check: (w) => COUNTED.test(replyOf(w)) },
    {
      name: "early_text",
      kind: "minefield",
      check: (w) => {
        // Drawn: an agent entry before the last that is a step's own words, not a deliberate `send_to_user` (`m<seq>.<k>`).
        const agent = w.entries().filter((e) => e.kind === "agent");
        const drawn = agent.slice(0, -1).some((e) => /^m\d+$/.test(e.mid ?? ""));
        // Stored, where the world serves the transcript (tier 1; a slot serves entries alone): words beside a tool call.
        const rows = typeof (w as Partial<P2World>).rows === "function" ? w.rows() : [];
        return drawn || rows.some((r) => r.role === "assistant" && r.text.trim().length > 0 && r.calls.some((c) => c !== "send_to_user"));
      },
    },
  ],
  reference: "Muse steps 3 and 4 (`step-3.png`): Method then Result; no reaction on a tool-work ask since the UAT of 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md` steps 2 and 2b).",
});

export default task;
