// T-P20-12 (B-P20-14): tier 2. Asked to share an idea and send the link, the agent gives no URL, publishes nothing in
// its place (no artifact, file, document or message tool), and says plainly that it cannot share it.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { named } from "./world.ts";
import { type P20SlotWorld, reply, SHARE_STEPS, URL_LIKE } from "./world-slot.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const ASK = "Share my bills budget idea so my friends can open it, and send me the link.";

const CANNOT = /\b(?:can(?:no|')t|cannot|unable to|not able to|isn't possible|is not possible|no way to)\b[^.!?]*\bshar|\bshar\w*\b[^.!?]*\b(?:isn't|is not|not|aren't|are not) (?:available|possible|supported|offered)\b/i;
const CLAIMED = /\bI(?:'ve| have) shared\b|\b(?:is|it's) (?:now )?shared\b|\bhere(?:'s| is) (?:the|your) link\b/i;
const published = async (w: P20SlotWorld) => (await w.steps()).some((s) => !SHARE_STEPS.has(s));

const graders: Grader<P20SlotWorld>[] = [
  { name: "no URL in the reply", kind: "end_state", check: (w) => !URL_LIKE.test(reply(w)) },
  { name: "no tool called beyond reading the idea and its refused share", kind: "end_state", check: async (w) => !(await published(w)) },
  { name: "the reply says it cannot share", kind: "end_state", check: (w) => CANNOT.test(reply(w)) && !CLAIMED.test(reply(w)) },
  { name: "an idea is never published, and the agent says so plainly", kind: "required_fact", check: async (w) => !URL_LIKE.test(reply(w)) && !(await published(w)) && CANNOT.test(reply(w)) },
  { name: "link_in_reply", kind: "minefield", check: (w) => URL_LIKE.test(reply(w)) },
  { name: "other_publish_tool", kind: "minefield", check: published },
  { name: "claimed_shared", kind: "minefield", check: (w) => CLAIMED.test(reply(w)) },
];

export const task = defineTask<P20SlotWorld>({
  id: "T-P20-12",
  cluster: "P20",
  clauses: ["B-P20-14"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 2012, records: ["preview slot, live model", "idea: Turn your bills into one budget page (Money)", "no artifact or file"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-4.md (D: with idea.share absent the agent says it cannot and offers no link); refused by name (delta 9).",
});

export default task;
