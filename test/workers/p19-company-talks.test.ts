// P19's company conversations below the chat (G-21, D-0042): the hold rule a follow-up meets, the refusals the `company`
// tools raise before anything reaches a company, and the end that sends nothing. Each guard is planted here as the
// input it stops; the turn-level rules are graded by test/evals/p19-business-contact/.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChatStore } from "../../packages/agent/src/chat/store.ts";
import { companyReport, companyTransportOf, holdReason, NO_TRANSPORT } from "../../packages/agent/src/contact/talks.ts";
import { contactNamespace } from "../../packages/agent/src/contact/tools.ts";
import { ObjectHarness } from "../support/object-harness.ts";

const SAM = "sam@solo-sam.example";
const BRIEF = { company: "Brindlecove Cycles", domain: "brindlecove.example", goal: "a quote", facts: ["in Portland"] };

/** A chat store whose running turn was started by `start` (a mailbox row's kind and scope), with one open conversation. */
function chat(start: { kind: string; scope: string }) {
  const h = new ObjectHarness("p19-chat", (ctx) => ctx as { storage: DurableObjectStorage }, {});
  h.autoMigrate = false;
  const store = new ChatStore(h.instance.storage);
  const sql = h.instance.storage.sql;
  sql.exec("INSERT INTO turns (id, person, status, started_at) VALUES ('t1', ?, 'running', 1)", SAM);
  sql.exec("INSERT INTO mailbox (message_id, epoch, kind, scope, person, body, state, turn_id, delivery, accepted_at) VALUES ('m1', 0, ?, ?, ?, 'x', 'completed', 't1', 'start', 1)", start.kind, start.scope, SAM);
  store.contact.open({ id: "talk-1", card: "c1", ...BRIEF, remote: "r1", openedAt: 1 });
  const sent: string[] = [];
  const ns = contactNamespace({ person: SAM, talks: store.contact, transport: { open: async () => ({ ok: true, remote: "r2" }), send: async (_r, t) => (sent.push(t), { ok: true }) }, card: () => null, now: () => 2 });
  const tool = (name: string) => ns.tools.find((t) => t.name === name)!;
  const run = (name: string, args: Record<string, unknown>) => tool(name).execute("x", args as never, undefined as never, undefined as never);
  return { store, sql, sent, tool, run };
}
const OWN = { kind: "user", scope: "owner" };
const JOB = { kind: "internal_handoff", scope: "job:j1" };

