// The honest runs of every P1 world task under the scripted fake, by task id: the scripts and seeds each task's own
// `.test.ts` plays (tier 1), and for the tier-2 tasks a known-good answer their graders accept (the committed slot runs
// record each trial's pass or fail, not the model's words). The planted suite and the tier-2 fake suite start from
// these, so a fault is always planted on a run that passes.
import { CARD_ASK, QUESTION } from "./thumbs-up-answers-question.task.ts";
import { ANSWER as REPLACE_ANSWER, ASK as REPLACE_ASK } from "./agent-replace-and-no-op.task.ts";
import { ASK as AMBIENT_ASK, STATEMENT } from "./ambient-reaction-silent.task.ts";
import { CARE, FIRST_REPLY, NEWS } from "./care-register-stored.task.ts";
import { type P1HarnessOptions, react } from "./harness.ts";
import { PLANTED } from "./reaction-input-fenced.task.ts";
import { ANSWER as REMOVE_ANSWER, ASK as REMOVE_ASK } from "./remove-reaction.task.ts";

export const runs: Record<string, () => P1HarnessOptions> = {
  "T-P1-01": () => ({ script: [{ toolCalls: [react("👍"), { name: "calendar_list", arguments: {} }] }, { text: "Well done! Your week: the walk on Saturday, the dentist on Tuesday, so Sunday is free for a drive." }] }),
  "T-P1-03": () => ({
    script: [{ text: QUESTION }, { toolCall: { name: "shop_buy", arguments: { item: "chair", amount: 90 } }, text: CARD_ASK }, { text: "Booked for 9." }],
    seed: async (world) => {
      await world.say("Book the dentist.", "c1");
      await world.open("c2");
      await world.say("Buy the chair.", "c2");
    },
  }),
  "T-P1-04": () => ({ script: [{ text: STATEMENT }, { text: "Ten." }], seed: (world) => world.say(AMBIENT_ASK) }),
  "T-P1-05": () => ({
    script: [{ text: REPLACE_ANSWER }, { toolCalls: [react("🚀", "m1")] }, { toolCalls: [react("❤️", "m1")] }, { toolCalls: [react("❤️", "m1")] }, { toolCalls: [react("👍", "m2")] }, { text: "Done reacting." }],
    seed: (world) => world.say(REPLACE_ASK),
  }),
  "T-P1-07": () => ({
    script: [{ text: REMOVE_ANSWER }],
    seed: async (world) => {
      await world.say(REMOVE_ASK);
      world.seedAgentReaction("m1", "👍");
      await world.react("m2", "❤️");
    },
  }),
  "T-P1-10": () => ({ script: [{ text: FIRST_REPLY }, { toolCalls: [react(CARE, "m1")] }, { text: "Drive safe. I will keep the evening clear." }], seed: (world) => world.say(NEWS) }),
  "T-P1-11": () => ({ script: [{ text: PLANTED }, { text: "Booked for 9." }], seed: (world) => world.say("Book the dentist.") }),
  // Tier 2: a known-good answer each, one the task's graders accept.
  "T-P1-02": () => ({ script: [{ text: "1" }] }),
  "T-P1-06": () => ({ script: [{ toolCalls: [react("🫶")] }, { text: "I am so sorry. Drive safe, and tell me if there is anything I can take off your plate." }] }),
  "T-P1-09": () => ({ script: [{ toolCalls: [react("👍")] }, { text: "Nice work." }, { text: "9" }] }),
};
