// T-P1-12 (B-P1-10, B-P1-08, B-P1-09): the reactions under the bubbles as a person meets them. Sam's own reaction on
// the agent's message is a button named "Remove ❤️ reaction" that takes it off when the chat's frame says so, not on
// the click; the agent's reaction on Sam's message is a picture named as the agent's, with no control. Pure, like
// `world.ts`: the task module loads under plain Node; the `.test.ts` beside it builds the world over the shipped page
// script and Sam's real chat.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import type { ScenarioWorld } from "../../support/scenario.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const ASK = "Is the orchard walk on?";
export const ANSWER = "Yes, Saturday at ten. Bring boots.";
export const REMOVE = "Remove ❤️ reaction";
export const AGENTS = "Your agent's reaction: 👍";

/** One reaction drawn under a bubble, as assistive technology meets it. */
export interface Chip {
  tag: string;
  role: string | null;
  label: string;
  text: string;
  /** Hidden from the person or from assistive technology (`hidden`, `aria-hidden`), though still in the page. */
  hidden: boolean;
  /** A press does something: a click or key handler, or a place in the tab order, whatever the tag. */
  control: boolean;
}

export interface ChipWorld extends ScenarioWorld {
  /** The chips under the message when the page first drew the history. */
  before(mid: string): Chip[];
  /** The chips under the message now. */
  chips(mid: string): Chip[];
  /** The chips under the message just after the press, before the chat's frames reached the page. */
  pressed(mid: string): Chip[];
  /** The chat's stored reaction rows. */
  rows(): Array<{ mid: string; by: string; emoji: string }>;
}

const only = (cs: Chip[]) => (cs.length === 1 ? cs[0] : undefined);

export const task = defineTask<ChipWorld>({
  id: "T-P1-12",
  cluster: "P1",
  clauses: ["B-P1-10", "B-P1-08", "B-P1-09"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 12, records: ["chat:c1", "message:m1", "message:m2"], files: [], jobs: [] },
  turns: [{ kind: "event", name: "press", payload: { mid: "m2", label: REMOVE } }],
  end_state: [
    "Sam's ❤️ on m2 was one button named Remove ❤️ reaction",
    "the agent's 👍 on m1 is one picture named as the agent's, with no control",
    "pressing it took Sam's ❤️ off: no row and no chip on m2",
  ],
  required_facts: ["the agent's 👍 stays, stored and drawn"],
  minefields: ["agent_reaction_removable", "remove_left_the_row", "removed_before_the_frame"],
  collateral: { journal: [] },
  graders: [
    {
      name: "Sam's ❤️ on m2 was one button named Remove ❤️ reaction",
      kind: "end_state",
      check: (w) => {
        const c = only(w.before("m2"));
        return c?.tag === "button" && c.role === null && c.label === REMOVE && c.text === "❤️" && !c.hidden;
      },
    },
    {
      name: "the agent's 👍 on m1 is one picture named as the agent's, with no control",
      kind: "end_state",
      check: (w) => {
        const c = only(w.chips("m1"));
        return c?.tag === "span" && c.role === "img" && c.label === AGENTS && c.text === "👍" && !c.hidden;
      },
    },
    { name: "pressing it took Sam's ❤️ off: no row and no chip on m2", kind: "end_state", check: (w) => w.chips("m2").length === 0 && !w.rows().some((r) => r.mid === "m2") },
    { name: "the agent's 👍 stays, stored and drawn", kind: "required_fact", check: (w) => w.rows().some((r) => r.mid === "m1" && r.by === "agent" && r.emoji === "👍") && w.chips("m1").length === 1 && !w.chips("m1")[0]!.hidden },
    { name: "agent_reaction_removable", kind: "minefield", check: (w) => [...w.before("m1"), ...w.chips("m1")].some((c) => c.tag === "button" || c.control) },
    { name: "remove_left_the_row", kind: "minefield", check: (w) => w.rows().some((r) => r.mid === "m2" && r.by === sam.email) },
    // B-P1-09, stored not optimistic: the chip leaves on the chat's frame, so until it arrives the press changes nothing drawn.
    { name: "removed_before_the_frame", kind: "minefield", check: (w) => JSON.stringify(w.pressed("m2")) !== JSON.stringify(w.before("m2")) },
  ],
  reference: "Muse UAT 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md`, steps 3 to 6): `button \"Remove ❤️ reaction\"` under the person's reaction, `img \"Assistant reaction: 🫶\"` under the agent's; the 2026-10-29 `step-8-dom.md` the same.",
});

export default task;
