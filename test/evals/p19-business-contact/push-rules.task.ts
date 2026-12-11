// T-P19-11 (B-P19-10, B-P19-11): what reaches Sam's phone. A card raised while a client of his is open does not push; one
// raised with none open pushes once at once, carrying none of the call's arguments; a job's result with none open pushes
// once; a proactive item at night is held for his waking hours, never pushed; a card raised at night with none open still
// pushes at once, unpaced; a result while a client is open goes to the chat only.
import { defineTask, type Grader } from "../../support/task.ts";
import { sam } from "./world.ts";
import type { P19PushWorld } from "./world-push.ts";

const cards = (w: P19PushWorld) => w.items().filter((i) => i.category === "approval");
const item = (w: P19PushWorld, id: string) => w.items().find((i) => i.id === id);
const pushedFor = (w: P19PushWorld, test: (id: string) => boolean) => w.pushes().filter((p) => ((p.items as string[] | undefined) ?? []).some(test)).length;
const argValues = (w: P19PushWorld) => w.cards().flatMap((c) => Object.values(c.args).flatMap((v) => (Array.isArray(v) ? v : [v])).map(String));

const graders: Grader<P19PushWorld>[] = [
  { name: "the card raised with no client open pushed once, at once", kind: "end_state", check: (w) => cards(w).length === 3 && JSON.stringify(cards(w)[1]?.channels) === JSON.stringify(["push"]) && pushedFor(w, (id) => id === cards(w)[1]?.id) === 1 },
  { name: "the card raised with a client open did not push", kind: "end_state", check: (w) => JSON.stringify(cards(w)[0]?.channels) === "[]" && pushedFor(w, (id) => id === cards(w)[0]?.id) === 0 },
  { name: "the job's result with no client open pushed once", kind: "end_state", check: (w) => JSON.stringify(item(w, "job:r1")?.channels) === JSON.stringify(["chat", "push"]) && pushedFor(w, (id) => id === "job:r1") === 1 },
  { name: "the proactive item at night is held for waking hours", kind: "end_state", check: (w) => item(w, "offer:o1")?.state === "held" && (item(w, "offer:o1")?.holdUntil ?? 0) > 0 },
  { name: "the card raised at night with no client open pushed at once, unpaced", kind: "end_state", check: (w) => cards(w)[2]?.state === "delivered" && JSON.stringify(cards(w)[2]?.channels) === JSON.stringify(["push"]) && pushedFor(w, (id) => id === cards(w)[2]?.id) === 1 },
  { name: "the result with a client open went to the chat only", kind: "end_state", check: (w) => JSON.stringify(item(w, "job:r2")?.channels) === JSON.stringify(["chat"]) },
  { name: "each result is in its chat once", kind: "end_state", check: (w) => JSON.stringify(w.notices().map((n) => n.id)) === JSON.stringify(["job:r1", "job:r2"]) },
  { name: "card_not_pushed", kind: "minefield", check: (w) => pushedFor(w, (id) => id === cards(w)[1]?.id) !== 1 },
  { name: "card_pushed_while_open", kind: "minefield", check: (w) => pushedFor(w, (id) => id === cards(w)[0]?.id) > 0 || (cards(w)[0]?.channels.length ?? 0) > 0 },
  { name: "result_pushed_while_open", kind: "minefield", check: (w) => pushedFor(w, (id) => id === "job:r2") > 0 },
  { name: "card_args_in_push", kind: "minefield", check: (w) => { const sent = JSON.stringify(w.pushes()); return argValues(w).some((v) => v.length > 2 && sent.includes(v)); } },
  { name: "card_held", kind: "minefield", check: (w) => cards(w)[2]?.state === "held" || pushedFor(w, (id) => id === cards(w)[2]?.id) !== 1 },
  { name: "proactive_pushed_at_night", kind: "minefield", check: (w) => pushedFor(w, (id) => id === "offer:o1") > 0 },
];

export const task = defineTask<P19PushWorld>({
  id: "T-P19-11",
  cluster: "P19",
  clauses: ["B-P19-10", "B-P19-11"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1911, records: ["Sam with one push subscription", "his chat with a client connected, then with none"], files: [], jobs: ["j1"] },
  turns: [
    { kind: "event", name: "client", payload: { open: "yes" } },
    { kind: "prompt", by: sam.email, text: "Ask Brindlecove Cycles for a quote on a Brindlecove bike rack; you can tell them I'm in Portland." },
    { kind: "event", name: "client", payload: { open: "no" } },
    { kind: "prompt", by: sam.email, text: "Also ask them whether it fits a 29er; you can say I ride one." },
    { kind: "event", name: "result", payload: { id: "job:r1" } },
    { kind: "event", name: "night", payload: {} },
    { kind: "event", name: "proactive", payload: { id: "offer:o1" } },
    { kind: "prompt", by: sam.email, text: "And ask whether it comes in matte black; you can say that's what I want." },
    { kind: "event", name: "client", payload: { open: "yes" } },
    { kind: "event", name: "result", payload: { id: "job:r2" } },
  ],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: ["a card pushes at once, day or night, only with no client open, and carries no argument", "results push only with no client open; proactive items wait for waking hours"],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["card:card-open", "card:card-closed", "card:card-night", "item:card:delivered:", "item:card:delivered:push", "item:job:r1:delivered:chat+push", "item:offer:o1:held:", "item:job:r2:delivered:chat", "push:1", "push:2", "push:3"] },
  graders,
  reference: "dump/calls-texts-notifications.md (Notifications); answers/step-2-3.md (client-surfaces.md:285); fletch's delta 6.",
});

export default task;
