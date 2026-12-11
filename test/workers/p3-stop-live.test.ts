// P3 (B-P3-06): a task stopped from its drawer after its turn ended, its delegation still out, sends `turn_stopped` for
// that earlier turn. The page draws the stopped entry at once; a turn running beside it keeps its working state and its
// reply in one bubble, and only the followed turn's own stop ends working.
import { describe, expect, it } from "vitest";
import { STOPPED_TEXT } from "../../packages/agent/src/chat/stop.ts";
import { page } from "./support/page-harness.ts";

describe("[P3] a halted earlier turn's stop on the open thread", () => {
  it("draws the stopped entry while another turn runs, keeps that turn working and its reply whole; the followed turn's stop ends working", async () => {
    const p = await page({ onSend() {} }, {});
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", entries: [], running: null });
    const seen = () => ({
      busy: !p.byId("busy").hidden,
      stop: !p.byId("stop").hidden,
      agents: p.log.children.filter((c) => c.className.includes("agent")).map((c) => c.text()),
      notes: p.log.children.filter((c) => c.className.includes("stopped")).length,
    });
    p.deliver(s, { type: "turn_started", turn: "t2", id: "x", text: "hi" });
    p.deliver(s, { type: "delta", turn: "t2", text: "Hello " });
    p.deliver(s, { type: "turn_stopped", turn: "t1", text: STOPPED_TEXT, effects: [] });
    p.deliver(s, { type: "delta", turn: "t2", text: "world" });
    expect(seen()).toEqual({ busy: true, stop: true, agents: ["Hello world"], notes: 1 });
    p.deliver(s, { type: "turn_stopped", turn: "t2", text: STOPPED_TEXT, effects: [] });
    expect(seen()).toEqual({ busy: false, stop: false, agents: ["Hello world"], notes: 2 });
  });
});
