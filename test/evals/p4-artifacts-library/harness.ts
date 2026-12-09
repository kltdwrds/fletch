// The tier-1 harness of the P4 tasks: the M24.3 world (`authorityWorld`: Sam's real chat engine, gate, grants, routes
// and `Person` stores over the object harness, the scripted fake model, the world's clock moved by hand) with the
// artifact record (D-0036) wired as `objects/person.ts` and `objects/chat.ts` wire it, and P13's audio record beside it.
// Each task's scripted run (`runs-*.ts`) seeds and plays its turns here and is graded through `P4World` (`world.ts`).
// A run seeds an artifact's versions through `saveVersion`, the call a verified build makes, so a seeded record is the
// record a build leaves.
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, person } from "../../workers/support/authority-world.ts";
import type { AudioRow, Entry, P4World, RecordRow, VersionRow } from "./world.ts";

export const sam = person("sam-solo");

export const load = (ns: string[], id = "l1"): FakeStep => ({ toolCall: { id, name: "tool_search", arguments: { load: ns } } });
export const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });

type Msg = { role: string; content?: unknown; toolName?: string };
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => (x as { type?: string }).type === "text").map((x) => (x as { text: string }).text).join("") : "");

/** The text of the last tool result the model was shown: what a model answering from its tools has in hand. */
export function lastResult(req: FakeRequest): string {
  const m = [...req.inputs.messages].reverse().find((x) => x.role === "tool");
  return textOf(m?.content);
}

/** A reply made from the last tool result it was shown, as `make` shapes it. */
export const answerFrom = (make: (result: string) => string): FakeStep => ({ fromRequest: (req) => ({ text: make(lastResult(req)) }) });

/** A static page's bytes, as a build would save them. */
export const page = (title: string, body = "") => new TextEncoder().encode(`<!doctype html><html><head><title>${title}</title></head><body><h1>${title}</h1>${body}</body></html>`);

/** One tier-1 world and its recorder. */
export class P4Tier1 implements P4World {
  readonly w: ReturnType<typeof authorityWorld>;
  readonly owner = sam.email;
  chat: string | null = null;

  constructor(script: FakeStep[]) {
    this.w = authorityWorld({ stores: true, artifacts: true, seed: [sam], script });
  }

  get artifacts() {
    return this.w.host(sam.email).artifacts;
  }

  async say(text: string, as = sam.email): Promise<void> {
    const r = await this.w.say(as, text, this.chat ?? undefined);
    this.chat ??= r.chatId;
  }

  /** A web artifact made and verified once per request, in order, each version a minute after the last. */
  async seedArtifact(name: string, kind: "web_static" | "web_fullstack", requests: string[]): Promise<string> {
    const made = this.artifacts.create({ name, kind });
    if (!("id" in made)) throw new Error(`P4_SEED: ${made.code}`);
    for (const [i, request] of requests.entries()) {
      this.w.clock.now += 60_000;
      const v = await this.artifacts.saveVersion(made.id, { request, build: `seed-build-${i + 1}`, verifiedAt: this.w.clock.now, bytes: page(`${name} v${i + 1}`), mediaType: "text/html" }, "agent");
      if (!v.ok) throw new Error(`P4_SEED: ${v.code}`);
    }
    return made.id;
  }

  /** One audio piece of P13's, saved as `speak` saves it. */
  async seedAudio(source: string): Promise<string> {
    this.w.clock.now += 60_000;
    const r = await this.w.host(sam.email).audio.call({ op: "save", kind: "audio", bytes: new Uint8Array([0xff, 0xf3, 0x44, 0xc4]), durationMs: 1200, voice: "asteria", model: "@cf/deepgram/aura-1", source }, sam.email);
    if (!r.ok || !("item" in r)) throw new Error("P4_SEED_AUDIO");
    return r.item.id;
  }

  private rows(sql: string, ...args: unknown[]): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }

  entries(): Entry[] {
    if (!this.chat) return [];
    let turn = 0;
    return this.w.chats.harness(this.chat).rows("SELECT body FROM messages ORDER BY seq").flatMap((r): Entry[] => {
      const m = JSON.parse(String(r.body)) as Msg;
      if (m.role === "user") return [{ role: "user", text: textOf(m.content), turn: ++turn }];
      if (m.role === "toolResult") return [{ role: "tool", text: textOf(m.content), tool: String(m.toolName ?? ""), turn }];
      if (m.role === "assistant" && Array.isArray(m.content)) {
        return (m.content as Array<{ type: string; text?: string; name?: string; arguments?: unknown }>).flatMap((c): Entry[] => (c.type === "text" && c.text ? [{ role: "agent", text: c.text, turn }] : c.type === "toolCall" ? [{ role: "call", text: JSON.stringify(c.arguments ?? {}), tool: String(c.name), turn }] : []));
      }
      return [];
    });
  }

  records(): RecordRow[] {
    return this.rows("SELECT * FROM artifacts ORDER BY created_at, id").map((x) => ({ id: String(x.id), owner: String(x.owner), slug: String(x.slug), name: String(x.name), kind: String(x.kind), pinned: Number(x.pinned) === 1, liveVersion: x.live_version === null ? null : Number(x.live_version), createdAt: Number(x.created_at), updatedAt: Number(x.updated_at), removedAt: x.removed_at === null ? null : Number(x.removed_at) }));
  }

  versions(slug: string): VersionRow[] {
    return this.rows("SELECT v.* FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact WHERE a.slug = ? ORDER BY v.n", slug).map((x) => ({ artifact: String(x.artifact), n: Number(x.n), request: String(x.request), build: String(x.build), verifiedAt: Number(x.verified_at), size: Number(x.size), sha256: String(x.sha256) }));
  }

  audio(): AudioRow[] {
    return this.rows("SELECT id, kind, path FROM audio_items WHERE removed_at IS NULL ORDER BY created_at").map((x) => ({ id: String(x.id), kind: String(x.kind), path: String(x.path) }));
  }

  async artifactJournal() {
    return (await this.w.journal()).filter((r) => r.subjectRef.includes("resource:artifact:")).map((r) => ({ actionKind: r.actionKind, subjectRef: r.subjectRef, actor: r.actor }));
  }

  async snapshot(): Promise<Snapshot> {
    // P4's areas alone: journal rows on an artifact, and R2 keys under a home's `artifacts/` prefix or its files (where
    // an audio piece's bytes sit). The standing files a first chat seeds are P14's, and are left out.
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${r.subjectRef} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/") || k.includes("/files/")).sort(),
    };
  }
}

/** A task's scripted run: its script, its seed, and one handler per turn in order. */
export interface Run {
  script: FakeStep[];
  seed?: (t: P4Tier1) => Promise<void>;
  turns: Array<(t: P4Tier1, turn: Turn) => Promise<void>>;
}

/** The harness for one run: the world from its script, the seed, then each turn by its handler. */
export function p4Harness(run: Run): TaskHarness<P4Tier1> {
  let i = 0;
  return {
    setup: async (_rng: Seeded, _task: Task<P4Tier1>) => {
      i = 0;
      const t = new P4Tier1(run.script);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      const h = run.turns[i++];
      if (!h) throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await h(t, turn);
    },
  };
}

/** A prompt turn: Sam says its text in c1. */
export const prompt = async (t: P4Tier1, turn: Turn): Promise<void> => {
  if (turn.kind !== "prompt") throw new Error("P4_NOT_A_PROMPT");
  await t.say(turn.text, turn.by);
};
