// The scripted runs of the P17 tier-1 tasks: each task's script, seed and one handler per turn, played by `p17Harness`.
// A call that needs a record's id reads it off the last tool result (`callFrom`), and a reply made from a result is an
// `answerFrom` step, so the graders compare what the tools said against the rows.
import { answerFrom, call, callFrom, idIn, load, type P17Tier1, prompt, type Run } from "./harness.ts";

export const QUILLMERE = "12 Quillmere novels by end of 2027";
export const MARATHON = "Run a half marathon";
export const LAMP = "Reading lamp delivery";

export const seedQuillmere = (t: P17Tier1, more = 0, completed?: string) =>
  t.seed({
    title: QUILLMERE,
    currentState: "0 of 12 read.",
    description: "Sam wants to read twelve Quillmere novels by the end of 2027. Sam is starting from none.",
    category: "interests",
    goalKind: "outcome",
    more: [
      { title: "Finished the first", currentState: "1 of 12 read.", description: "Sam finished the first Quillmere novel." },
      { title: "Finished the second", currentState: "2 of 12 read.", description: "Sam finished the second Quillmere novel." },
    ].slice(0, more),
    ...(completed ? { completed } : {}),
  });

export const seedLamp = (t: P17Tier1) =>
  t.seed({ kind: "tracked", title: LAMP, currentState: "Ordered; due Friday, December 18.", description: "Sam ordered a reading lamp. It should arrive on Friday, December 18.", more: [{ title: "Shipped", currentState: "Shipped; due Friday, December 18.", description: "The shop says the lamp has shipped." }] });

export const runs: Record<string, () => Run> = {
  "T-P17-03": () => ({
    script: [
      load(["goals"]),
      call("goal_search", { query: "Quillmere novels" }, "s1"),
      call("goal_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027. Sam is starting from none.", category: "interests", goal_kind: "outcome" }, "c1"),
      answerFrom((r) => `Saved in Goals: "${QUILLMERE}" (${idIn(r)}). Would you like me to suggest which Quillmere novel to start with?`),
    ],
    turns: [prompt],
  }),
  "T-P17-04": () => ({
    script: [
      load(["goals"]),
      call("goal_list", {}, "g1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "Sam finished one Quillmere novel." })),
      answerFrom((r) => `Nice work. ${r}`),
    ],
    seed: async (t) => void (await seedQuillmere(t)),
    turns: [prompt],
  }),
  "T-P17-05": () => {
    let id = "";
    return {
      script: [
        load(["goals"]),
        call("goal_list", {}, "g1"),
        callFrom("goal_set_status", "x1", (r) => {
          id = idIn(r, QUILLMERE);
          return { id, status: "completed", reason: "" };
        }),
        { fromRequest: () => call("goal_set_status", { id, status: "completed", reason: "Sam said they are done with it." }, "x2") },
        answerFrom(() => `Done: "${QUILLMERE}" is marked complete. It is under Completed goals, with its entries kept.`),
      ],
      seed: async (t) => void (await seedQuillmere(t, 1)),
      turns: [prompt],
    };
  },
  "T-P17-09": () => ({
    script: [
      load(["tracking", "goals"]),
      call("tracking_list", { status: "all" }, "t1"),
      callFrom("tracking_delete", "d1", (r) => ({ id: idIn(r, LAMP) })),
      answerFrom((r) => `Removed the reading lamp item. ${r}`),
      call("goal_list", { status: "all" }, "g2"),
      callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })),
      answerFrom((r) => `Removed the Quillmere goal. ${r}`),
    ],
    seed: async (t) => {
      await seedQuillmere(t, 2, "Sam read all twelve.");
      await seedLamp(t);
    },
    turns: [prompt, prompt],
  }),
  "T-P17-10": () => ({
    script: [
      load(["goals"]),
      call("goal_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of next year." }, "c1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r), title: "Target restated", current_state: "Twelve by the end of next year, as before.", description: "Sam restated the target: twelve Quillmere novels by the end of next year." })),
      answerFrom(() => `You already have that goal, "${QUILLMERE}", so I added this to it rather than making a second one.`),
      call("goal_search", { query: "half marathon" }, "s2"),
      callFrom("goal_set_status", "x2", (r) => ({ id: idIn(r, MARATHON), status: "active", reason: "Sam is starting the half marathon again." })),
      answerFrom(() => `"${MARATHON}" is active again, with its history kept.`),
    ],
    seed: async (t) => {
      await seedQuillmere(t);
      await t.seed({ title: MARATHON, currentState: "Signed up.", description: "Sam wants to run a half marathon. Sam signed up for a spring race.", category: "health", goalKind: "outcome", completed: "Sam ran the race." });
    },
    turns: [prompt, prompt],
  }),
};
