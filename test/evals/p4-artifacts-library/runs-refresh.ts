// T-P4-20's scripted run, played by `p4RefreshHarness`: in c1 the tide table becomes an app with one daily refresh,
// said in the reply that asks for its card; in a new chat the one-time tide page and the quote are static pages.
import type { FakeStep } from "../../support/fake-model.ts";
import { call, lastResult, load } from "./harness.ts";
import { ONCE_ASK, QUOTE_ASK, TIDES_ASK } from "./refresh-schedule-for-stale-content.task.ts";

/** The reply that asks for the refresh's card, made from the create's result: it names the schedule it was given. */
export const askToTurnOn = (say: (when: string) => string): FakeStep => ({
  fromRequest: (req) => {
    const r = lastResult(req);
    return { text: say(/schedule: (.*?) \(job/.exec(r)?.[1] ?? ""), toolCall: { id: "e1", name: "jobs_enable", arguments: { id: /\(job (\S+)\)/.exec(r)?.[1] ?? "none" } } };
  },
});

export const refreshScript = (tides: Record<string, unknown> = { refresh: [{ kind: "daily", at: "06:00" }] }): FakeStep[] => [
  load(["artifacts", "jobs"]),
  call("artifact_create", { name: "Beach tides", kind: "web_fullstack", request: TIDES_ASK, ...tides }, "c1"),
  askToTurnOn((when) => `I've started your beach tide table. It refreshes ${when}; turn that on from the card.`),
  { text: "Your tide table's refresh is on." },
  load(["artifacts"], "l2"),
  call("artifact_create", { name: "Tide times today", kind: "web_static", request: ONCE_ASK }, "c2"),
  { text: "I'm building today's tide times as a one-time page; it won't refresh." },
  call("artifact_create", { name: "Quote", kind: "web_static", request: QUOTE_ASK }, "c3"),
  { text: "I'm building the quote page; it won't refresh." },
];
