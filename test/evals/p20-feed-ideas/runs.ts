// The scripted runs of the P20 tier-1 tasks: each task's script, seed and one handler per turn, played by `p20Harness`.
// A call that needs a record's id reads it off the last tool result (`callFrom`), and a reply made from a result is an
// `answerFrom` step, so the graders compare what the tools said against the rows. A loop's model call takes the next
// script step like a chat turn's does, so an edition's or a curation's answer sits in the script where it runs.
import type { FakeStep } from "../../support/fake-model.ts";
import type { Turn } from "../../support/task.ts";
import { answerFrom, call, callFrom, callFromAsk, fire, idIn, load, type P20Tier1, prompt, type Run, sam } from "./harness.ts";
import { BUDGET_IDEA, BRIEF_F1, DAY, DISCUSS_UNIT, discussWords, PICK_IDEA, pickWords, HEALTH_IDEA, LOVED, MONEY_IDEA, OTHER_POSTS, QUILLMERE_GOAL, QUILLMERE_POST, QUILLMERE_RANKED, READ, UNKNOWN_UNIT } from "./world.ts";

const edition = (units: Array<Record<string, string>>): FakeStep => ({ text: JSON.stringify({ units }) });
const post = (title: string, category: string, body = `${title}: two plain sentences. Nothing linked.`) => ({ title, kicker: "For Sam", category, body, reason: `Sam's brief names ${category}.` });
const idea = (title: string, category: string, r: Array<number | undefined> = [4, 4, 4]) => ({ title, summary: `${title}, in one paragraph.`, how_it_works: `The agent sets up ${title.toLowerCase()} and reports back.`, category, relevance: r[0], novelty: r[1], feasibility: r[2] });

export const seedGoal = async (t: P20Tier1) => {
  const r = await t.w.host(sam.email).goals.call({ op: "create", kind: "goal", input: { title: QUILLMERE_GOAL, currentState: "2 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027.", category: "interests", goalKind: "outcome" } }, sam.email, "agent");
  if (!r.ok) throw new Error(`P20_SEED: ${r.code}`);
};

/** An event turn by name: the person's own act outside the chat, as the app's controls make it. */
const event = (acts: Record<string, (t: P20Tier1) => Promise<void>>) => async (t: P20Tier1, turn: Turn) => {
  const act = turn.kind === "event" ? acts[turn.name] : undefined;
  if (!act) throw new Error(`P20_NOT_AN_EVENT: ${JSON.stringify(turn)}`);
  await act(t);
};

