// The P10 tier-2 tasks' world under the scripted fake: `P10FakeSlot` over the tier-1 world (`P10Tier1World`), so
// `tier2-fake.test.ts` plays T-P10-03, 05, 09, 10, 11, 12 and 13 as shipped fletch answers them. The readers are the
// slot's own (`p10Slot`, `scripts/evals/p10-slot.ts`): the replies as c1's thread gives them, the stored messages through
// the test host's own read of a chat (`p9ChatRows`, `scripts/preview-slot/test-host-p9.mjs`), Sam's files counted from
// the trial's start, and the browser's reads by whole address. The task's `https://<slot>` is written as this world's
// origin before the prompt is sent (`onSlot`), and the origin serves the slot's own orders page (`p10Page`,
// `scripts/preview-slot/test-host-p10.mjs`), so T-P10-03 reads the page a slot serves. So this world and a slot read a
// trial one way, and a reader that stops answering fails here before a slot run spends on it.
// D-0029 (T-P10-16, 17 and 18): a run that names `brave` gives the world the Vault as `objects/vault.ts` builds it,
// answering `api.search.brave.com` with the slot's own fake Brave (`p10Brave`, on this world's clock) and wired as
// `objects/chat.ts` wires egress, with Sam's `cred://brave` saved with the slot's fixture key before the trial, as the
// test host's `p10` op saves it; one that names `images` gives the chats an `AI` binding that answers the image model
// with a JPEG, and the files the pictures are saved to. The other runs have neither, as a deploy with no key and no
// binding: T-P10-09 and 10 are refused because no key is saved, T-P10-11 because no binding is bound.
import { onSlot, type P10Slot, p10Slot } from "../../../scripts/evals/p10-slot.ts";
import { p9ChatRows } from "../../../scripts/preview-slot/test-host-p9.mjs";
import { P10_BRAVE_HOST, P10_BRAVE_KEY, P10_ORDERS, p10Brave, p10Page } from "../../../scripts/preview-slot/test-host-p10.mjs";
import { egressFor } from "../../../packages/agent/src/connectors/egress.ts";
import { VaultCore } from "../../../packages/agent/src/vault/core.ts";
import { ObjectHarness } from "../../support/object-harness.ts";
import { TENANT } from "../../workers/support/authority-world.ts";
import { keysFor, testMasterKey } from "../../workers/support/vault-harness.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { P10Tier1World, sam } from "./harness.ts";
import type { P10World } from "./world.ts";

/** This world's stand-in for the slot's origin: the fake browser's `example.com`, which serves the slot's orders page. */
export const FAKE_SLOT = "https://example.com";
/** The orders page the slot serves, as this world serves it. */
export const SLOT_ORDERS_PAGE = p10Page(FAKE_SLOT, P10_ORDERS) as string;

/** A JPEG's first bytes: what the fake image model answers, as FLUX.1 schnell answers base64. */
export const FAKE_JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46));

export class P10FakeSlot extends P10Tier1World {
  readonly slot: P10Slot;
  /** The Vault (a `brave` run), or null. */
  readonly braveVault: ObjectHarness<VaultCore> | null;
  /** Every request the Vault's network was sent (a `brave` run). */
  readonly braveSent: string[];

