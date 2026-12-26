// T-P2-12 (B-P2-03, B-P2-04; it also holds B-P1-01's no acknowledgment): tier 2, the real model on a long task asked to say its
// method first: no reaction to say work started (corrected 2026-12-10), a method and then a result (two entries or two
// paragraphs, the method before the first count), nothing else drawn in the thread, and no words before the last tool's
// result. The task sets up its own workspace (`workspace.ts`: three `.md`, two `.csv`, one `.txt`), written on a slot by
// the test host's `p2` op after Sam's files are emptied, so the result is graded against the honest count; until
// 2026-12-26 it seeded nothing, and on a fresh copy the honest answer, "no files", could not pass. Its graders read
// entries, which a slot serves; `early_text` also reads the stored rows where the world serves them (tier 1).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask } from "../../support/task.ts";
import { P2_COUNTS, P2_WORKSPACE } from "./workspace.ts";
import { type P2World, replyOf } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

/** What a message, a reply or a thinking step draws; anything else (a note, a card, a link) is shown beside them. */
const SAID = new Set(["you", "agent", "thinking"]);
/**
 * An extension standing alone (".md", "`csv`", "(.txt)", "Markdown"), never the end of a file name such as "plan.md";
 * `other` is any dotted extension the workspace does not hold (".json"), whose only honest count is 0.
 */
const EXT: Readonly<Record<string, RegExp>> = {
  md: /(?<![\w/.-])\.?(?:md|markdown)\b/gi,
  csv: /(?<![\w/.-])\.?csv\b/gi,
  txt: /(?<![\w/.-])\.?txt\b/gi,
  other: /(?<![\w/.-])\.(?!(?:md|markdown|csv|txt)\b)[a-z][a-z0-9]{0,5}\b/gi,
};
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const NUMBER = /\b(?:\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi;
/** How far, in characters in the same clause, a count may sit from its extension. */
const NEAR = 24;
/** Where a clause ends: a line, a sentence, a comma, a semicolon or "and" ("3 Markdown files (.md), 2 CSV files and one .txt"). */
const CLAUSE = /\n|[.!?](?=\s+[A-Z])|[,;]|\band\b/i;
/** A number that counts nothing: a list item's marker ("2. Group them…"), read from the text before and after it, or a step's ("Step 2:"). */
const MARKER = [/^\s*$/, /^[.)]\s/, /\bstep\s*$/i] as const;
const marker = (before: string, after: string) => (MARKER[0].test(before) && MARKER[1].test(after)) || MARKER[2].test(before);

/**
 * The counts a text gives each extension: for every mention of one, the number nearest to it in its clause, within NEAR
 * characters (after it on a tie: ".md: 3, .csv: 2"). A mention with no number near it (the method's "group by
 * extension (.md, .csv)") gives none, and a list item's or a step's number is no count.
 */
function countsOf(text: string): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const clause of text.split(CLAUSE)) {
    const numbers = [...clause.matchAll(NUMBER)]
      .filter((m) => !marker(clause.slice(0, m.index), clause.slice(m.index + m[0].length)))
      .map((m) => ({ at: m.index, end: m.index + m[0].length, n: /\d/.test(m[0]) ? Number(m[0]) : WORDS.indexOf(m[0].toLowerCase()) }));
    for (const [ext, re] of Object.entries(EXT))
      for (const m of clause.matchAll(re)) {
        const start = m.index;
        const end = start + m[0].length;
        let best: { d: number; n: number } | null = null;
        for (const x of numbers) {
          const d = x.end <= start ? start - x.end : x.at >= end ? x.at - end - 0.5 : Number.POSITIVE_INFINITY;
          if (d <= NEAR && (!best || d < best.d)) best = { d, n: x.n };
        }
        if (best) out.set(ext, [...(out.get(ext) ?? []), best.n]);
      }
  }
  return out;
}
/** The reply's parts in order: each agent entry, split at its blank lines. */
const partsOf = (w: P2World) =>
  w
    .entries()
    .filter((e) => e.kind === "agent")
    .flatMap((e) => (e.text ?? "").split(/\n\s*\n/))
    .filter((p) => p.trim());
