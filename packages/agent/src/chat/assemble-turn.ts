// A turn's first assembly (moved out of `engine.ts` at M24.2 to keep it under the file cap): compaction
// if due, the todo nudge, the skills shortlist and the shared context, then the assembler; the blocks it
// placed around the transcript are recorded, so a resumed step replays them (`projection.ts`).
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { Message, Model } from "@earendil-works/pi-ai";
import { assemble, type Envelope, envelopeMessage, envelopeText } from "../context/assemble.ts";
import type { Route } from "../model/routes.ts";
import { logCaughtFault } from "../obs/fault.ts";
import { toolReference } from "../tools/reference.ts";
import type { ToolSession } from "../tools/registry.ts";
import { summaryMessage } from "./compaction.ts";
import { compactIfDue } from "./compact-turn.ts";
import type { TurnContext } from "./gate.ts";
import type { EngineHooks } from "./hooks.ts";
import { CHAT_TASK, PLATFORM_INSTRUCTIONS, REQUEST_TASK } from "./instructions.ts";
import { reactionsLead } from "./message-actions.ts";
import type { Projections } from "./projection.ts";
import { otherReaders, sharedContext } from "./shared-context.ts";
import { CLEARED_TEXT } from "./slash.ts";
import { standingSnapshot } from "./standing-copy.ts";
import type { ChatStore } from "./store.ts";
import { takeTodoNudge, todoAfterSummary } from "./todo.ts";

/** Each turn's envelope as it was sent, by the seq of the user message it was sent before. */
export const ENVELOPES_KEY = "envelopes";
type KeptEnvelopes = Record<string, { turn: string; text: string }>;
const keptEnvelopes = (store: ChatStore): KeptEnvelopes => JSON.parse(store.meta(ENVELOPES_KEY) ?? "{}") as KeptEnvelopes;

/**
 * The live transcript: the compaction summary and the checklist kept with it (M24.2), then every message kept from the
 * context floor a /clear set (G-02), with
 * each earlier turn's envelope back before the user message it was sent with. A turn's first request then repeats the
 * turn before's last one byte for byte, so Meta's prompt cache keeps the history instead of computing it again from
 * where an envelope was dropped (measured on a preview slot, 2026-11-02). `turnId`'s own envelope is left out: the
 * assembler places it, and a resumed step replays it from the turn's projection.
 */
export function liveTranscript(store: ChatStore, turnId?: string): Message[] {
  // A /clear's floor (G-02): nothing under it is loaded, a summary written before it included.
  const summary = store.liveSummary();
  const floor = store.floor();
  const kept = keptEnvelopes(store);
  const rows = store.transcript().filter((r) => r.seq >= floor).flatMap((r) => {
    const e = kept[String(r.seq)];
    return e && e.turn !== turnId ? [envelopeMessage(e.text, 0), r.message] : [r.message];
  });
  return [...(summary ? [summaryMessage(summary, 0), ...todoAfterSummary(store)] : []), ...rows];
}

/**
 * Keeps this turn's envelope against the latest user message, the one the assembler sends it before, in place of any
 * earlier turn's there; an envelope whose message was compacted away is dropped with it.
 */
function keepEnvelope(store: ChatStore, turnId: string, envelope: Envelope): void {
  const rows = store.transcript();
  const latest = rows.findLast((r) => r.message.role === "user");
  if (!latest) return;
  const live = new Set(rows.map((r) => String(r.seq)));
  const kept = Object.fromEntries(Object.entries(keptEnvelopes(store)).filter(([seq]) => live.has(seq)));
  kept[String(latest.seq)] = { turn: turnId, text: envelopeText(envelope) };
  store.transaction(() => store.setMeta(ENVELOPES_KEY, JSON.stringify(kept)));
}

export interface AssembleDeps {
  store: ChatStore;
  hooks: EngineHooks;
  projections: Projections;
  now: () => number;
  streamFn: (route: Route, person: string, runId: string) => StreamFn;
  context: TurnContext;
}

export async function assembleTurn(d: AssembleDeps, turnId: string, person: string, session: ToolSession, model: Model<string>): Promise<{ ok: true; messages: Message[] } | { ok: false; code: string; detail: string }> {
  const { store, hooks } = d;
  const compacted = await compactIfDue(store, d.streamFn("compaction", person, turnId), turnId, d.now(), model);
  if (!compacted.ok) return compacted;
  store.transaction(() => {
    const nudge = takeTodoNudge(store, d.now());
    if (nudge) store.appendMessage(`nudge:${turnId}`, nudge);
  });
  const timeZone = store.meta("timeZone") ?? "UTC";
  let shortlist: Array<{ name: string; description: string }> = [];
  if (hooks.skills) {
    try {
      shortlist = (await hooks.skills.shortlist(person)).map((s) => ({ name: s.name, description: `[${s.scope}] ${s.description}` }));
    } catch (err) {
      logCaughtFault("turn.skills_shortlist", "SKILLS_UNAVAILABLE", err);
      return { ok: false, code: "SKILLS_UNAVAILABLE", detail: String(err instanceof Error ? err.message : err) };
    }
  }
  const keep = (k: string, v: string) => store.transaction(() => store.setMeta(k, v));
  const shared = await sharedContext({ company: hooks.companyInstructions, memory: hooks.memory?.(person), meta: (k) => store.meta(k), keep, context: d.context, turnId, person });
  if (!shared.ok) return shared;
  const owner = store.meta("owner") ?? person;
  // The reactions standing now (F10): per turn, in the envelope, since a reaction changes after the message it is on;
  // only on messages below a /clear's note, as nothing said before it is loaded (G-02).
  const shown = store.history();
  const sinceClear = shown.slice(shown.findLastIndex((e) => e.kind === "note" && e.text === CLEARED_TEXT) + 1);
  const envelope: Envelope = { now: d.now(), timeZone, surface: "chat", modelId: model.id, owner: person, reactions: reactionsLead(sinceClear, hooks.nameOf?.(owner) ?? owner) };
  keepEnvelope(store, turnId, envelope);
  const transcript = liveTranscript(store, turnId);
  const messages = assemble({
    platform: PLATFORM_INSTRUCTIONS,
    // A chat opened for a colleague's request keeps its own task block for its whole life.
    task: store.meta("surface") === "request" ? REQUEST_TASK : CHAT_TASK,
    // Standing files are personal scope, which never passes to a turn answering anyone else (M10.1).
    standingFiles: otherReaders(d.context, person).length ? [] : standingSnapshot(store),
    ...(shared.company ? { company: shared.company } : {}),
    memory: shared.memory,
    skills: shortlist,
    toolReference: toolReference(session.registry.namespaces, session.loaded),
    envelope,
    tools: session.tools,
    transcript,
  });
  d.projections.record(turnId, messages, transcript, d.now());
  return { ok: true, messages };
}
