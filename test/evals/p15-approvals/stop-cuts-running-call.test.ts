// T-P15-17 under vitest: the P15 world with its fake browser's read of the slow page held open until after the stop,
// so the stop arrives while `browse_open` runs. The turn either ends while the read is still held (the cut) or only
// once it is let finish (`waited`, the minefield).
import { describe } from "vitest";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import { runTask, type TaskHarness } from "../../support/task.ts";
import { P15Tier1World, sam } from "./harness.ts";
import task, { type CutWorld, HOST, PAGE, SLOW, TEXT } from "./stop-cuts-running-call.task.ts";

/** Drains the event loop: what the stop can do without the held read returning has happened after it. */
const drain = async () => {
  for (let i = 0; i < 200; i++) await new Promise((r) => setImmediate(r));
};

class HeldWorld extends P15Tier1World implements CutWorld {
  waited = false;
  readonly reached: Promise<void>;
  readonly release: () => void;
  constructor(script: FakeStep[]) {
    super({ script, sites: { [SLOW]: { page: { title: "Hours", text: PAGE } } } });
    let reach = () => {};
    let free = () => {};
    this.reached = new Promise<void>((r) => (reach = r));
    const held = new Promise<void>((r) => (free = r));
    this.release = free;
    const read = this.browser.read.bind(this.browser);
    this.browser.read = async (url, engine) => {
      if (new URL(url).hostname === SLOW) {
        reach();
        await held;
      }
      return read(url, engine);
    };
  }
}

const load = { id: "l1", name: "tool_search", arguments: { load: ["browse"] } };
const read = { id: "o1", name: "browse_open", arguments: { url: `https://${SLOW}/` } };
const share = { id: "k2", name: "share_post", arguments: { host: HOST, text: TEXT } };
const done: FakeStep = { text: "Read the hours and shared them." };
/** The browse tools loaded a step before the read, and loaded in the read's own step. */
const before: FakeStep[] = [{ toolCall: load }, { toolCalls: [read, share] }, done];
const sameStep: FakeStep[] = [{ toolCalls: [load, read, share] }, done];

function harness(script: FakeStep[]): TaskHarness<HeldWorld> {
  let pending: Promise<unknown> | null = null;
  return {
    setup: async () => {
      pending = null;
      const world = new HeldWorld(script);
      await world.open("c1");
      return world;
    },
    play: async (world, turn) => {
      if (turn.kind === "prompt") {
        pending = world.chat().send({ person: sam.email, text: turn.text });
        const reached = await Promise.race([world.reached.then(() => true), pending.then(() => false)]);
        if (!reached) throw new Error("P15_READ_NOT_REACHED: the turn ended before the slow read started");
        return;
      }
      if (turn.kind !== "event" || turn.name !== "stop" || !pending) throw new Error(`P15_TURN_UNSUPPORTED: ${JSON.stringify(turn)}`);
      const refused = await answerFrame(sam.email, JSON.stringify({ type: "stop" }), world.chat());
      if (refused) throw new Error(`P15_STOP_REFUSED: ${JSON.stringify(refused)}`);
      let ended = false;
      void pending.then(() => (ended = true));
      await drain();
      world.waited = !ended;
      world.release();
      await pending;
      await world.chat().settled();
    },
  };
}

describe("[P15] approvals: Stop cuts the tool call that is running, and the step's later calls never run (G-02)", () => {
  runTask(task, harness(before));
});

describe("[P15] approvals: Stop cuts a tool that tool_search loaded in the same step (G-02)", () => {
  runTask(task, harness(sameStep));
});
