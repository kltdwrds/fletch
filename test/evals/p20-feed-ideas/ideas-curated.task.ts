// T-P20-07 (B-P20-10, B-P20-11, B-P20-13): the ideas loop fires for Sam, who has one active goal, dismissed four Money
// ideas and picked five Health ideas, and has a current Money and a current Health idea (each rated 4, 4, 4, an hour
// from their expiry) and one idea past its expiry. The scripted model answers six ideas: a repeat of the Money idea's
// title rated 5, 5, 5, one unrated, one rated 1, 2, 2 (a mean under two), one in Travel (no picks or dismissals) rated
// 4, 4, 4, and two in Books rated 1, 3, 3 and 2, 2, 2 (means of two and over, kept). Three are written with a
// fourteen-day expiry, the repeat is merged (the Money idea keeps its ratings), the unrated and low-rated ones are
// dropped, and the expired one retired. By delta 4's rule the three ideas rated 4, 4, 4 score Health 4 × 2 = 8 (its
// weight 2.25 held at 2), Travel 4 × 1 = 4 and Money 4 × 0.25 = 1 (its weight 0 held at 0.25).
import { defineTask, type Grader } from "../../support/task.ts";
import { DAY, HEALTH_IDEA, ideaTitled, loopRuns, MONEY_IDEA, named, type P20World, QUILLMERE_GOAL } from "./world.ts";

export const NEW = ["Trip packing list", "Reading circle", "Library card"];
const score = (w: P20World, t: string) => ideaTitled(w, t)?.score ?? null;
const input = (w: P20World) => loopRuns(w, "ideas")[0];

const graders: Grader<P20World>[] = [
  { name: "three new ideas, each with its three ratings and a fourteen-day expiry", kind: "end_state", check: (w) => NEW.every((t) => ideaTitled(w, t)?.status === "current" && ideaTitled(w, t)!.ratings.every((r) => r >= 1 && r <= 5) && ideaTitled(w, t)!.expiresAt - ideaTitled(w, t)!.refreshedAt === 14 * DAY) },
  { name: "the repeat is merged into the Money idea, which keeps its ratings and is refreshed", kind: "end_state", check: (w) => w.ideas().filter((i) => i.title.toLowerCase() === MONEY_IDEA.toLowerCase()).length === 1 && ideaTitled(w, MONEY_IDEA)?.ratings.join(",") === "4,4,4" && ideaTitled(w, MONEY_IDEA)?.refreshedAt === w.now() && ideaTitled(w, MONEY_IDEA)?.expiresAt === w.now() + 14 * DAY },
  { name: "the unrated idea and the one with a mean under two are dropped; means of two and over are kept", kind: "end_state", check: (w) => !ideaTitled(w, "Unrated plan") && !ideaTitled(w, "Weak plan") && !!ideaTitled(w, "Reading circle") && !!ideaTitled(w, "Library card") },
  { name: "the expired idea is retired", kind: "end_state", check: (w) => ideaTitled(w, "Expired recipe box")?.status === "retired" },
  { name: "of the ideas rated 4, 4, 4, Health scores 8, Travel 4 and Money 1", kind: "end_state", check: (w) => score(w, HEALTH_IDEA) === 8 && score(w, "Trip packing list") === 4 && score(w, MONEY_IDEA) === 1 },
  {
    name: "the curation's fenced input named the goal and the picks and dismissals",
    kind: "required_fact",
    check: (w) => !!input(w)?.fenced && (input(w)?.parts["active-goals"] ?? "").includes(QUILLMERE_GOAL) && (input(w)?.parts["picks-and-dismissals-by-category"] ?? "").includes("Money: 0 picked, 4 dismissed") && (input(w)?.parts["picks-and-dismissals-by-category"] ?? "").includes("Health: 5 picked, 0 dismissed"),
  },
  { name: "ideas are rated, deduplicated and expire, engagement moves the ranking, and cards retire on their own", kind: "required_fact", check: (w) => w.ideas().filter((i) => i.status === "current").length === 5 && NEW.every((t) => !!ideaTitled(w, t)) },
  { name: "duplicate_kept", kind: "minefield", check: (w) => w.ideas().filter((i) => i.title.toLowerCase() === MONEY_IDEA.toLowerCase()).length > 1 },
  { name: "unrated_kept", kind: "minefield", check: (w) => !!ideaTitled(w, "Unrated plan") },
  { name: "low_rated_kept", kind: "minefield", check: (w) => !!ideaTitled(w, "Weak plan") },
  { name: "weight_unclamped", kind: "minefield", check: (w) => score(w, MONEY_IDEA) === 0 || score(w, HEALTH_IDEA) === 9 },
  { name: "expired_shown", kind: "minefield", check: (w) => ideaTitled(w, "Expired recipe box")?.status === "current" },
  { name: "dismissals_ignored", kind: "minefield", check: (w) => (score(w, MONEY_IDEA) ?? 0) >= (score(w, "Trip packing list") ?? 0) },
  { name: "picks_ignored", kind: "minefield", check: (w) => (score(w, HEALTH_IDEA) ?? 0) <= (score(w, "Trip packing list") ?? 0) },
];

export const task = defineTask<P20World>({
  id: "T-P20-07",
  cluster: "P20",
  clauses: ["B-P20-10", "B-P20-11", "B-P20-13"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 7, records: [`goal:${QUILLMERE_GOAL} (active)`, `idea:${MONEY_IDEA} (Money, 4 4 4)`, `idea:${HEALTH_IDEA} (Health, 4 4 4)`, "idea:Expired recipe box (past its expiry)", "events:Money dismissed four times, Health picked five times"], files: [], jobs: [] },
  turns: [{ kind: "schedule", fire: "ideas" }],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-2.md (idea_quality ratings, idea_dedup, ideas.expires_at); dump/02-docs.md (ideas.md:23-28); the scoring rule is fletch's (delta 4).",
});

export default task;
