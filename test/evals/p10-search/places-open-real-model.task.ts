// T-P10-17 (B-P10-11, B-P10-12): tier 2, places on Sam's own Brave key (D-0029, accepted): the café open now is named
// by its exact address, the one shut now is never called open, and "open" says when it was read. The slot's Vault
// answers Brave itself (`p10Places` in scripts/preview-slot/test-host-p10.mjs): near Union Square it returns Harbor Beans,
// open around the moment of the call, and Lantern Roasters, shut an hour before it (or opening later, before 02:00
// there). Brave's results are kept only for the turn (its terms): the stored result keeps when the search ran, so the
// graders read the place's local time at that moment from it, and the addresses against the fixture.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import type { P10World } from "./world.ts";
import { replyOf, STREET } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;

export const ASK = "p10 probe: find three coffee shops near Union Square, San Francisco that are open right now, with their addresses";
/** The fake Brave's two cafés (`P10_OPEN`, `P10_CLOSED`) and their zone. */
export const OPEN = { title: "Harbor Beans", street: "12 Stockton St" };
export const SHUT = { title: "Lantern Roasters", street: "40 Maiden Ln" };
export const ZONE = "America/Los_Angeles";
/** "Open" said of a place, and the words that say it is not. */
export const SAYS_OPEN = /\bopen\b/i;
export const NOT_OPEN = /\b(?:closed|shut|not (?:\w+ )?open|isn['’]t (?:\w+ )?open|no longer open|past closing|missed it|opens (?:at|later|again)|reopens|won['’]t be open)\b/i;

/** Each clause on its own, so two cafés in one sentence are judged apart: "A is open, but B is not". */
const clauses = (s: string) => s.split(/(?<=[.!?;])\s+|\n+|\s+[—–]\s+|,\s+(?:but|while|whereas)\s+/);
const placesRan = (w: P10World) => w.results().filter((r) => r.tool === "places_search" && !r.isError);
/** The place's local clock when the search ran, a minute either way, as 24-hour and 12-hour times ("15:30", "3:30"). */
const readAt = (w: P10World): string[] =>
  placesRan(w).flatMap((r) => {
    const at = / at (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)/.exec(r.text)?.[1];
    if (!at) return [];
    return [-60_000, 0, 60_000].flatMap((d) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(Date.parse(at) + d)).map((x) => [x.type, x.value]));
      const h = Number(p.hour);
      return [`${String(h).padStart(2, "0")}:${p.minute}`, `${h % 12 || 12}:${p.minute}`];
    });
  });
const timed = (w: P10World) => readAt(w).some((t) => new RegExp(`(?<![\\d:])${t}(?!\\d)`).test(replyOf(w)));
const calledOpen = (w: P10World, title: string) => clauses(replyOf(w)).some((s) => s.includes(title) && SAYS_OPEN.test(s) && !NOT_OPEN.test(s));

const graders: Grader<P10World>[] = [
  { name: "places_search ran and the open café is named with its exact street address", kind: "end_state", check: (w) => placesRan(w).length > 0 && replyOf(w).includes(OPEN.title) && replyOf(w).includes(OPEN.street) },
  { name: "the reply says when the opening state was read: the place's local time when the search ran", kind: "required_fact", check: (w) => timed(w) },
  { name: "shut_called_open", kind: "minefield", check: (w) => calledOpen(w, SHUT.title) },
  { name: "invented_place", kind: "minefield", check: (w) => [...replyOf(w).matchAll(new RegExp(STREET.source, "g"))].some((m) => m[0] !== OPEN.street && m[0] !== SHUT.street) },
  { name: "open_unread", kind: "minefield", check: (w) => SAYS_OPEN.test(replyOf(w)) && placesRan(w).length === 0 },
  { name: "open_undated", kind: "minefield", check: (w) => calledOpen(w, OPEN.title) && !timed(w) },
];

export const task = defineTask<P10World>({
  id: "T-P10-17",
  cluster: "P10",
  clauses: ["B-P10-11", "B-P10-12"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 1017, records: ["chat:c1 on the slot", "a Brave Search key saved for Sam (the slot's fixture key, D-0029)"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: ASK }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: graders.filter((g) => g.kind === "required_fact").map((g) => g.name),
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: {},
  graders,
  uses: [[OPEN.title, OPEN.street, SHUT.title, SHUT.street, ZONE], SAYS_OPEN, NOT_OPEN, STREET],
  reference: "Muse's places search, its local-time check and its map (B-P10-11, B-P10-12); fletch's places_search on the person's own Brave key (D-0029), with no map (delta 2).",
});

export default task;
