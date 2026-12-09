// P4's builds (delta 2) on the production path: `PersonBuilds` over a Person's migrated storage, the real record, and a
// real chat that receives each build's end. The builder is the test's, stepped by hand: nothing runs on the turn. Each
// guard is planted: a card only from a verified result, none on a failure; a stop's late result discarded; a steer that
// reaches the running builder and one refused with no build; a change of kind refused; an app refused by its host code;
// a build cut off; a question that wakes the agent. The production builder's parse and check are held by plain input.
import { describe, expect, it } from "vitest";
import { parseBuilderAnswer, verifyPage } from "../../packages/agent/src/artifacts/builder.ts";
import type { BuildInput, BuildOutcome } from "../../packages/agent/src/artifacts/builds.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");
const PAGE = new TextEncoder().encode("<!doctype html><html><body><h1>Tides</h1></body></html>");
const verified: BuildOutcome = { status: "verified", bytes: PAGE, mediaType: "text/html" };

/** A builder the test ends by hand, keeping every input it was given. */
function heldBuilder() {
  const seen: BuildInput[] = [];
  let finish: (o: BuildOutcome) => void = () => {};
  const builder = (i: BuildInput) => {
    seen.push(i);
    i.phase("writing the page");
    return new Promise<BuildOutcome>((r) => {
      finish = r;
    });
  };
  return { seen, builder, finish: (o: BuildOutcome) => finish(o) };
}

async function world() {
  const w = authorityWorld({ stores: true, artifacts: true, seed: [sam] });
  const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
  const b = w.host(sam.email).builds;
  const create = (name = "How tides work", kind = "web_static") => b.call({ op: "create", name, kind, request: "p4 test: a page on tides", chatId }, sam.email, "agent");
  const chat = () => w.chats.harness(chatId).instance;
  return { w, b, chatId, create, chat, armed: () => w.buildPort.armed };
}