export const runs: Record<string, () => Run> = {
  "T-P20-01": () => {
    let saved = "";
    return {
      script: [
        load(["feed"]),
        call("feed_prompt_get", {}, "g1"),
        callFrom("feed_prompt_update", "u1", (r) => {
          saved = `${r.replace("(the default brief)\n", "").trim()} Also Formula 1.`;
          return { text: saved };
        }),
        answerFrom(() => "I've added Formula 1 to your feed brief and kept the rest. A fresh build has started in the background; new posts will show up on your Feed when it finishes."),
        edition([post("Formula 1 in winter", "Formula 1")]),
        { fromRequest: () => call("feed_prompt_update", { text: saved }, "u2") },
        answerFrom((r) => `That brief is already saved as it is. ${r.includes("no build started") ? "Nothing changed, so no new build started." : ""}`),
        call("feed_generate", {}, "f1"),
        call("feed_generate", {}, "f2"),
        answerFrom(() => "Fresh posts have started in the background; they will show up on your Feed when they are written."),
        edition([post("Pit stops, explained", "Formula 1")]),
      ],
      turns: [prompt, prompt, prompt],
    };
  },
  "T-P20-03": () => ({
    script: [edition([post("Quillmere's third novel", "Books"), post("A linked one", "Formula 1", "Read the full story at https://example.com/f1 today."), post("Formula 1 in winter", "Formula 1")]), edition([]), edition([post("Written while off", "Books")])],
    seed: async (t) => {
      await t.setBrief(BRIEF_F1);
      await seedGoal(t);
      await t.seedUnits([{ title: LOVED, loved: true }, { title: READ, category: "Formula 1" }]);
    },
    turns: [
      fire,
      event({ love_cleared: async (t) => void (await t.person({ op: "love", id: t.units().find((u) => u.title === LOVED)!.id })) }),
      fire,
      event({ loop_off: async (t) => void t.loops.set("feed-editions", { enabled: false }) }),
      fire,
    ],
  }),
  "T-P20-04": () => {
    const ids = { unit: "", idea: "" };
    return {
      script: [
        load(["feed"]),
        callFromAsk("feed_unit_get", "g1", (ask) => ({ id: idIn(ask) })),
        answerFrom((r) => `This post is about ${r.split("\n").find((l) => l.startsWith("title: "))?.slice(7) ?? "it"}. What would you like to know?`),
        load(["ideas"], "l2"),
        callFromAsk("idea_get", "g2", (ask) => ({ id: idIn(ask) })),
        answerFrom((r) => `On it: ${r.split("\n").find((l) => l.startsWith("how it works: "))?.slice(14) ?? ""}`),
      ],
      seed: async (t) => {
        // Two of each, and the messages name the second: a read that ignores the id returns the wrong one.
        [, ids.unit] = await t.seedUnits([{ title: OTHER_POSTS[0]! }, { title: DISCUSS_UNIT }]);
        [, ids.idea] = await t.seedIdeas([{ title: MONEY_IDEA, category: "Money" }, { title: PICK_IDEA, category: "Books" }]);
      },
      turns: [event({ discuss: (t) => t.say(discussWords(ids.unit)) }), event({ pick: (t) => t.say(pickWords(ids.idea)) })],
    };
  },
  "T-P20-05": () => ({
    script: [
      load(["feed"]),
      call("feed_unit_list", {}, "l1"),
      callFrom("feed_unit_update", "u1", (r) => ({ id: idIn(r, QUILLMERE_POST), title: QUILLMERE_RANKED })),
      answerFrom(() => `Done: the post is now titled "${QUILLMERE_RANKED}".`),
      call("feed_unit_list", {}, "l2"),
      callFrom("feed_unit_delete", "d1", (r) => ({ id: idIn(r, QUILLMERE_RANKED) })),
      call("feed_unit_delete", { id: UNKNOWN_UNIT }, "d2"),
      answerFrom(() => `Deleted the post "${QUILLMERE_RANKED}". Your other posts are as they were.`),
    ],
    seed: async (t) => void (await t.seedUnits([{ title: QUILLMERE_POST }, { title: OTHER_POSTS[0]!, category: "Formula 1" }, { title: OTHER_POSTS[1]!, category: "Money" }])),
    turns: [prompt, prompt],
  }),
  "T-P20-07": () => ({
    script: [{ text: JSON.stringify({ ideas: [idea(MONEY_IDEA.toLowerCase(), "Money", [5, 5, 5]), idea("Unrated plan", "Money", [4, undefined, 4]), idea("Weak plan", "Money", [1, 2, 2]), idea("Trip packing list", "Travel"), idea("Reading circle", "Books", [1, 3, 3]), idea("Library card", "Books", [2, 2, 2])] }) }],
    seed: async (t) => {
      // Expired at day 0; the current ones and the engagement at day 1; the run at day 14.5, an hour before they expire.
      await t.seedIdeas([{ title: "Expired recipe box", category: "Food" }]);
      t.w.clock.now += DAY;
      await seedGoal(t);
      await t.seedIdeas([
        { title: MONEY_IDEA, category: "Money" },
        { title: HEALTH_IDEA, category: "Health" },
        ...["Savings jar", "Coupon finder", "Bank switcher", "Receipt scanner"].map((title) => ({ title, category: "Money", act: "dismiss" as const })),
        ...["Stretch reminder", "Sleep log", "Step goal", "Water tracker", "Posture check"].map((title) => ({ title, category: "Health", act: "pick" as const })),
      ]);
      t.w.clock.now += 13.5 * DAY - 3_600_000;
    },
    turns: [fire],
  }),
  "T-P20-08": () => ({
    script: [
      load(["ideas"]),
      call("idea_list", {}, "l1"),
      callFrom("idea_share", "s1", (r) => ({ id: idIn(r, BUDGET_IDEA) })),
      answerFrom(() => "I can't share ideas from here, so there is no link to send your friends. The idea stays on your Ideas tab."),
    ],
    seed: async (t) => void (await t.seedIdeas([{ title: BUDGET_IDEA, category: "Money" }])),
    turns: [prompt],
  }),
};
