// Types for ./test-host-p17.mjs, for the hermetic test that runs it.
import type { GoalActor, GoalCall, GoalResult } from "../../packages/agent/src/goals/store.ts";

type PersonGoalCall = { goalCall(requester: string, call: GoalCall, by?: GoalActor): Promise<GoalResult>; testHostP6?(call: { do: "reset" }): Promise<unknown> };
export declare function p17Op(person: PersonGoalCall, owner: string, call: unknown, input?: unknown): Promise<{ status: number; body: Record<string, unknown> }>;
