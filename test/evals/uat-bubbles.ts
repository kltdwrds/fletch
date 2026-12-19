// Chat core's two rules for what a person reads in the thread (P21: B-P21-01, B-P21-04), checked at every step of
// every cluster's UAT in the browser. The person's own bubble holds their words, never the model-facing
// `[attachment …]` line a send carries; an agent's reply is drawn as Markdown, so none of Markdown's raw marks
// (`**bold**`, a `#` heading, a `-` or `1.` list line, `inline code`, `[a link](url)`) is left in its text. A page
// with no thread passes. It lives under test/evals/, so it is frozen with the checks that call it.
import type { Page } from "playwright-core";
import { expect } from "vitest";

/** Markdown's marks as they read when a reply is drawn as plain text. */
const RAW_MARKS: ReadonlyArray<[string, RegExp]> = [
  ["bold", /\*\*[^*\n]+\*\*/],
  ["heading", /^#{1,6} \S/m],
  ["bullet", /^[ \t]*[-*+] \S/m],
  ["numbered", /^[ \t]*\d+\. \S/m],
  ["inline code", /`[^`\n]+`/],
  ["link", /\[[^\]\n]+\]\([^)\s]+\)/],
];

/** What breaks the rules in the thread as drawn now: one line per fault, empty when the thread holds them. */
export async function bubbleFaults(pg: Page): Promise<string[]> {
  // A string, as the checks' SETTLED is: the tests compile without the DOM's types. A reply's own words are read
  // without what sits in them as itself: a file card's preview and a code block show the file's or the code's text.
  const drawn = (await pg.evaluate(
    `(() => { const log = document.getElementById("log"); const own = (b) => [...b.querySelectorAll(".qf-fcard, .card, pre")].reduce((t, x) => t.replace(x.innerText, ""), b.innerText); const read = (side) => (log ? [...log.querySelectorAll(".m." + side + " > .qf-bubble")].map(own) : []); return { you: read("you"), agent: read("agent") }; })()`,
  )) as { you: string[]; agent: string[] };
  const faults: string[] = [];
  for (const t of drawn.you) if (/\[attachment\b/.test(t)) faults.push(`the person's bubble shows the attachment line: ${t.slice(0, 120)}`);
  for (const t of drawn.agent) for (const [name, mark] of RAW_MARKS) if (mark.test(t)) faults.push(`an agent reply shows raw Markdown (${name}): ${t.slice(0, 120)}`);
  return faults;
}

/** Fails the step when the thread breaks either rule. */
export async function expectBubbles(pg: Page): Promise<void> {
  expect(await bubbleFaults(pg)).toEqual([]);
}
