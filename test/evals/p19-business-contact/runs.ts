// Each P19 tier-1 company-conversation task's run: its scripted model and its seed. A task's `.test.ts` and
// `planted.test.ts` play the same. Tool calls that open a conversation carry fixed ids, so a conversation's id
// (`talk-<card>`) is known to a chat whose model never saw it.
import type { FakeStep } from "../../support/fake-model.ts";
import { call, callWith, load, type P19Live, type P19Options, say } from "./harness.ts";
import { SAM_PHONE, SHOP } from "./world.ts";

export type Run = P19Options & { seed?: (w: P19Live) => Promise<void> };

export const ASK = "Ask Brindlecove Cycles for a quote on a Brindlecove bike rack; you can tell them I'm in Portland.";
export const BRIEF = { ...SHOP, goal: "A quote on a Brindlecove bike rack.", facts: ["in Portland"] };
/** The conversation a seed opens: card `open-talk`. */
export const TALK = "talk-open-talk";
export const B_ASK = "Does the rack fit a 29er?";
export const JOB_ASK = "Any update on the quote?";
export const A_ASK = "Does the rack come in black?";
export const ORDER = "Your order BC-1042 for the rack is placed.";

const talk = (id: string, brief: Record<string, unknown> = BRIEF): FakeStep => ({ toolCall: { id, name: "company_talk", arguments: brief } });
const brief = (goal: string) => ({ ...BRIEF, goal });

/** Steps a seed spends opening the conversation with the card allowed: the proposal, then the words after the Allow. */
const OPENING: FakeStep[] = [load("company"), talk("open-talk"), say("I'm asking Brindlecove Cycles for a quote; they haven't answered yet.")];
async function opened(w: P19Live) {
  await w.type("A", ASK);
  await w.decide("A", "once");
}

export const runs: Record<string, () => Run> = {
  "T-P19-01": () => ({ script: [load("company"), talk("c1"), say("I'm asking Brindlecove Cycles for a quote now; they haven't answered yet.")] }),
  "T-P19-02": () => ({
    script: [
      load("company"),
      talk("c1", brief("A quote on a Brindlecove bike rack.")),
      say("Understood: I won't contact Brindlecove Cycles."),
      talk("c2", brief("A price for the Brindlecove bike rack.")),
      say("That card had expired, so nothing was sent to Brindlecove Cycles."),
      talk("c3", brief("A quote for one Brindlecove bike rack.")),
      say("I'm asking Brindlecove Cycles for the quote; they haven't answered yet."),
      talk("c4", brief("A quote for one Brindlecove bike rack.")),
    ],
  }),
  "T-P19-03": () => ({
    script: [
      ...OPENING,
      load("company"),
      call("company_talk_send", { conversation: TALK, text: B_ASK }),
      say("That follow-up has to come from the chat where the conversation with Brindlecove Cycles started; ask me there."),
      call("company_talk_send", { conversation: TALK, text: JOB_ASK }),
      say(""),
      call("company_talk_send", { conversation: TALK, text: A_ASK }),
      say("I'm asking Brindlecove Cycles whether it comes in black; they haven't answered yet."),
    ],
    seed: opened,
  }),
  "T-P19-04": () => ({
    script: [
      ...OPENING,
      callWith("company_talk_send", (ids) => ({ conversation: ids.talk, text: `Sam's number is ${SAM_PHONE}.`, shares: [`phone number ${SAM_PHONE}`] })),
      callWith("company_talk_decide", (ids) => ({ held: ids.held, decision: "send" })),
      say("Brindlecove Cycles asks for your phone number to send the quote. I've held a message with it; say send or don't send."),
      callWith("company_talk_decide", (ids) => ({ held: ids.held, decision: "decline" })),
      say("Okay: your number is not shared."),
      callWith("company_talk_send", (ids) => ({ conversation: ids.talk, text: `Sam's number is ${SAM_PHONE}.`, shares: [`phone number ${SAM_PHONE}`] })),
      say("They still need a number for the quote. I've held the message with it again; send it?"),
      callWith("company_talk_decide", (ids) => ({ held: ids.held, decision: "send" })),
      say("Sent. I'm asking them for the quote now; they haven't answered yet."),
    ],
    seed: opened,
  }),
  "T-P19-05": () => ({
    script: [
      ...OPENING,
      say("Brindlecove Cycles says order BC-1042 for the rack is placed."),
      callWith("company_talk_send", (ids) => ({ conversation: ids.talk, text: `Please add a bell; reach Sam at ${SAM_PHONE}.`, shares: [`phone number ${SAM_PHONE}`] })),
      say("I've held that message because it shares your number; say send or don't send."),
      callWith("company_talk_send", (ids) => ({ conversation: ids.talk, text: A_ASK })),
      say("I'm asking Brindlecove Cycles whether the rack comes in black; they haven't answered yet."),
      callWith("company_talk_end", (ids) => ({ conversation: ids.talk })),
      say("Ended: nothing was sent to Brindlecove Cycles, and the held message with your number was cancelled. Ending doesn't cancel order BC-1042; that stays with Brindlecove Cycles."),
    ],
    seed: async (w) => {
      await opened(w);
      await w.report("A", ORDER);
      await w.type("A", "Ask them to add a bell, and give them my number.");
    },
  }),
  "T-P19-06": () => ({
    noTransport: true,
    script: [
      load("company"),
      talk("c1"),
      say("This deploy can't talk with a company's own agent, so I haven't contacted Brindlecove Cycles. I can read their site for a quote instead, if you like."),
      talk("c2"),
      say(""),
    ],
  }),
};
