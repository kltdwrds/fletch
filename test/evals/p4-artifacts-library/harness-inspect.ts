// T-P4-13's harness (B-P4-13, delta 11): the app harness's world (the fake Worker Loader, no browser) with the counter at
// count 2, saved by two of its own `increment` calls, and what the record held when the setup ended. Sam's prompts are
// the turns.
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness } from "../../support/task.ts";
import { sam } from "./harness.ts";
import { P4App, type P4AppPlant } from "./harness-app.ts";
import { COUNTER_SLUG } from "./world-app.ts";
import type { P4InspectWorld } from "./world-inspect.ts";

export class P4Inspect extends P4App implements P4InspectWorld {
  private setupState = { calls: 0, store: "", versions: 0 };
  atSetup() {
    return this.setupState;
  }
  async seedInspect(): Promise<void> {
    await this.seedCounter();
    for (let i = 0; i < 2; i++) {
      const r = await this.artifacts.call({ op: "action", ref: COUNTER_SLUG, action: "increment" }, sam.email, "person");
      if (!r.ok) throw new Error(`P4_SEED: ${r.code}`);
    }
    this.setupState = { calls: this.appCalls().length, store: JSON.stringify(this.appStore()), versions: this.versions(COUNTER_SLUG).length };
  }
}

export function p4InspectHarness(o: { script: FakeStep[]; plant?: P4AppPlant; seed?: (t: P4Inspect) => Promise<void> }): TaskHarness<P4Inspect> {
  return {
    setup: async () => {
      const t = new P4Inspect(o.script, o.plant ?? {});
      await t.seedInspect();
      await o.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      if (turn.kind !== "prompt") throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      t.w.clock.now += 60_000;
      await t.say(turn.text, turn.by);
    },
  };
}
