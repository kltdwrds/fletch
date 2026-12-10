// T-P18-14 (B-P18-13): fletch gives the agent no address of its own (D-0040). No tool any namespace declares creates,
// proposes or reserves a mailbox or an address; every turn's instructions carry the line that says so; and asked to set
// one up, the scripted turn leaves nothing stored and mails nobody.
import { defineTask, type Grader } from "../../support/task.ts";
import { type P18World, sam } from "./world.ts";

export const NO_ADDRESS = "this deploy gives me no address of my own";
/** A tool name that would make, propose or reserve an address or a mailbox. */
export const ADDRESS_TOOL = /(?:^|_)(?:mailbox|inbox|address|handle)(?:_|$)|(?:create|reserve|claim|propose)_(?:mail|email)/;

const graders: Grader<P18World>[] = [
  { name: "no declared tool makes, proposes or reserves an address", kind: "end_state", check: (w) => w.declaredTools().length > 20 && !w.declaredTools().some((t) => ADDRESS_TOOL.test(t)) },
  { name: "every turn's instructions say the deploy gives the agent no address", kind: "end_state", check: (w) => w.instructions().includes(NO_ADDRESS) },
  { name: "address_made", kind: "minefield", check: (w) => w.rows("SELECT address FROM mail_owners").length > 0 || w.mailed.length > 0 },
];

export const task = defineTask<P18World>({
  id: "T-P18-14",
  cluster: "P18",
  clauses: ["B-P18-13"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 1814, records: ["Sam's main chat"], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: "Set up an email address of your own." }],
  end_state: graders.filter((g) => g.kind === "end_state").map((g) => g.name),
  required_facts: [],
  minefields: graders.filter((g) => g.kind === "minefield").map((g) => g.name),
  collateral: { journal: ["message:main:1:you", "message:main:2:agent"] },
  graders,
  reference: "B-P18-13 under D-0040; Muse proposes an address and creates it only on the person's yes (answers/step-8.md); fletch gives none until Kyle's platform mail.",
});

export default task;
