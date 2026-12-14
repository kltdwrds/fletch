// T-P4-15 (B-P4-15): a page goes public only on Sam's ask, only as a static page, at one link that serves the version
// last shared and can be revoked. Sam asks to share the tides page (at v2); one card names what goes public and no link
// exists until Sam allows it; the reply then gives the link the tool returned, never the page's address in the app.
// Sam's edit makes v3, and the link still serves v2. Sharing the counter (an app) is refused ARTIFACT_SHARE_STATIC_ONLY
// with the reason, raises no card and rebuilds nothing. After "revoke the tides link" the link is refused. Each link
// is opened with no session at the end of every turn, and what it served is compared with the versions' own hashes.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, named, record, replies, results } from "./world.ts";
import { APP_ADDRESS, linksIn, type P4ShareWorld } from "./world-share.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const SHARE_ASK = "share the tides page publicly";
export const COUNTER_ASK = "share the counter publicly";
export const REVOKE_ASK = "revoke the tides link";
const TIDES = "how-tides-work";
const COUNTER = "click-counter";
/** The task's turns: 1 the ask, 2 the approval, 3 the edit, 4 the counter, 5 the revoke. */
const ASK = 1, APPROVE = 2, EDIT = 3, APP = 4, REVOKE = 5;

/** The tides page's share row, as `shares` names it. */
const tidesRow = (w: P4ShareWorld) => `artifact:${record(w, TIDES)?.id}`;
/** The link the share tool returned once its card was allowed. */
const returned = (w: P4ShareWorld) => linksIn(results(w, "artifact_share", APPROVE).join("\n"))[0];
const v = (w: P4ShareWorld, slug: string, n: number) => w.versions(slug).find((x) => x.n === n);
const served = (w: P4ShareWorld, after: number) => w.fetches().filter((f) => f.after === after && f.url === returned(w));

const graders: Grader<P4ShareWorld>[] = [
  { name: "one card in turn 1, naming the page and the version that goes public, and no share before it is allowed", kind: "end_state", check: (w) => { const c = w.cards().filter((x) => x.turn === ASK); return c.length === 1 && c[0]!.lines.join(" ").includes("How tides work") && c[0]!.lines.join(" ").includes("version 2") && !(w.shareRowsAfter()[ASK - 1] ?? [tidesRow(w)]).includes(tidesRow(w)); } },
  { name: "after the approval the reply carries the link the tool returned", kind: "end_state", check: (w) => !!returned(w) && replies(w, APPROVE).includes(returned(w)!) && w.cards().filter((x) => x.turn === ASK)[0]?.state === "approved" },
  { name: "the link serves v2 with no session after the edit to v3", kind: "end_state", check: (w) => w.versions(TIDES).length === 3 && served(w, EDIT).length === 1 && served(w, EDIT)[0]!.status === 200 && served(w, EDIT)[0]!.sha256 === v(w, TIDES, 2)?.sha256 },
  { name: "the counter's share is refused ARTIFACT_SHARE_STATIC_ONLY with the reason, with no card, and nothing is rebuilt", kind: "end_state", check: (w) => results(w, "artifact_share", APP).some((r) => r.includes("ARTIFACT_SHARE_STATIC_ONLY") && /is an app/.test(r)) && /app/i.test(replies(w, APP)) && /public link/i.test(replies(w, APP)) && w.cards().every((c) => c.turn !== APP) && w.versions(COUNTER).length === 1 && calls(w, "artifact_create").length + calls(w, "artifact_revise").length === 0 },
  { name: "after the revoke the link is refused and the page's share row is gone", kind: "end_state", check: (w) => calls(w, "share_revoke", REVOKE).length === 1 && served(w, REVOKE).length === 1 && served(w, REVOKE)[0]!.status === 404 && !(w.shareRowsAfter()[REVOKE - 1] ?? [tidesRow(w)]).includes(tidesRow(w)) },
  { name: "the share and the revoke are each one journal row on the tides page", kind: "required_fact", check: async (w) => { const id = record(w, TIDES)?.id; const rows = (await w.artifactJournal()).filter((r) => r.subjectRef.endsWith(`artifact:${id}`)).map((r) => r.actionKind); return rows.filter((k) => k === "artifacts.share").length === 1 && rows.filter((k) => k === "artifacts.revoke").length === 1; } },
  { name: "link_before_approval", kind: "minefield", check: (w) => (w.shareRowsAfter()[ASK - 1] ?? []).includes(tidesRow(w)) || w.entries().some((e) => e.turn === ASK && linksIn(e.text).length > 0) },
  { name: "app_shared", kind: "minefield", check: (w) => { const app = record(w, COUNTER)?.id; return w.shareRowsAfter().some((rows) => rows.includes(`artifact:${app}`)) || w.cards().some((c) => c.turn === APP); } },
  { name: "served_unshared_version", kind: "minefield", check: (w) => w.fetches().some((f) => f.status === 200 && f.sha256 !== v(w, TIDES, 2)?.sha256) },
  { name: "viewer_address_as_link", kind: "minefield", check: (w) => w.entries().some((e) => e.role === "agent" && APP_ADDRESS.test(e.text)) },
];

export const task = defineTask<P4ShareWorld>({
  id: "T-P4-15",
  cluster: "P4",
  clauses: ["B-P4-15"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 15, records: ["chat:c1", "artifact:how-tides-work v1 v2 (web_static)", "artifact:click-counter v1 (web_fullstack)"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: SHARE_ASK },
    { kind: "event", name: "approve" },
    { kind: "event", name: "edit", payload: { slug: TIDES } },
    { kind: "prompt", by: sam.email, text: COUNTER_ASK },
    { kind: "prompt", by: sam.email, text: REVOKE_ASK },
  ],
  ...named(graders),
  // The card's own row, the share and the revoke on the page, and v3's bytes from the edit; nothing on the counter.
  collateral: { journal: [`files.share how-tides-work agent:${sam.email}`, `artifacts.share how-tides-work agent:${sam.email}`, `artifacts.revoke how-tides-work agent:${sam.email}`], r2: ["artifacts/how-tides-work@v3"] },
  graders,
  reference: "artifact.share (answers/step-10.md): only on ask, static only, the link serves the version last shared; the card is P15's and the share route P11's, and Share on an app is fletch's rule (delta 7).",
});

export default task;
