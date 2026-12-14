// The feed record and its two loops as the Person object builds them (P20, D-0041), kept here so `objects/person.ts`
// stays under its size cap: the store over the object's SQLite, the loops reading the person's memory synthesis and
// active goals, and a call that starts a build arming the editions loop at once (B-P20-02), unless its daily budget is
// spent, which the call then says rather than "started".
import type { PersonGoals } from "../goals/store.ts";
import { dayStart } from "../ledger/budget.ts";
import { FEED_LOOPS, type FeedLoop, type LoopLedger, type LoopSettings } from "../loops/registry.ts";
import { SYNTHESIS_PATH } from "../memory/home.ts";
import type { PersonMemory } from "../memory/store.ts";
import { FeedLoops, feedSlot } from "./loops.ts";
import { type FeedActor, type FeedCall, type FeedResult, PersonFeed } from "./store.ts";

export { FEED_CRONS } from "./loops.ts";
export { FEED_LOOPS, type FeedActor, type FeedCall, type FeedLoop };

export interface PersonFeedWiring {
  store: PersonFeed;
  /** A call as the person or the agent; `arm` runs the editions loop off the call when it started a build. */
  call(c: FeedCall, requester: string, by: FeedActor, arm: () => Promise<unknown>): Promise<FeedResult>;
  tick(loop: FeedLoop): Promise<void>;
}

export function personFeed(o: { sql: SqlStorage; owner: string; state: LoopSettings; model: { ai: Ai; ledger: unknown; tenant: string; wait: (ms: number) => Promise<void> }; memory: PersonMemory; goals: PersonGoals; now?: () => number }): PersonFeedWiring {
  const now = o.now ?? (() => Date.now());
  const store = new PersonFeed(o.sql, o.owner, now, () => o.state.get("feed-editions").enabled);
  /** Whether the editions loop has spent its day, as the run would read it before its call (`LoopRun.admit`). */
  const spent = async () => (await (o.model.ledger as LoopLedger).loopSpend(o.owner, "feed-editions", dayStart(now()))) >= o.state.get("feed-editions").budget;
  const loops = new FeedLoops({
    feed: store, state: o.state, now,
    model: { ai: o.model.ai, ledger: o.model.ledger as LoopLedger, tenant: o.model.tenant, wait: o.model.wait },
    context: {
      synthesis: async () => (await o.memory.home.read(SYNTHESIS_PATH))?.text ?? "",
      goals: async () => {
        const r = await o.goals.call({ op: "list", kind: "goal" }, o.owner, "agent");
        return r.ok && "records" in r ? r.records.map((g) => `${g.title}: ${g.currentState}`) : [];
      },
    },
  });
  return {
    store,
    call: async (c, requester, by, arm) => {
      // Only an ask that could start a build reads the Ledger.
      const r = await store.call(c, requester, by, c?.op === "generate" || c?.op === "brief-set" ? { spent: await spent() } : {});
      if (r.ok && "build" in r && r.build === "started") await arm();
      return r;
    },
    tick: async (loop) => {
      if (FEED_LOOPS.includes(loop)) await loops.run(loop, feedSlot(now()));
    },
  };
}