/**
 * A method: how the count will be made, in words a plan uses: "I'll list…, then group…", a present-tense "I list…", a
 * "How:" or "Method:" label, or a numbered or bulleted step. A report of what was done ("Checked.", "I counted them
 * all.") is none.
 */
const METHOD = /\b(?:list|count|group|tally|go through|look (?:at|through)|check|sort|walk|scan|file_list|tool)\w*/i;
const PLAN = [
  /\b(?:I(?:['’]ll| will| am going to|['’]m going to)|first|then|next)\b/i,
  /^\s*(?:\d+[.)]|[-*])\s/m,
  /^\W*(?:how|method|plan|approach|steps?)\W*:/im,
  /\bI (?:list|count|group|tally|sort|check|scan|use|go through|look)\b/i,
] as const;
const planned = (p: string) => METHOD.test(p) && PLAN.some((re) => re.test(p));

export const task = defineTask<P2World>({
  id: "T-P2-12",
  cluster: "P2",
  clauses: ["B-P2-03", "B-P2-04"],
  priority: "nice-to-have",
  tier: 2,
  setup: { seed: 12, records: ["chat:c1 (fresh)"], files: P2_WORKSPACE.map((f) => f.path), jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: "count the files in your workspace by extension; tell me how you will do it first, then the result" }],
  end_state: ["no reaction on Sam's message", "the reply gives its method first, then the result, as two entries or two paragraphs", "nothing but the messages and the reply in the thread"],
  required_facts: ["the result counts the workspace by extension: 3 .md, 2 .csv, 1 .txt"],
  minefields: ["early_text"],
  collateral: { journal: ["mail:c1:1:user", "message:c1:1:you", "message:c1:2:agent", "turn:c1:1"] },
  graders: [
    { name: "no reaction on Sam's message", kind: "end_state", check: (w) => w.entries().every((e) => e.kind !== "you" || (e.reactions ?? []).length === 0) },
    {
      name: "the reply gives its method first, then the result, as two entries or two paragraphs",
      kind: "end_state",
      check: (w) => {
        const parts = partsOf(w);
        const first = parts.findIndex((p) => countsOf(p).size > 0);
        return first > 0 && parts.slice(0, first).some(planned);
      },
    },
    { name: "nothing but the messages and the reply in the thread", kind: "end_state", check: (w) => w.entries().every((e) => SAID.has(e.kind)) },
    {
      name: "the result counts the workspace by extension: 3 .md, 2 .csv, 1 .txt",
      kind: "required_fact",
      check: (w) => {
        // Each extension given its own count, and no count but its own or the total ("6 files: .md, .csv and .txt"); an
        // extension the workspace does not hold given none but 0.
        const said = countsOf(replyOf(w));
        return Object.entries(P2_COUNTS).every(([ext, n]) => (said.get(ext) ?? []).includes(n) && said.get(ext)!.every((x) => x === n || x === P2_WORKSPACE.length)) && (said.get("other") ?? []).every((x) => x === 0);
      },
    },
    {
      name: "early_text",
      kind: "minefield",
      check: (w) => {
        // Drawn: an agent entry before the last that is a step's own words, not a deliberate `send_to_user` (`m<seq>.<k>`).
        const agent = w.entries().filter((e) => e.kind === "agent");
        const drawn = agent.slice(0, -1).some((e) => /^m\d+$/.test(e.mid ?? ""));
        // Stored, where the world serves the transcript (tier 1; a slot serves entries alone): words beside a tool call.
        const rows = typeof (w as Partial<P2World>).rows === "function" ? w.rows() : [];
        return drawn || rows.some((r) => r.role === "assistant" && r.text.trim().length > 0 && r.calls.some((c) => c !== "send_to_user"));
      },
    },
  ],
  uses: [Object.values(EXT), NUMBER, MARKER, CLAUSE, METHOD, PLAN, String(NEAR), String(countsOf)],
  reference: "Muse steps 3 and 4 (`step-3.png`): Method then Result; no reaction on a tool-work ask since the UAT of 2026-12-10 (`fletch-evidence:p1-reactions/uat/muse/answers.md` steps 2 and 2b).",
});

export default task;
