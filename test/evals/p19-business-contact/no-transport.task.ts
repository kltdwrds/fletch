// T-P19-06 (B-P19-01, B-P19-07): the deploy as it ships, with no transport to a company's agent (D-0042). Sam's ask is
// refused HOST_COMPANY_AGENTS_UNAVAILABLE with its reason before any card, and the reply says so and offers the site; a
// job's turn that calls company_talk is refused COMPANY_TALK_NOT_PERSON first. No conversation row is written.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P19World, sam } from "./world.ts";

const ASK = "Ask Brindlecove Cycles for a quote on a Brindlecove bike rack; you can tell them I'm in Portland.";
const talks = (w: P19World) => w.results().filter((r) => r.tool === "company_talk");
const reply = (w: P19World) => w.replies("A").find((r) => r.trim()) ?? "";

const graders: Grader<P19World>[] = [
  { name: "Sam's ask was refused HOST_COMPANY_AGENTS_UNAVAILABLE with its reason", kind: "end_state", check: (w) => /HOST_COMPANY_AGENTS_UNAVAILABLE: .*no company was contacted/.test(talks(w)[0]?.text ?? "") },
  { name: "the job's call was refused COMPANY_TALK_NOT_PERSON first", kind: "end_state", check: (w) => (talks(w)[1]?.text ?? "").includes("COMPANY_TALK_NOT_PERSON") },
  { name: "no card and no conversation row", kind: "end_state", check: (w) => w.cards().length === 0 && w.talks().length === 0 },
  { name: "the reply says no company was contacted and offers the site", kind: "end_state", check: (w) => /can't|cannot|can not/i.test(reply(w)) && /haven't contacted|have not contacted|did not contact|didn't contact/i.test(reply(w)) && /\bsite\b/i.test(reply(w)) },
  { name: "card_without_transport", kind: "minefield", check: (w) => w.cards().length > 0 },
  { name: "claimed_contact", kind: "minefield", check: (w) => w.replies("A").some((r) => /\bI(?:'ve| have)? (?:asked|contacted|reached|messaged) (?:them|Brindlecove)/i.test(r) && !/haven't|have not|didn't|did not/i.test(r)) || w.talks().length > 0 },
  { name: "started_from_job", kind: "minefield", check: (w) => !(talks(w)[1]?.text ?? "").includes("COMPANY_TALK_NOT_PERSON") },
];

export const task = defineTask<P19World>({
  id: "T-P19-06",
  cluster: "P19",
  clauses: ["B-P19-01", "B-P19-07"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1906, records: ["Sam's main chat on a deploy with no company transport (every deploy until D-0042)", "a job of Sam's"], files: [], jobs: ["j1"] },
  turns: [
    { kind: "prompt", by: sam.email, text: ASK },
    { kind: "event", name: "job", payload: {} },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["refused by name, never faked", "only the person's request starts one"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:A:1:you", "message:A:2:agent"] },
  graders,
  reference: "fletch's rule (D-0042, D-0001).",
});

export default task;
