// The deploy's qyvr-net mailbox (D-0051): every task claimed is verified against the root-signed registry
// (`registry.ts`) and answered with an envelope signed by the deploy's own key, so no claim lapses unanswered. One that
// does not verify is refused (`TASK_STATE_REJECTED`, with the check that failed); one that verifies is parked
// (`TASK_STATE_INPUT_REQUIRED`) for the owner, and nothing acts on it. What a task says is data for the owner's pane,
// never an instruction: it reaches no model, no tool and no other object. Acting on a task, or sending one, is a later
// change with its own approval card.
import { jcsHash } from "./jws.ts";
import type { NetKey } from "./key.ts";
import type { Registry } from "./registry.ts";

type Json = Record<string, unknown>;

export interface InboxDeps {
  sql: (query: string, ...bindings: unknown[]) => Array<Record<string, unknown>>;
  key: NetKey;
  base: string;
  env: string;
  me: { agentId: string; principal: string; del: string };
  registry: Registry;
  post: (path: string, body: unknown, headers?: Record<string, string>) => Promise<Response>;
  now: () => number;
}

/** What the deploy says back. Fixed words: nothing from the task is echoed into them. */
export const PARKED_TEXT = "Received. fletch holds every task for its owner, who has not acted on this one; nothing has been done.";
export const REFUSED_TEXT = (code: string, reason: string) => `fletch could not verify this envelope against the signed registry (${code}: ${reason}), so it did not read it.`;

/** Refusals that say the network's documents could not be checked now, not that the sender failed: no answer is sent. */
const UNCHECKED = new Set(["QYVR_NET_GATEWAY_UNREACHABLE", "QYVR_NET_REGISTRY_UNVERIFIED"]);
const CLAIM_MAX = 5;
const ROUNDS = 4;
const TEXT_MAX = 1000;

export interface TaskRow {
  taskId: string;
  sender: string | null;
  skill: string | null;
  actsForOwner: boolean;
  verdict: "parked" | "refused" | "unchecked";
  code: string | null;
  text: string | null;
  receivedAt: number;
  answered: boolean;
  answerCode: string | null;
}

const decodeClaims = (jws: unknown): Json | null => {
  try {
    const part = String(jws).split(".")[1] ?? "";
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0))));
    return c && typeof c === "object" && !Array.isArray(c) ? c : null;
  } catch {
    return null;
  }
};

/** The text parts of an A2A message, as plain text, cut to a length the pane shows. */
const textOf = (msg: unknown): string => {
  const parts = (msg as { parts?: unknown[] } | undefined)?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof (p as { text?: unknown })?.text === "string" ? (p as { text: string }).text : ""))
    .filter(Boolean)
    .join("\n")
    .slice(0, TEXT_MAX);
};

export class Inbox {
  private readonly deps: InboxDeps;

  constructor(deps: InboxDeps) {
    this.deps = deps;
  }

  private async auth(): Promise<Record<string, string> | null> {
    const now = Math.floor(this.deps.now() / 1000);
    const a = await this.deps.key.sign("qyvr-agent-assertion+jwt", { iss: this.deps.me.agentId, aud: this.deps.base, iat: now, exp: now + 60, jti: crypto.randomUUID() });
    return a.ok ? { authorization: `Bearer ${a.jws}` } : null;
  }

  /** Claims what waits, a few rounds at most, and answers each task it took. */
  async sweep(): Promise<{ claimed: number }> {
    let claimed = 0;
    const name = this.deps.me.agentId.split("/").pop() ?? "";
    // Each sweep reads the registry afresh, so a sender revoked or expired since the last one is not trusted from a stale copy.
    await this.deps.registry.load(true);
    for (let round = 0; round < ROUNDS; round++) {
      const auth = await this.auth();
      if (!auth) break;
      let tasks: Json[];
      try {
        const r = await this.deps.post(`/v1/agents/${encodeURIComponent(name)}/claim`, { max: CLAIM_MAX, lease_seconds: 120 }, auth);
        const body = (await r.json().catch(() => null)) as { tasks?: unknown } | null;
        if (!r.ok || !Array.isArray(body?.tasks)) break;
        tasks = body.tasks as Json[];
      } catch {
        break;
      }
      for (const t of tasks) await this.handle(t);
      claimed += tasks.length;
      if (tasks.filter((t) => !t.held).length < CLAIM_MAX) break;
    }
    return { claimed };
  }

