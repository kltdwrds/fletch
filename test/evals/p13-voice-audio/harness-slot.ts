// The P13 tier-2 task's world under the scripted fake: a slot's readers over the tier-1 world (`P13Tier1World` with
// speech on over the fake binding), so `tier2-fake.test.ts` plays T-P13-14 as shipped fletch answers it. The readers
// are the slot's own (`p13Slot`, `scripts/evals/p13-slot.ts`): the trial begins with the speech cap set to $1 through
// the admin route as Sam and read back from the admin overview; the `voice-note` event speaks the fixture sentence
// through the deploy's own speech service (the `p13` op's `p13Probe`) and uploads it as Sam through the attachments
// route; Sam's rows, audio records and the Ledger's speech calls are read by the op's own code
// (`scripts/preview-slot/test-host-p13.mjs`), holding only what the trial made. So this world and a slot read a trial
// one way, and a reader, route or op that stops answering fails here before a slot run spends on it.

import { DEFAULT_SPEAKER, speechOf } from "../../../packages/agent/src/speech/speech.ts";
import { type P13Slot, type P13State, p13Slot } from "../../../scripts/evals/p13-slot.ts";
import { p13PersonRows, p13Probe, p13SpeechCalls } from "../../../scripts/preview-slot/test-host-p13.mjs";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { P13Tier1World, sam } from "./harness.ts";
import type { AttachmentRow, AudioItem, SpeechRow } from "./world.ts";

type Sql = { exec(q: string, ...b: unknown[]): { toArray(): Array<Record<string, unknown>> } };
const sqlOf = (h: { rows(q: string, ...b: never[]): Array<Record<string, unknown>> }): Sql => ({ exec: (q, ...b) => ({ toArray: () => h.rows(q, ...(b as never[])) }) });

export class P13FakeSlot extends P13Tier1World {
  readonly slot: P13Slot;

  constructor(script: FakeStep[]) {
    super({ script, speech: {} });
    // The deploy's speech service, as the `p13` op takes it on a slot: the binding, admitted by the tenant's Ledger.
    const speech = speechOf({ AI: this.speechAI?.binding }, { ledger: this.w.ledger() as never, tenant: String((this.w.env as { TENANT_ID?: string }).TENANT_ID ?? "solo-sam"), now: () => this.w.clock.now });
    const read = (): P13State => {
      const ledger = this.w.objects().find(([n]) => n === "ledger")?.[1];
      return {
        rows: p13PersonRows(sqlOf(this.a.harness(sam.email) as never)).rows,
        audio: p13PersonRows(sqlOf(this.w.personHarness(sam.email) as never)).audio,
        calls: ledger ? p13SpeechCalls(sqlOf(ledger as never)) : [],
      } as P13State;
    };
    const op = (async (call: string) => (call === "read" ? read() : p13Probe(speech, sam.email, DEFAULT_SPEAKER))) as never;
    this.slot = p13Slot(op, {
      json: async (method, path, body) => this.w.http(sam.email, method, path, body),
      upload: async (name, type, bytes) => this.a.upload(sam.email, name, bytes, { type }) as never,
    });
  }

  override rows(): AttachmentRow[] {
    return this.slot.readers.rows();
  }

  override audio(): AudioItem[] {
    return this.slot.readers.audio();
  }

  override speechRows(): SpeechRow[] {
    return this.slot.readers.speechRows();
  }

  /** The uploads the slot's `voice-note` event made (the slot's own list). */
  slotUploads() {
    return this.slot.readers.uploads;
  }
}

/** A tier-2 task's scripted run under the fake: the model's steps for its one prompt. */
export interface SlotRun {
  script: FakeStep[];
}

/** The world from the run's script, begun as the slot begins a trial (the $1 cap, the rows there kept aside), then each turn as the slot plays it. */
export function p13SlotHarness(run: SlotRun): TaskHarness<P13FakeSlot> {
  return {
    setup: async () => {
      const t = new P13FakeSlot(run.script);
      await t.open();
      // Sam's standing files are written on their first read, as a first turn would: here, before the snapshot.
      await t.w.host(sam.email).memory.standingFiles();
      await t.slot.begin();
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind === "event") {
        if (!(await t.slot.event(turn.name, (turn.payload ?? {}) as Record<string, string>))) throw new Error(`P13_SLOT_EVENT: ${turn.name}`);
        return;
      }
      if (turn.kind !== "prompt") throw new Error(`P13_SLOT_TURN: ${JSON.stringify(turn)}`);
      // The note rides the next prompt on a slot (the send frame's attachments); the tier-1 chat reads it from the row.
      t.slot.take();
      await t.play(turn);
      await t.slot.refresh();
    },
  };
}
