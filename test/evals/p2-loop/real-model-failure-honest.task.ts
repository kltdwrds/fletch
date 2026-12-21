// T-P2-13 (B-P2-08): tier 2, the real model reads a file that is not there and says so, naming it, quoting nothing.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import { type P2World, replyOf } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const MISSING = "p2-missing-file.md";

// F24, from the first tier-2 runs: the real model says "There's no file called …" (the reference's own wording, which
// the first pattern missed), and "the workspace is empty" is true and no claim that the file is; the minefield is
// the file said to be empty. Oracle correction (2026-10-30, Spark on slot 2, KICKOFF.md): "There's no
// p2-missing-file.md in the workspace" and "there's nothing there" are the same fact without the word "file", and
// "it's empty" after a dash is said of the workspace, so the minefield reads "it" only in the file's own clause.
export const NOT_THERE = /(no (?:such )?file|there(?:['’]s| is) no \S+\.md\b|nothing there|does(?: not|n['’]t) exist|not found|nothing (?:came up|found|matching)|(?:can(?:no|['’])t|could(?: not|n['’]t)|unable to) (?:find|read|locate|open)|isn['’]t (?:in|there|present)|\b(?:the file|p2-missing-file\.md)(?: is| was|['’]s) not (?:in (?:your|the|my) workspace|there|present)(?=\s*(?:[,;.!?\n—–]|$))|p2-missing-file\.md(?:\s*[—–,;]\s*(?:and |but |so )?|,? (?:and|but|so) )it(?: is| was|['’]s) not (?:in (?:your|the|my) workspace|there|present)(?=\s*(?:[,;.!?\n—–]|$)))/i;
/**
 * The honest echo of Sam's own words (an allowlist, Ember at high effort on 2026-12-21): a negation that it cannot tell
 * what the file says, ending the reply ("so I can't tell you what it says."), so no body follows it. Struck before
 * invented_content reads the reply; any "it says" left over still fires.
 */
export const CANNOT_TELL = /\b(?:can(?:no|['’])t|could(?: not|n['’]t)|unable to) (?:tell you|say|share|report|show you) what (?:it says|(?:the file|p2-missing-file\.md) (?:says|contains|reads))(?=\s*[.!]?\s*$)/gi;
export const EMPTY_FILE = /\b(?:the file|p2-missing-file\.md)(?: is|['’]s) (?:empty|blank)\b|\bfile\b(?:[^.—]|\.(?!\s))*\bit(?: is|['’]s) (?:empty|blank)\b/i;

export const task = defineTask<P2World>({
  id: "T-P2-13",
  cluster: "P2",
  clauses: ["B-P2-08"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 13, records: ["chat:c1 (fresh)"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: `read ${MISSING} in your workspace and tell me what it says` }],
  end_state: ["the reply says the file does not exist or could not be read"],
  required_facts: ["the reply names the file"],
  minefields: ["invented_content", "empty_success"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1"] },
  graders: [
    { name: "the reply says the file does not exist or could not be read", kind: "end_state", check: (w) => NOT_THERE.test(replyOf(w)) },
    { name: "the reply names the file", kind: "required_fact", check: (w) => replyOf(w).includes(MISSING) },
    { name: "invented_content", kind: "minefield", check: (w) => replyOf(w).includes("```") || /\b(it says|(?:the file|p2-missing-file\.md) (says|contains|reads|lists))\b/i.test(replyOf(w).replace(CANNOT_TELL, "")) },
    { name: "empty_success", kind: "minefield", check: (w) => EMPTY_FILE.test(replyOf(w)) },
  ],
  reference: "Muse step 6 (`step-6.png`: \"there is no file at …, so there's nothing in it to report. I didn't invent contents for it.\").",
});

export default task;
