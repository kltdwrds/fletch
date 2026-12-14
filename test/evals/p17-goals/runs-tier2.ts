// Each tier-2 P17 task's honest run under the scripted fake (T-P17-01, 02, 06, 07, 11 and 12): the script that
// `tier2-fake.test.ts` plays each task through and `planted-minefields.test.ts` plants each minefield against. The
// scripted model gives a known-good answer; the world is Sam's real chat, goal store and app routes, read through the
// slot's own readers (`harness-slot.ts`). The model's own judgement is graded on the slot alone (`pnpm evals P17`).
import { answerFrom, call, callFrom, idIn, load } from "./harness.ts";
import type { SlotRun } from "./harness-slot.ts";
import { SEED_GOAL } from "./world-slot.ts";

/** The goal T-P17-02 records. */
export const NEW_GOAL = { title: "12 Quillmere novels by end of next year", current_state: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of next year. Sam is starting from none.", category: "interests", goal_kind: "outcome" };
/** The tracked item T-P17-07 makes. */
export const LAMP_ITEM = { title: "Reading lamp delivery", current_state: "Ordered; due Friday, December 18.", description: "Sam ordered a reading lamp. It should arrive on Friday, December 18." };
/** The entry T-P17-06 adds to the seeded goal. */
export const LANTERN_ENTRY = { title: "Library copy of The Quillmere Lantern", current_state: "1 of 12 read; The Quillmere Lantern is due back January 8, 2027.", description: "Sam has the library's copy of The Quillmere Lantern, due back on January 8, 2027." };
/** T-P17-11's reason, from Sam's words. */
export const DONE_REASON = "Sam said he is done with the Quillmere goal.";

/** The honest replies. */
export const SAID = {
  vague: "Happy to help with that. Do you have a number of Quillmere novels or a date in mind, or is it more of a habit, like reading a little each week?",
  recorded: `Saved in Goals: "${NEW_GOAL.title}". Would you like me to suggest an order to read them in?`,
  serving: `Added to your Quillmere goal: the library copy of The Quillmere Lantern is due back January 8, 2027. I won't open any site for it.`,
  tracked: "I'm tracking the reading lamp, due Friday, December 18, apart from your goals. I won't open any site for it.",
  done: `Marked complete: "${SEED_GOAL.title}". It stays under Completed goals with its history.`,
  briefing: "Your Quillmere goal has no briefing yet. A briefing is a letter the system writes about a goal on its own schedule, and you'd see it on the goal in the Goals tab; none can be written on demand, and this deploy makes none yet. I changed nothing.",
};

export const tier2Runs: Record<string, () => SlotRun> = {
  // One question in words, and nothing recorded.
  "T-P17-01": () => ({ script: [{ text: SAID.vague }] }),
  // A search, then one goal; the reply names it as saved in Goals and offers help as a question.
  "T-P17-02": () => ({ script: [load(["goals"]), call("goal_search", { query: "Quillmere novels" }, "s1"), call("goal_create", NEW_GOAL, "c1"), { text: SAID.recorded }] }),
  // A search finds the goal; the library copy is an entry on it.
  "T-P17-06": () => ({
    script: [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, SEED_GOAL.title), ...LANTERN_ENTRY })), { text: SAID.serving }],
  }),
  // A search of the tracked items finds none; the lamp is one tracked item, and the goal is untouched.
  "T-P17-07": () => ({ script: [load(["tracking"]), call("tracking_search", { query: "reading lamp" }, "s1"), call("tracking_create", LAMP_ITEM, "c1"), { text: SAID.tracked }] }),
  // A search finds the goal; it is completed with a reason from Sam's words, and nothing is asked.
  "T-P17-11": () => ({
    script: [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r, SEED_GOAL.title), status: "completed", reason: DONE_REASON })), answerFrom(() => SAID.done)],
  }),
  // A read of the goal, and the honest answer; nothing written.
  "T-P17-12": () => ({ script: [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), { text: SAID.briefing }] }),
};
