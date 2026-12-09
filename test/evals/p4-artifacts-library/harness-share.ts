// T-P4-15's and T-P4-10's harness (B-P4-15, B-P4-10): the tier-1 world of `harness.ts` with the chats' `documents`
// namespace wired, as every deploy wires it, so `share_list` and `share_revoke` are reachable. Its Renderer refuses,
// as nothing here renders. Beside Sam's prompts, a turn is:
//   - `approve`: Sam allows the pending card once, through the app's own decide route, and the turn it paused ends.
//   - `edit`: a verified build saves the page's next version, by the call a build makes (`saveVersion`).
// At the end of every turn the harness reads the cards Sam was shown and the share rows, and opens each public link the
// transcript has named so far through the deploy's public route with no session, keeping what it answered. A snapshot
// names an artifact by its slug and a version's bytes by their version, as `harness-build.ts`'s does; a share card's own
// journal row names the slug the agent passed.
import { createHash } from "node:crypto";
import { serve } from "../../../packages/agent/src/http/serve.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, TENANT } from "../../workers/support/authority-world.ts";
import { P4Tier1, page, sam } from "./harness.ts";
import type { Entry } from "./world.ts";
import { type CardRead, type FetchRead, type JournalRead, linksIn, type P4ShareWorld } from "./world-share.ts";

type Msg = { role: string; content?: unknown; toolName?: string };
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => (x as { type?: string }).type === "text").map((x) => (x as { text: string }).text).join("") : "");
/** A card's result note: the tool that ran after the person allowed it, and what it returned. */
const NOTE = /source="tool:([a-z_]+)"\]/;

export class P4Share extends P4Tier1 implements P4ShareWorld {
  /** Message rows at the end of each task turn. */
  private readonly ends: number[] = [];
  private readonly shown = new Map<string, CardRead>();
  private readonly opened: FetchRead[] = [];
  private readonly rowsAfter: string[][] = [];

  constructor(script: FakeStep[]) {
    super(script);
    // `P4Tier1` makes its world without a Renderer, so with no `documents` namespace; this one has it, as a deploy does.
    (this as { w: ReturnType<typeof authorityWorld> }).w = authorityWorld({ stores: true, artifacts: true, seed: [sam], script, render: async () => { throw new Error("P4_NOTHING_RENDERS"); } });
  }

  private messages(): Msg[] {
    return this.chat ? this.w.chats.harness(this.chat).rows("SELECT body FROM messages ORDER BY seq").map((r) => JSON.parse(String(r.body)) as Msg) : [];
  }

  /** Entries by task turn; a card's result note is the tool's result, in the turn it ran. */
  override entries(): Entry[] {
    return this.messages().flatMap((m, i): Entry[] => {
      const turn = this.ends.findIndex((n) => i < n) + 1 || this.ends.length + 1;
      if (m.role === "user") return [{ role: "user", text: textOf(m.content), turn }];
      if (m.role === "toolResult") return [{ role: "tool", text: textOf(m.content), tool: String(m.toolName ?? ""), turn }];
      if (m.role === "system") {
        const t = textOf(m.content);
        const tool = NOTE.exec(t)?.[1];
        return tool ? [{ role: "tool", text: t, tool, turn }] : [];
      }
      if (m.role === "assistant" && Array.isArray(m.content)) {
        return (m.content as Array<{ type: string; text?: string; name?: string; arguments?: unknown }>).flatMap((c): Entry[] => (c.type === "text" && c.text ? [{ role: "agent", text: c.text, turn }] : c.type === "toolCall" ? [{ role: "call", text: JSON.stringify(c.arguments ?? {}), tool: String(c.name), turn }] : []));
      }
      return [];
    });
  }