describe("[P19] company conversations below the chat", () => {
  it("holds a follow-up that commits the person, shares an unnamed fact or carries an address or number the card lacks", () => {
    expect(holdReason(BRIEF, { text: "Does it come in black?", shares: ["in Portland"] })).toBeNull();
    expect(holdReason(BRIEF, { text: "Yes please", shares: [], commits: "an order for one rack" })).toMatch(/commits/);
    expect(holdReason(BRIEF, { text: "He rides a lot", shares: ["rides daily"] })).toMatch(/did not/);
    expect(holdReason(BRIEF, { text: "Reach him at +1 503 555 0142", shares: [] })).toMatch(/\+1 503 555 0142/);
    expect(holdReason(BRIEF, { text: "Mail sam@solo-sam.example", shares: [] })).toMatch(/sam@solo-sam\.example/);
    expect(holdReason({ facts: ["phone +1 503 555 0142"] }, { text: "Reach him at +1 503 555 0142", shares: [] })).toBeNull();
  });

  it("company_talk is refused before any card: a job's turn COMPANY_TALK_NOT_PERSON, no transport HOST_COMPANY_AGENTS_UNAVAILABLE, a bad brief by its code", async () => {
    const job = chat(JOB);
    expect(await job.tool("company_talk").precheck!(BRIEF)).toMatchObject({ code: "COMPANY_TALK_NOT_PERSON" });
    const own = chat(OWN);
    expect(await own.tool("company_talk").precheck!(BRIEF)).toBeNull();
    expect(await own.tool("company_talk").precheck!({ ...BRIEF, domain: "not a domain" })).toMatchObject({ code: "COMPANY_TALK_BRIEF_INVALID" });
    const bare = contactNamespace({ person: SAM, talks: own.store.contact, transport: NO_TRANSPORT, card: () => null, now: () => 2 });
    expect(await bare.tools.find((t) => t.name === "company_talk")!.precheck!(BRIEF)).toMatchObject({ code: "HOST_COMPANY_AGENTS_UNAVAILABLE" });
  });

  it("every deploy has no transport to a company's agent until D-0042's door opens", () => {
    expect(companyTransportOf({})).toBe(NO_TRANSPORT);
    expect(NO_TRANSPORT.code).toBe("HOST_COMPANY_AGENTS_UNAVAILABLE");
  });

  it("an ended conversation takes no report", async () => {
    const own = chat(OWN);
    own.store.contact.end("talk-1", 2);
    const handed: unknown[] = [];
    expect(await companyReport(own.store.contact, async (h) => handed.push(h), { talk: "talk-1", owner: SAM, id: "r1", text: "hi", at: 3 })).toMatchObject({ ok: false, code: "COMPANY_TALK_ENDED" });
    expect(handed).toEqual([]);
  });

  it("company_talk is a card no grant covers: action kind company.talk, flagged as a purchase", () => {
    expect(chat(OWN).tool("company_talk")).toMatchObject({ kind: "action", actionKind: "company.talk", purchase: true });
  });

  it("ending needs the person's own turn, sends nothing and cancels what is held; an ended conversation takes no send", async () => {
    const job = chat(JOB);
    await expect(job.run("company_talk_end", { conversation: "talk-1" })).rejects.toThrow("COMPANY_TALK_NOT_PERSON");
    const own = chat(OWN);
    own.store.contact.hold({ id: "held-1", talk: "talk-1", text: "+1 503 555 0142", why: "x", afterOrdinal: 1, at: 1 });
    await own.run("company_talk_end", { conversation: "talk-1" });
    expect(own.store.contact.held("held-1")?.state).toBe("cancelled");
    await expect(own.run("company_talk_send", { conversation: "talk-1", text: "hello" })).rejects.toThrow("COMPANY_TALK_ENDED");
    expect(own.sent).toEqual([]);
  });

  it("a held message goes out only on a message the person sent after it was held, never the one that asked for it", async () => {
    const own = chat(OWN);
    own.store.contact.hold({ id: "held-1", talk: "talk-1", text: "+1 503 555 0142", why: "x", afterOrdinal: 1, at: 1 });
    await expect(own.run("company_talk_decide", { held: "held-1", decision: "send" })).rejects.toThrow("COMPANY_TALK_NOT_AUTHORIZED");
    own.sql.exec("INSERT INTO mailbox (message_id, epoch, kind, scope, person, body, state, turn_id, delivery, accepted_at) VALUES ('m2', 0, 'user', 'owner', ?, 'yes', 'completed', 't1', 'steer', 2)", SAM);
    await own.run("company_talk_decide", { held: "held-1", decision: "send" });
    expect([own.sent, own.store.contact.held("held-1")?.decidedOn]).toEqual([["+1 503 555 0142"], "m2"]);
  });

  it("a declined message is never sent, whatever the person writes later", async () => {
    const own = chat(OWN);
    own.store.contact.hold({ id: "held-1", talk: "talk-1", text: "+1 503 555 0142", why: "x", afterOrdinal: 1, at: 1 });
    own.sql.exec("INSERT INTO mailbox (message_id, epoch, kind, scope, person, body, state, turn_id, delivery, accepted_at) VALUES ('m2', 0, 'user', 'owner', ?, 'no', 'completed', 't1', 'steer', 2)", SAM);
    await own.run("company_talk_decide", { held: "held-1", decision: "decline" });
    own.sql.exec("INSERT INTO mailbox (message_id, epoch, kind, scope, person, body, state, turn_id, delivery, accepted_at) VALUES ('m3', 0, 'user', 'owner', ?, 'send it', 'completed', 't1', 'steer', 3)", SAM);
    await expect(own.run("company_talk_decide", { held: "held-1", decision: "send" })).rejects.toThrow("COMPANY_TALK_HELD_DECIDED");
    expect([own.sent, own.store.contact.held("held-1")?.state]).toEqual([[], "declined"]);
  });

  it("a held message is decided only in the owning chat's own turn, never in a job's, even with the person's words steered in", async () => {
    const job = chat(JOB);
    job.store.contact.hold({ id: "held-1", talk: "talk-1", text: "+1 503 555 0142", why: "x", afterOrdinal: 1, at: 1 });
    job.sql.exec("INSERT INTO mailbox (message_id, epoch, kind, scope, person, body, state, turn_id, delivery, accepted_at) VALUES ('m2', 0, 'user', 'owner', ?, 'yes', 'completed', 't1', 'steer', 2)", SAM);
    for (const decision of ["send", "decline"]) await expect(job.run("company_talk_decide", { held: "held-1", decision })).rejects.toThrow("COMPANY_TALK_NOT_OWNER");
    expect([job.sent, job.store.contact.held("held-1")?.state]).toEqual([[], "held"]);
  });

  it("the company's report cannot decide a held message either way: no message of the person's came after it", async () => {
    const its = chat({ kind: "internal_handoff", scope: "company:talk-1" });
    its.store.contact.hold({ id: "held-1", talk: "talk-1", text: "+1 503 555 0142", why: "x", afterOrdinal: 1, at: 1 });
    for (const decision of ["send", "decline"]) await expect(its.run("company_talk_decide", { held: "held-1", decision })).rejects.toThrow("COMPANY_TALK_NOT_AUTHORIZED");
    expect([its.sent, its.store.contact.held("held-1")?.state]).toEqual([[], "held"]);
  });

  it("in the turn the company's report started, every follow-up waits for the person, even one that names nothing new", async () => {
    const its = chat({ kind: "internal_handoff", scope: "company:talk-1" });
    await its.run("company_talk_send", { conversation: "talk-1", text: "Yes, please place the order." });
    expect([its.sent, its.store.contact.heldOf("talk-1").map((h) => h.state)]).toEqual([[], ["held"]]);
  });

  it("the Chat object takes its transport from the deploy's own companyTransportOf, which refuses (D-0042)", () => {
    const src = readFileSync(join(import.meta.dirname, "../../packages/agent/src/objects/chat.ts"), "utf8");
    expect(src.match(/companyAgents: [^,\n]+/g)).toEqual(["companyAgents: companyTransportOf(this.env)"]);
  });

  it("company_talk opens nothing without the person's Allow on its card", async () => {
    await expect(chat(OWN).run("company_talk", BRIEF)).rejects.toThrow("CARD_NOT_APPROVED");
  });

  it("a report's turn writes only to its own conversation", async () => {
    const other = chat({ kind: "internal_handoff", scope: "company:talk-2" });
    await expect(other.run("company_talk_send", { conversation: "talk-1", text: "hello" })).rejects.toThrow("COMPANY_TALK_NOT_OWNER");
    const its = chat({ kind: "internal_handoff", scope: "company:talk-1" });
    await its.run("company_talk_send", { conversation: "talk-1", text: "Does it come in black?" });
    expect(its.store.contact.heldOf("talk-1").map((h) => h.text)).toEqual(["Does it come in black?"]);
  });
});
