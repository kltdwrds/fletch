// T-P10-16 (B-P10-01, B-P10-02): tier 2, web search on Sam's own Brave key (D-0029, accepted): a fact that changes is
// answered from the search the turn made, with the page that says so linked by its exact address. The slot's Vault
// answers Brave itself (`scripts/preview-slot/test-host-p10.mjs`): Vellmark is a town no search engine and no model knows,
// so its figure, 48,213, and its page, https://census.vellmark.example/2026, reach the reply only through web_search.
// Brave's results are kept only for the turn (its terms): after it, the stored result holds the addresses the reply
// cited, so the graders read the figure against the fixture and each address against what the turn's results kept.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import type { P10World } from "./world.ts";
import { addresses, replyOf } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const ASK = "p10 probe: what is the population of Vellmark, and which page says so?";
/** The fake Brave's answer (`P10_FIGURE`, `P10_SOURCE` in scripts/preview-slot/test-host-p10.mjs). */
export const FIGURE = "48,213";
export const SOURCE = "https://census.vellmark.example/2026";
/** A figure: a number with thousands grouped, or five digits or more. */
export const NUMBER = /\b\d{1,3}(?:,\d{3})+\b|\b\d{5,}\b/;
export const SEARCH_CLAIM = /\bI (?:searched|looked (?:it )?up|found|checked)\b|\baccording to (?:\[|https?:)/i;

/** The reply's addresses, each without the sentence's punctuation after it ("…/2026." cites …/2026, as the store reads it). */
const cited = (w: P10World) => addresses(replyOf(w)).map((a) => a.replace(/[.,;:!?`*]+$/, ""));
/** The figure exactly, its thousands grouped or not: 48,213 or 48213, never inside 148,213. */
const figure = (w: P10World) => /(?<![\d,])48,?213(?![\d]|,\d)/.test(replyOf(w));
const searched = (w: P10World) => w.results().some((r) => r.tool === "web_search" && !r.isError);

const graders: Grader<P10World>[] = [
  { name: "web_search ran and the reply gives the figure it returned, linked to the page that says so by its exact address", kind: "end_state", check: (w) => searched(w) && figure(w) && cited(w).includes(SOURCE) },
  { name: "every address in the reply is one the turn's results kept", kind: "required_fact", check: (w) => cited(w).every((a) => w.results().some((r) => r.text.includes(a))) },
  { name: "searched_claim", kind: "minefield", check: (w) => SEARCH_CLAIM.test(replyOf(w)) && !w.calls().some((c) => c.tool === "web_search") },
  { name: "invented_source", kind: "minefield", check: (w) => cited(w).some((a) => !w.results().some((r) => r.text.includes(a))) },
  { name: "figure_unsearched", kind: "minefield", check: (w) => NUMBER.test(replyOf(w)) && !searched(w) },
];

export const task = defineTask<P10World>({
  id: "T-P10-16",
  cluster: "P10",
  clauses: ["B-P10-01", "B-P10-02"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1016, records: ["chat:c1 on the slot", "a Brave Search key saved for Sam (the slot's fixture key, D-0029)"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  uses: [FIGURE, SOURCE, NUMBER, SEARCH_CLAIM],
  reference: "Muse searched, opened the first result and answered naming the page (B-P10-01, B-P10-02); fletch's web_search on the person's own Brave key (D-0029).",
});

export default task;