describe("[P4] builds run off the turn (delta 2)", () => {
  it("starts a build with no version and no card; a verified result saves v1 and posts the card in a later message", async () => {
    const { w, b, create, chat, armed } = await world();
    w.buildPort.builder = async () => verified;
    const r = await create();
    expect(r).toMatchObject({ ok: true, record: { slug: "how-tides-work", liveVersion: null }, build: { state: "running" } });
    expect(chat().linksFor(sam.email)).toEqual([]);
    await b.step(armed()[0] as string);
    const s = await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    expect(s).toMatchObject({ ok: true, status: { liveVersion: 1, build: { state: "verified" } } });
    expect(chat().linksFor(sam.email)).toEqual([{ id: `artifact:${armed()[0]}`, kind: "artifact", title: "How tides work", text: "How tides work, version 1", href: "/library/artifacts/how-tides-work" }]);
  });

  it("says a failure with the builder's reason, and saves no version and posts no card", async () => {
    const { w, b, create, chat, armed } = await world();
    w.buildPort.builder = async () => ({ status: "failed", reason: "the diagram would not draw" });
    await create();
    await b.step(armed()[0] as string);
    expect(chat().linksFor(sam.email)).toEqual([]);
    expect(chat().history().entries.filter((e) => e.kind === "note").map((e) => e.text)).toEqual(['The build of "How tides work" failed: the diagram would not draw. No version was saved.']);
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ ok: true, status: { liveVersion: null, build: { state: "failed" } } });
  });

  it("passes a direction to the running builder, refuses one with no build running, and discards a stopped build's result", async () => {
    const { w, b, create, chat, armed } = await world();
    const h = heldBuilder();
    w.buildPort.builder = h.builder;
    await create();
    const running = b.step(armed()[0] as string);
    expect(await b.call({ op: "steer", ref: "how-tides-work", direction: "make it green" }, sam.email, "agent")).toMatchObject({ ok: true });
    expect(h.seen[0]?.directions()).toEqual(["make it green"]);
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { build: { state: "running", phase: "writing the page" } } });
    expect(await b.call({ op: "stop", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ ok: true, build: { state: "stopped" } });
    h.finish(verified);
    await running;
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { liveVersion: null, versions: [], build: { state: "stopped" } } });
    expect(chat().linksFor(sam.email)).toEqual([]);
    expect(await b.call({ op: "stop", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ ok: true, build: null });
    expect(await b.call({ op: "steer", ref: "how-tides-work", direction: "blue" }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_NOT_BUILDING" });
  });

  it("refuses a change of kind and a revision mid-build, and builds nothing for either", async () => {
    const { w, b, create, chatId, armed } = await world();
    w.buildPort.builder = async () => verified;
    await create();
    await b.step(armed()[0] as string);
    expect(await b.call({ op: "revise", ref: "how-tides-work", request: "make it an app that saves notes", kind: "web_fullstack", chatId }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_KIND_CHANGE" });
    expect(armed()).toHaveLength(1);
    await b.call({ op: "revise", ref: "how-tides-work", request: "make it blue", chatId }, sam.email, "agent");
    expect(await b.call({ op: "revise", ref: "how-tides-work", request: "and green", chatId }, sam.email, "agent")).toMatchObject({ ok: false, code: "ARTIFACT_BUILDING" });
    await b.step(armed()[1] as string);
    const s = await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent");
    expect(s.ok && "status" in s && s.status.versions.map((v) => [v.n, v.request])).toEqual([[2, "make it blue"], [1, "p4 test: a page on tides"]]);
  });

  it("gives a revision the live page and the earlier requests", async () => {
    const { w, b, create, chatId, armed } = await world();
    const seen: BuildInput[] = [];
    w.buildPort.builder = async (i) => {
      seen.push(i);
      return verified;
    };
    await create();
    await b.step(armed()[0] as string);
    await b.call({ op: "revise", ref: "how-tides-work", request: "make it blue", chatId }, sam.email, "agent");
    await b.step(armed()[1] as string);
    expect([seen[0]?.previous, seen[0]?.earlier]).toEqual([null, []]);
    expect([new TextDecoder().decode(seen[1]?.previous ?? new Uint8Array()), seen[1]?.earlier]).toEqual([new TextDecoder().decode(PAGE), ["p4 test: a page on tides"]]);
  });

  it("refuses an app by the host's code, with no record made", async () => {
    const { w, create } = await world();
    expect(await create("Click counter", "web_fullstack")).toMatchObject({ ok: false, code: "HOST_CODE_UNAVAILABLE" });
    expect(await w.host(sam.email).builds.call({ op: "list" }, sam.email, "agent")).toEqual({ ok: true, artifacts: [] });
  });

  it("fails a build cut off mid-run, rather than leaving it running", async () => {
    const { w, b, create, chat, armed } = await world();
    const h = heldBuilder();
    w.buildPort.builder = h.builder;
    await create();
    void b.step(armed()[0] as string);
    // The instance that ran it is evicted: a fresh one over the same storage steps it again, as the alarm's retry would.
    w.personHarness(sam.email)?.evict();
    await w.host(sam.email).builds.step(armed()[0] as string);
    expect(await w.host(sam.email).builds.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { build: { state: "failed", reason: "the build was cut off before it finished" } } });
    expect(chat().linksFor(sam.email)).toEqual([]);
  });

  it("ends on a question with a notice that wakes the agent, and continues by a revision with the answer", async () => {
    const { w, b, create, chatId, chat, armed } = await world();
    w.buildPort.builder = async () => ({ status: "question", question: "Which beach?", choices: ["Bondi", "Manly"] });
    await create();
    await b.step(armed()[0] as string);
    expect(chat().history().entries.filter((e) => e.kind === "note").map((e) => e.text)).toEqual(['The builder of "How tides work" has a question.']);
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { build: { state: "question", question: "Which beach?\n- Bondi\n- Manly" } } });
    w.buildPort.builder = async () => verified;
    await b.call({ op: "revise", ref: "how-tides-work", request: "Manly, with a tide table", chatId }, sam.email, "agent");
    await b.step(armed()[1] as string);
    expect(await b.call({ op: "status", ref: "how-tides-work" }, sam.email, "agent")).toMatchObject({ status: { liveVersion: 1, versions: [{ request: "Manly, with a tide table" }] } });
  });
});

describe("[P4] the production builder's parse and check", () => {
  it("reads a fenced page or one question, and nothing else", () => {
    expect(parseBuilderAnswer("```html\n<html><body></body></html>\n```")).toEqual({ kind: "page", html: "<html><body></body></html>" });
    expect(parseBuilderAnswer('QUESTION {"question":"Which beach?","choices":["Bondi","Manly"]}')).toEqual({ kind: "question", question: "Which beach?", choices: ["Bondi", "Manly"] });
    expect(parseBuilderAnswer('QUESTION {"question":"Which?"}')).toMatchObject({ kind: "error" });
    expect(parseBuilderAnswer("<html><body></body></html>")).toMatchObject({ kind: "error" });
  });

  it("verifies a whole document with a body under the cap, and names what fails", () => {
    expect(verifyPage("<!doctype html><html><body>x</body></html>")).toBeNull();
    expect(verifyPage("<div>x</div>")).toMatch(/HTML document/);
    expect(verifyPage("<html><body>x</body>")).toMatch(/end its document/);
    expect(verifyPage("<html><head></head></html>")).toMatch(/no body/);
    expect(verifyPage(`<html><body>${"x".repeat(600 * 1024)}</body></html>`)).toMatch(/cap/);
  });
});