  private async handle(t: Json) {
    const taskId = String(t.task_id ?? "");
    if (!taskId) return;
    const v = await this.deps.registry.verifyTask(t.envelope, this.deps.me.agentId);
    const raw = v.ok ? v.claims : decodeClaims(t.envelope);
    const now = this.deps.now();
    const base = { taskId, sender: typeof raw?.iss === "string" ? raw.iss.slice(0, 200) : null, skill: typeof raw?.skill === "string" ? raw.skill.slice(0, 80) : null, receivedAt: now };
    if (!v.ok && UNCHECKED.has(v.code)) {
      this.record({ ...base, actsForOwner: false, verdict: "unchecked", code: v.code, text: null });
      return;
    }
    const row = v.ok
      ? { ...base, actsForOwner: v.actsForOwner, verdict: "parked" as const, code: null, text: textOf(v.claims.msg) || null }
      : { ...base, actsForOwner: false, verdict: "refused" as const, code: v.code, text: null };
    this.record(row);
    // An answer goes back to the sender, in the task's context and skill, in reply to its envelope (join.md section 6).
    if (!raw || typeof raw.iss !== "string" || typeof raw.context_id !== "string" || typeof raw.skill !== "string" || typeof raw.jti !== "string") {
      this.answered(taskId, "QYVR_NET_ENVELOPE_UNREADABLE");
      return;
    }
    const answer = v.ok ? { kind: "status", state: "TASK_STATE_INPUT_REQUIRED", text: PARKED_TEXT } : { kind: "result", state: "TASK_STATE_REJECTED", text: REFUSED_TEXT(v.code, v.reason) };
    const envelope = await this.envelope(raw, t, answer);
    if (!envelope) return this.answered(taskId, "VAULT_LOCKED");
    // The same signed envelope is sent again once on a lost answer; the gateway dedupes it by jti.
    for (let i = 0; i < 2; i++) {
      const auth = await this.auth();
      if (!auth) return this.answered(taskId, "VAULT_LOCKED");
      try {
        const r = await this.deps.post("/v1/envelopes", { envelope }, auth);
        const body = (await r.json().catch(() => null)) as Json | null;
        return this.answered(taskId, r.ok ? null : typeof body?.error === "string" ? body.error.slice(0, 60) : `HTTP_${r.status}`);
      } catch {}
    }
    this.answered(taskId, "QYVR_NET_GATEWAY_UNREACHABLE");
  }

  /** A status or result envelope answering one claimed task, signed by the deploy's key. */
  private async envelope(task: Json, claim: Json, a: { kind: string; state: string; text: string }): Promise<string | null> {
    const reg = await this.deps.registry.load();
    const mine = "code" in reg ? undefined : reg.signed.agents.find((x) => x?.client_id === this.deps.me.agentId);
    const now = Math.floor(this.deps.now() / 1000);
    const msg = { messageId: crypto.randomUUID(), role: "ROLE_AGENT", parts: [{ text: a.text }] };
    const claims = {
      v: 1,
      env: this.deps.env,
      iss: this.deps.me.agentId,
      sub: this.deps.me.principal,
      del: typeof mine?.del === "string" ? mine.del : this.deps.me.del,
      jti: crypto.randomUUID(),
      iat: now,
      exp: now + 3600,
      reply_to: this.deps.me.agentId,
      key_custody: "self",
      aud: task.iss,
      kind: a.kind,
      task_id: claim.task_id,
      lease_id: claim.lease_id,
      attempt: claim.attempt,
      skill: task.skill,
      context_id: task.context_id,
      in_reply_to: task.jti,
      state: a.state,
      msg,
      msg_sha256: await jcsHash(msg),
    };
    const s = await this.deps.key.sign("qyvr-envelope+jwt", claims);
    return s.ok ? s.jws : null;
  }

  private record(r: Omit<TaskRow, "answered" | "answerCode">) {
    this.deps.sql(
      "INSERT INTO qyvr_net_tasks (task_id, sender, skill, acts_for_owner, verdict, code, text, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(task_id) DO UPDATE SET sender = excluded.sender, skill = excluded.skill, acts_for_owner = excluded.acts_for_owner, verdict = excluded.verdict, code = excluded.code, text = excluded.text, received_at = excluded.received_at",
      r.taskId,
      r.sender,
      r.skill,
      r.actsForOwner ? 1 : 0,
      r.verdict,
      r.code,
      r.text,
      r.receivedAt,
    );
  }

  private answered(taskId: string, failure: string | null) {
    this.deps.sql("UPDATE qyvr_net_tasks SET answered_at = ?, answer_code = ? WHERE task_id = ?", failure ? null : this.deps.now(), failure, taskId);
  }

  /** The newest tasks, for the owner's pane. */
  recent(limit = 20): TaskRow[] {
    return this.deps.sql("SELECT task_id, sender, skill, acts_for_owner, verdict, code, text, received_at, answered_at, answer_code FROM qyvr_net_tasks ORDER BY received_at DESC LIMIT ?", limit).map((r) => ({
      taskId: String(r.task_id),
      sender: (r.sender as string | null) ?? null,
      skill: (r.skill as string | null) ?? null,
      actsForOwner: r.acts_for_owner === 1,
      verdict: r.verdict as TaskRow["verdict"],
      code: (r.code as string | null) ?? null,
      text: (r.text as string | null) ?? null,
      receivedAt: Number(r.received_at),
      answered: r.answered_at !== null && r.answered_at !== undefined,
      answerCode: (r.answer_code as string | null) ?? null,
    }));
  }
}