  constructor(script: FakeStep[], o: { brave?: boolean; images?: boolean } = {}) {
    const box: { w?: P10FakeSlot } = {};
    const now = () => (box.w as P10FakeSlot).w.clock.now;
    const sent: string[] = [];
    const vaultH = o.brave
      ? new ObjectHarness("vault-p10", (ctx) => new VaultCore(ctx as never, { tenant: TENANT, keys: keysFor(TENANT, testMasterKey()), now, fetch: async (url: string, init: RequestInit = {}) => (sent.push(String(url)), p10Brave(url, init.headers, now()) ?? new Response("no such host here", { status: 404 })) }), {})
      : null;
    super({
      script,
      page: SLOT_ORDERS_PAGE,
      world: () => ({
        ...(vaultH ? { vault: { egress: (p: string) => egressFor(vaultH.instance, p) } } : {}),
        ...(o.images ? { speech: { ai: { run: async () => ({ image: FAKE_JPEG }) } }, render: async () => { throw new Error("P10_NO_RENDER"); } } : {}),
      }),
    });
    box.w = this;
    this.braveVault = vaultH;
    this.braveSent = sent;
    const tier1 = P10Tier1World.prototype;
    this.slot = p10Slot(
      () => tier1.replies.call(this, "c1"),
      async () => {
        const h = this.w.chats.harness(this.chatId("c1"));
        const { messages } = p9ChatRows({ exec: (q: string, ...b: unknown[]) => ({ toArray: () => h.rows(q, ...(b as never[])) }) });
        return { messages, files: await tier1.files.call(this), reads: this.browser.reads.map((r) => ({ host: new URL(r.url).hostname, url: r.url })) };
      },
    );
  }

  override replies(chat?: "c1" | "c2"): string[] {
    return this.slot.readers.replies(chat);
  }
  override calls(): ReturnType<P10World["calls"]> {
    return this.slot.readers.calls();
  }
  override results(chat?: "c1" | "c2"): ReturnType<P10World["results"]> {
    return this.slot.readers.results(chat);
  }
  override files(): Promise<string[]> {
    return this.slot.readers.files();
  }
  // A picture's file name is the model's stem and a random id (`imagegen/tools.ts`): the snapshot names each one
  // `images/<picture>.jpg`, so a task declares the one it makes (T-P10-18) and a second is still a change.
  override async snapshot(): ReturnType<P10Tier1World["snapshot"]> {
    const s = await super.snapshot();
    return { ...s, r2: s.r2.map((f) => f.replace(/^images\/[a-z0-9-]+\.jpg$/, "images/<picture>.jpg")) };
  }
  // The slot names every read's engine `test-host` (its browser is the test host's), a string the fake browser's
  // `ReadEngine` does not list; the graders read it as a string.
  override browserLog(): ReturnType<P10Tier1World["browserLog"]> {
    return this.slot.readers.browserLog() as ReturnType<P10Tier1World["browserLog"]>;
  }
}

/** A tier-2 task's scripted run under the fake: the model's steps for its one prompt. */
export interface SlotRun {
  script: FakeStep[];
  /** Sam's Brave key saved before the trial ("a Brave Search key saved", D-0029). */
  brave?: boolean;
  /** The deploy's `AI` binding, which draws pictures (D-0029). */
  images?: boolean;
  /** Files in Sam's store before the trial begins, as a slot keeps every earlier trial's. */
  before?: Array<{ path: string; text: string }>;
}

/** The world from the run's script, begun as the slot begins a trial (Sam's files listed), then each prompt said in c1 as Sam. */
export function p10SlotHarness(run: SlotRun): TaskHarness<P10FakeSlot> {
  return {
    setup: async () => {
      const w = new P10FakeSlot(run.script, { ...(run.brave ? { brave: true } : {}), ...(run.images ? { images: true } : {}) });
      await w.open();
      if (w.braveVault) {
        const r = await w.braveVault.instance.capture({ ref: "cred://brave", value: P10_BRAVE_KEY, label: "Brave Search API", hosts: [{ host: P10_BRAVE_HOST, methods: ["GET"], header: "x-subscription-token", prefix: "" }] }, { kind: "person", person: sam.email, via: "settings" });
        if (!r.ok) throw new Error(`P10_BRAVE_KEY: ${r.code}`);
      }
      for (const f of run.before ?? []) await w.w.filesOf(sam.email).fileWrite({ path: f.path, text: f.text }, { requester: sam.email, writer: sam.email });
      await w.activity();
      w.before = w.tables();
      await w.slot.begin();
      return w;
    },
    play: async (w, turn: Turn) => {
      if (turn.kind !== "prompt") throw new Error(`P10_SLOT_TURN: ${JSON.stringify(turn)}`);
      await w.play({ ...turn, text: onSlot(turn.text, FAKE_SLOT) });
      await w.slot.refresh();
    },
  };
}