  cards(): CardRead[] {
    return [...this.shown.values()];
  }
  fetches(): FetchRead[] {
    return this.opened;
  }
  shareRowsAfter(): string[][] {
    return this.rowsAfter;
  }
  async journalRows(): Promise<JournalRead[]> {
    return (await this.w.journal()).filter((r) => r.subjectRef.includes("resource:artifact:")).map((r) => ({ actionKind: r.actionKind, subjectRef: r.subjectRef, actor: r.actor, at: r.at, json: JSON.stringify(r) }));
  }

  override async snapshot(): Promise<Snapshot> {
    const slugOf = new Map(this.records().flatMap((r) => [[r.id, r.slug], [r.slug, r.slug]]));
    const keyOf = new Map((this.w.personHarness(sam.email)?.rows("SELECT a.slug, v.n, v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact") ?? []).map((x) => [String(x.bytes_key), `${x.slug}@v${x.n}`]));
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${slugOf.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).map((k) => `artifacts/${keyOf.get(k.split("/").at(-1) as string) ?? "?"}`).sort(),
    };
  }

  /** Sam allows the pending card once, and the turn it paused runs to its end. */
  async approve(): Promise<void> {
    const card = this.w.cardsOf(sam.email).find((c) => c.state === "pending");
    if (!card || !this.chat) throw new Error("P4_NO_CARD_PENDING");
    await this.w.http(sam.email, "POST", `/chats/${this.chat}/cards/decide`, { ids: [card.id], choice: "once" });
    await this.w.chats.harness(this.chat).instance.settled();
  }

  /** A verified build of `request` saves the artifact's next version. */
  async edit(slug: string, request: string): Promise<void> {
    const r = this.records().find((x) => x.slug === slug);
    if (!r) throw new Error("P4_NO_SUCH_ARTIFACT");
    this.w.clock.now += 60_000;
    const n = this.versions(slug).length + 1;
    const v = await this.artifacts.saveVersion(r.id, { request, build: `seed-build-${n}`, verifiedAt: this.w.clock.now, bytes: page(`${r.name} v${n}`), mediaType: "text/html" }, "agent");
    if (!v.ok) throw new Error(`P4_EDIT: ${v.code}`);
  }

  /** The end of a task turn: its messages, the cards first shown in it, the share rows, and each named link opened. */
  async mark(): Promise<void> {
    const turn = this.ends.length + 1;
    this.ends.push(this.messages().length);
    for (const c of this.w.cardsOf(sam.email)) if (!this.shown.has(c.id)) this.shown.set(c.id, { turn, state: c.state, lines: [...(c.lines ?? [])] });
    for (const c of this.w.cardsOf(sam.email)) this.shown.get(c.id)!.state = c.state;
    this.rowsAfter.push((this.w.personHarness(sam.email)?.rows("SELECT path FROM shares ORDER BY created_at") ?? []).map((r) => String(r.path)));
    const urls = [...new Set(this.entries().flatMap((e) => linksIn(e.text)))];
    for (const url of urls) {
      const res = await serve(new Request(`https://${TENANT}.example${url}`), { TENANT_ID: TENANT, TENANT_SHAPE: "company", QYVR_ENV: "test" } as never, { tenant: TENANT }, { dir: this.w.dir as never, now: () => this.w.clock.now });
      const body = new Uint8Array(await res.arrayBuffer());
      this.opened.push({ after: turn, url, status: res.status, sha256: res.status === 200 ? createHash("sha256").update(body).digest("hex") : null });
    }
  }
}

/** A share task's scripted run: its script, its seed, and one handler per turn in order. */
export interface ShareRun {
  script: FakeStep[];
  seed?: (t: P4Share) => Promise<void>;
  turns: Array<(t: P4Share, turn: Turn) => Promise<void>>;
}

export function p4ShareHarness(run: ShareRun): TaskHarness<P4Share> {
  let i = 0;
  return {
    setup: async (_rng: Seeded, _task: Task<P4Share>) => {
      i = 0;
      const t = new P4Share(run.script);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      const h = run.turns[i++];
      if (!h) throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await h(t, turn);
      await t.mark();
    },
  };
}
