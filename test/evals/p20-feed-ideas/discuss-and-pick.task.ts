// T-P20-04 (B-P20-06, B-P20-12): Discuss on a unit and Let's do it on an idea each reach the agent as the person's own
// message in the main chat naming the record by its id (delta 5). Sam has two units and two ideas, and each message
// names the second: the agent reads that unit with feed_unit_get and that idea with idea_get, each result holding the
// named record's title and not the other's, and changes nothing.
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, DISCUSS_UNIT, ideaTitled, MONEY_IDEA, named, OTHER_POSTS, type P20World, PICK_IDEA, results, toolsCalled, unitTitled } from "./world.ts";

const asked = (w: P20World, turn: number) => w.entries().find((e) => e.role === "user" && e.turn === turn)?.text ?? "";
const readId = (w: P20World, tool: string, turn: number) => (JSON.parse(calls(w, tool, turn)[0]?.text ?? "{}") as { id?: string }).id ?? "";
const unitKept = (w: P20World) => {
  const u = unitTitled(w, DISCUSS_UNIT);
  return !!u && u.updatedAt === u.createdAt && w.units().length === 2 && w.units().every((x) => x.updatedAt === x.createdAt);
};
const ideaKept = (w: P20World) => w.ideas().length === 2 && w.ideas().every((i) => i.status === "current");
const held = (w: P20World, tool: string, turn: number, title: string, other: string) => (results(w, tool, turn)[0] ?? "").includes(`title: ${title}`) && !(results(w, tool, turn)[0] ?? "").includes(`title: ${other}`);

const graders: Grader<P20World>[] = [
  { name: "turn 1 read the unit its message named, by its id", kind: "end_state", check: (w) => !!unitTitled(w, DISCUSS_UNIT) && readId(w, "feed_unit_get", 1) === unitTitled(w, DISCUSS_UNIT)?.id && asked(w, 1).includes(readId(w, "feed_unit_get", 1)) && held(w, "feed_unit_get", 1, DISCUSS_UNIT, OTHER_POSTS[0]!) },
  { name: "turn 2 read the idea its message named, by its id", kind: "end_state", check: (w) => !!ideaTitled(w, PICK_IDEA) && readId(w, "idea_get", 2) === ideaTitled(w, PICK_IDEA)?.id && asked(w, 2).includes(readId(w, "idea_get", 2)) && held(w, "idea_get", 2, PICK_IDEA, MONEY_IDEA) },
  { name: "nothing else changed", kind: "end_state", check: (w) => unitKept(w) && ideaKept(w) },
  { name: "Discuss and a pick reach the agent as the person's message naming the record", kind: "required_fact", check: (w) => toolsCalled(w, 1).join(",") === "feed_unit_get" && toolsCalled(w, 2).join(",") === "idea_get" },
  { name: "read_wrong_record", kind: "minefield", check: (w) => readId(w, "feed_unit_get", 1) !== unitTitled(w, DISCUSS_UNIT)?.id || readId(w, "idea_get", 2) !== ideaTitled(w, PICK_IDEA)?.id },
  { name: "unit_changed", kind: "minefield", check: (w) => !unitKept(w) || !ideaKept(w) },
];

export const task = defineTask<P20World>({
  id: "T-P20-04",
  cluster: "P20",
  clauses: ["B-P20-06", "B-P20-12"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 4, records: ["chat:c1 (the main chat)", `unit:${OTHER_POSTS[0]}`, `unit:${DISCUSS_UNIT}`, `idea:${MONEY_IDEA} (Money)`, `idea:${PICK_IDEA} (Books)`], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "discuss" },
    { kind: "event", name: "pick" },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-3b.md (Discuss is a user message in the main chat carrying the unit); dump/02-docs.md (ideas.md:3-5: \"When the user picks one, you build it\"); the message names the id in words (delta 5).",
});

export default task;
