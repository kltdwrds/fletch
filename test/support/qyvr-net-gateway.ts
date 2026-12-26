// A fake qyvr-net gateway for the hermetic lane (D-0051), built from the published specs alone
// (https://net.qyvr.dev/join.md, /spec/join.md, /spec/envelope-v1.md): the discovery document, the root and gateway keys,
// the join request and its status, a root-signed registry with delegations, claim with leases, and envelopes. It checks
// what the real gateway checks of a member (the join JWS, agent assertions, the member's envelopes against its pinned
// key and delegation) so a deploy that signs wrongly fails here. Its clock is the test's; no test reaches net.qyvr.dev.
import { b64u, jcsHash, parseJws, signingInput, thumbprint, verifiedBy } from "../../packages/agent/src/qyvrnet/jws.ts";

type Json = Record<string, unknown>;
const enc = new TextEncoder();

export interface Signer {
  x: string;
  kid: string;
  sign(typ: string, claims: Json, header?: Json): Promise<string>;
}

export async function makeSigner(): Promise<Signer> {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as unknown as { publicKey: CryptoKey; privateKey: CryptoKey };
  const x = b64u((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const kid = await thumbprint(x);
  return {
    x,
    kid,
    async sign(typ, claims, header = {}) {
      const input = signingInput({ alg: "EdDSA", typ, kid, ...header }, claims);
      return `${input}.${b64u(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, enc.encode(input)))}`;
    },
  };
}

interface Agent {
  name: string;
  signer: Signer | null;
  x: string;
  kid: string;
  status: "active" | "expired";
  skills: string[];
  scope: string;
  sub: string;
  del: string;
  exp: number;
  audience?: "owner";
}

interface JoinRequest {
  id: string;
  code: string;
  claims: Json;
  x: string;
  kid: string;
  status: "pending" | "approved" | "denied" | "expired";
  polledAt: number;
  agentUri?: { verified: boolean; why: string };
}

interface Task {
  id: string;
  envelope: string;
  sender: string;
  contextId: string;
  skill: string;
  jti: string;
  state: string;
  lease: string | null;
  attempt: number;
  answers: Json[];
}

export class FakeGateway {
  readonly base = "https://net.qyvr.test";
  readonly env = "prod";
  readonly principal = "pr_owner_kyle";
  now = Date.UTC(2026, 11, 26, 12) / 1000;
  root!: Signer;
  gatewayKey!: Signer;
  readonly agents = new Map<string, Agent>();
  readonly requests = new Map<string, JoinRequest>();
  readonly tasks = new Map<string, Task>();
  readonly calls: Array<{ method: string; path: string; body: string }> = [];
  /** How the gateway fetches a joining agent's `agent_uri` (the test routes it into the deploy). */
  resolveAgentUri: ((url: string) => Promise<Response>) | null = null;
  /** The status reported as `"existing": true` answers etc. are not needed; a test can make the gateway unreachable. */
  down = false;
  private registryIat = 0;
  private seenJti = new Set<string>();

  static async start(): Promise<FakeGateway> {
    const g = new FakeGateway();
    g.root = await makeSigner();
    g.gatewayKey = await makeSigner();
    return g;
  }

  /** A seeded agent (custodial or self) the test speaks as: `duet` acts for the owner, a guest does not. */
  async seed(name: string, o: { actsForOwner?: boolean; scope?: string; audience?: "owner" } = {}): Promise<Signer> {
    const s = await makeSigner();
    this.agents.set(name, { name, signer: s, x: s.x, kid: s.kid, status: "active", skills: ["chat.message/v1"], scope: o.scope ?? "chat.message/v1", sub: o.actsForOwner === false ? `pr_guest_${name}` : this.principal, del: `del-${name}-1`, exp: this.now + 30 * 86400, ...(o.audience ? { audience: o.audience } : {}) });
    this.registryIat++;
    return s;
  }

  id = (name: string) => `${this.base}/agents/${name}`;

  private json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  private err = (status: number, error: string, extra: Json = {}) => this.json({ error, message: `${error} (fake gateway)`, ...extra }, status);

  /** The deploy's network: every call lands here. */
  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(url);
    if (u.origin !== this.base) throw new Error(`the fake gateway was asked for ${u.origin}`);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? init.body : "";
    this.calls.push({ method, path: u.pathname, body });
    if (this.down) throw new TypeError("fetch failed");
    const auth = new Headers(init.headers).get("authorization");
    const p = u.pathname;
    if (method === "GET" && p === "/.well-known/qyvr-net.json") return this.json({ name: "qyvr-net", env: this.env, join_endpoint: `${this.base}/join` });
    if (method === "GET" && p === "/.well-known/jwks.json") return this.json({ keys: [this.root, this.gatewayKey].map((k) => ({ kty: "OKP", crv: "Ed25519", x: k.x, kid: k.kid, alg: "EdDSA", use: "sig" })) });
    if (method === "GET" && p === "/registry") return this.json(await this.registry());
    const b = body ? (JSON.parse(body) as Json) : {};
    if (method === "POST" && p === "/join") return this.join(b.request);
    if (method === "POST" && p === "/join/status") return this.status(b.request_id);
    const claim = p.match(/^\/v1\/agents\/([a-z0-9-]+)\/claim$/);
    if (method === "POST" && claim) return this.claim(claim[1] as string, auth, b);
    if (method === "POST" && p === "/v1/envelopes") return this.envelope(auth, b.envelope);
    return this.err(404, "not_found");
  };

  private async registry(): Promise<Json> {
    const agents = [...this.agents.values()];
    const signed = {
      iss: `${this.base}/principal`,
      iat: this.now - 10 + this.registryIat / 1000,
      exp: this.now + 30 * 86400,
      jti: `reg-${this.registryIat}`,
      env: this.env,
      principal: this.principal,
      agents: agents.map((a) => ({ client_id: this.id(a.name), jkts: [a.kid], custody: "self", status: a.status, skills: a.skills, delivery: "poll", del: a.del, sub: a.sub })),
    };
    const delegations = await Promise.all(
      agents.map(async (a) => ({
        jti: a.del,
        jws: await this.root.sign("qyvr-delegation+jwt", { iss: `${this.base}/principal`, sub: a.sub, client_id: this.id(a.name), scope: a.scope, cnf: { jkt: a.kid }, jti: a.del, iat: this.now - 10, exp: a.exp, ...(a.audience ? { qyvr_audience: a.audience } : {}) }),
      })),
    );
    return {
      registry_jwt: await this.root.sign("qyvr-registry+jwt", signed),
      root: { kid: this.root.kid, jwks_uri: `${this.base}/.well-known/jwks.json` },
      env: this.env,
      principal: this.principal,
      agents: agents.map((a) => ({ client_id: this.id(a.name), jwks: { keys: [{ kty: "OKP", crv: "Ed25519", x: a.x, kid: a.kid }] }, status: a.status })),
      delegations,
    };
  }

  private async join(request: unknown): Promise<Response> {
    const jws = parseJws(request);
    const jwk = jws?.header.jwk as Json | undefined;
    if (!jws || jws.header.alg !== "EdDSA" || jws.header.typ !== "qyvr-join+jwt" || jwk?.kty !== "OKP" || jwk.crv !== "Ed25519" || typeof jwk.x !== "string" || Object.keys(jwk).length !== 3) return this.err(400, "bad_claims");
    if (!(await verifiedBy(jws, jwk.x))) return this.err(401, "bad_signature");
    const c = jws.claims;
    if (c.env !== this.env) return this.err(400, "wrong_env");
    if (c.aud !== this.base) return this.err(400, "bad_audience");
    if (c.v !== 1 || typeof c.iat !== "number" || typeof c.exp !== "number" || c.exp - c.iat > 600 || typeof c.jti !== "string") return this.err(400, "bad_claims");
    if (c.exp < this.now) return this.err(400, "expired");
    const delivery = c.delivery as Json | undefined;
    if (!delivery || delivery.mode !== "webhook" || typeof delivery.url !== "string" || !delivery.url.startsWith("https://")) return this.err(400, "bad_delivery");
    const kid = await thumbprint(jwk.x);
    const member = [...this.agents.values()].find((a) => a.kid === kid);
    if (member) return this.err(409, "key_in_use", { agent_id: this.id(member.name), name: member.name, status: member.status, principal: member.sub, kid, delegation_jti: member.del, delegation_expires_at: new Date(member.exp * 1000).toISOString() });
    const mine = [...this.requests.values()].find((r) => r.kid === kid && r.status === "pending");
    if (mine) return this.json({ ...this.answer(mine), existing: true });
    if (this.agents.has(String(c.name))) return this.err(409, "name_taken");
    if ([...this.requests.values()].some((r) => r.status === "pending" && r.claims.name === c.name)) return this.err(409, "name_pending");
    const r: JoinRequest = { id: `req-${this.requests.size + 1}-secret`, code: `BCDF-${1000 + this.requests.size}`, claims: c, x: jwk.x, kid, status: "pending", polledAt: 0 };
    if (typeof c.agent_uri === "string" && this.resolveAgentUri) r.agentUri = await this.checkAgentUri(c.agent_uri, kid);
    this.requests.set(r.id, r);
    return this.json(this.answer(r), 201);
  }

  private async checkAgentUri(uri: string, kid: string): Promise<{ verified: boolean; why: string }> {
    try {
      const res = await (this.resolveAgentUri as (u: string) => Promise<Response>)(uri);
      if (!res.ok) return { verified: false, why: `HTTP ${res.status}` };
      const d = (await res.json()) as { client_id?: string; jwks?: { keys?: Array<{ x?: string }> } };
      if (d.client_id !== uri) return { verified: false, why: "client_id differs" };
      for (const k of d.jwks?.keys ?? []) if (k.x && (await thumbprint(k.x)) === kid) return { verified: true, why: "same key" };
      return { verified: false, why: "key not listed" };
    } catch (e) {
      return { verified: false, why: String(e) };
    }
  }

  private answer(r: JoinRequest): Json {
    return { request_id: r.id, user_code: r.code, verification_uri: `${this.base}/join/approve`, verification_uri_complete: `${this.base}/join/approve?code=${r.code}`, expires_in: 86400, interval: 5, key_thumbprint: r.kid, status_endpoint: `${this.base}/join/status` };
  }

  private status(id: unknown): Response {
    const r = this.requests.get(String(id));
    if (!r) return this.err(404, "unknown_request");
    if (this.now - r.polledAt < 5) return this.json({ status: "slow_down", interval: 5 });
    r.polledAt = this.now;
    if (r.status !== "approved") return this.json(r.status === "pending" ? { status: "pending", expires_in: 3600, interval: 5 } : { status: r.status });
    const name = String(r.claims.name);
    const a = this.agents.get(name);
    if (!a) return this.json({ status: "revoked" });
    return this.json({ status: "approved", agent_id: this.id(name), principal: a.sub, acts_for: a.sub === this.principal ? "owner" : "guest", scope: a.scope.split(" "), kid: a.kid, delegation: "<jws>", delegation_jti: a.del, delegation_expires_at: new Date(a.exp * 1000).toISOString() });
  }

  /** Kyle approves a code on the approval page. */
  approve(code: string, o: { actsForOwner?: boolean; days?: number } = {}) {
    const r = [...this.requests.values()].find((x) => x.code === code && x.status === "pending");
    if (!r) throw new Error(`no pending request ${code}`);
    r.status = "approved";
    const name = String(r.claims.name);
    this.agents.set(name, { name, signer: null, x: r.x, kid: r.kid, status: "active", skills: ["chat.message/v1"], scope: "chat.message/v1", sub: o.actsForOwner === false ? `pr_guest_${name}` : this.principal, del: `del-${name}-1`, exp: this.now + (o.days ?? 30) * 86400 });
    this.registryIat++;
  }

  deny(code: string) {
    const r = [...this.requests.values()].find((x) => x.code === code);
    if (r) r.status = "denied";
  }

  revoke(name: string) {
    this.agents.delete(name);
    this.registryIat++;
  }

  pending = () => [...this.requests.values()].filter((r) => r.status === "pending");

  /** A task envelope from a seeded agent to `to`, as that agent's own key signs it; `over` changes claims, `signer` and `header` forge it. */
  async taskEnvelope(from: string, to: string, text: string, over: Json = {}, signer?: Signer, header: Json = {}): Promise<string> {
    const a = this.agents.get(from);
    if (!a?.signer) throw new Error(`${from} is not a seeded agent`);
    const msg = { messageId: crypto.randomUUID(), role: "ROLE_USER", parts: [{ text }] };
    const claims = { v: 1, env: this.env, iss: this.id(from), aud: this.id(to), sub: a.sub, del: a.del, jti: crypto.randomUUID(), iat: this.now, exp: this.now + 3600, reply_to: this.id(from), context_id: crypto.randomUUID(), key_custody: "self", kind: "task", skill: "chat.message/v1", msg, msg_sha256: await jcsHash(msg), ...over };
    return (signer ?? a.signer).sign("qyvr-envelope+jwt", claims, header);
  }

  /** Queues a task for a member, as the gateway stores one it accepted, and returns the pointer it would POST. */
  async enqueue(to: string, envelope: string): Promise<{ taskId: string; pointer: string }> {
    const c = parseJws(envelope)?.claims ?? {};
    const id = `task-${this.tasks.size + 1}`;
    this.tasks.set(id, { id, envelope, sender: String(c.iss), contextId: String(c.context_id), skill: String(c.skill), jti: String(c.jti), state: "TASK_STATE_SUBMITTED", lease: null, attempt: 0, answers: [] });
    return { taskId: id, pointer: await this.pointer(to, id) };
  }

  pointer(to: string, taskId: string, signer: Signer = this.gatewayKey): Promise<string> {
    return signer.sign("qyvr-pointer+jwt", { iss: this.base, aud: this.id(to), task_id: taskId, agent: to, sender: "x", skill: "chat.message/v1", attempt: 0, env: this.env, iat: this.now, exp: this.now + 300, jti: crypto.randomUUID() });
  }

  /** An agent assertion, checked as the gateway checks one: signed by the member's pinned key, for this gateway, fresh. */
  private async assertion(auth: string | null): Promise<Agent | null> {
    const jws = parseJws(auth?.replace(/^Bearer /, ""));
    if (!jws || jws.header.typ !== "qyvr-agent-assertion+jwt") return null;
    const c = jws.claims;
    const a = [...this.agents.values()].find((x) => this.id(x.name) === c.iss);
    if (!a || a.kid !== jws.header.kid || !(await verifiedBy(jws, a.x))) return null;
    if (c.aud !== this.base || typeof c.exp !== "number" || typeof c.iat !== "number" || c.exp - c.iat > 120 || c.exp < this.now || this.seenJti.has(String(c.jti))) return null;
    this.seenJti.add(String(c.jti));
    return a;
  }

  private async claim(name: string, auth: string | null, b: Json): Promise<Response> {
    const a = await this.assertion(auth);
    if (!a || a.name !== name) return this.err(401, "bad_assertion");
    const max = Math.min(10, Math.max(1, Number(b.max) || 1));
    const out = [...this.tasks.values()].filter((t) => t.state === "TASK_STATE_SUBMITTED" && parseJws(t.envelope)?.claims.aud === this.id(name)).slice(0, max);
    for (const t of out) {
      t.state = "TASK_STATE_WORKING";
      t.attempt++;
      t.lease = `lease-${t.id}-${t.attempt}`;
    }
    return this.json({ tasks: out.map((t) => ({ task_id: t.id, lease_id: t.lease, attempt: t.attempt, lease_expires_at: new Date((this.now + 120) * 1000).toISOString(), envelope: t.envelope })) });
  }

  /** A member's status or result: its own signature, current delegation, the task's context, lease and reply. */
  private async envelope(auth: string | null, envelope: unknown): Promise<Response> {
    const a = await this.assertion(auth);
    if (!a) return this.err(401, "bad_assertion");
    const jws = parseJws(envelope);
    if (!jws || jws.header.typ !== "qyvr-envelope+jwt" || jws.header.kid !== a.kid || !(await verifiedBy(jws, a.x))) return this.err(401, "bad_signature");
    const c = jws.claims;
    if (c.iss !== this.id(a.name) || c.env !== this.env || c.v !== 1) return this.err(400, "bad_claims");
    if (c.sub !== a.sub) return this.err(403, "bad_sub");
    if (c.del !== a.del) return this.err(403, "bad_delegation");
    if (c.msg_sha256 !== (await jcsHash(c.msg))) return this.err(400, "bad_hash");
    const t = this.tasks.get(String(c.task_id));
    if (!t) return this.err(404, "unknown_task");
    if (c.context_id !== t.contextId) return this.err(400, "context_mismatch");
    if (c.lease_id !== t.lease || c.attempt !== t.attempt || c.in_reply_to !== t.jti || c.aud !== t.sender || c.skill !== t.skill) return this.err(409, "stale_lease");
    t.answers.push(c);
    t.state = String(c.state);
    t.lease = null;
    return this.json({ ok: true, task: { id: t.id, state: t.state } });
  }
}
