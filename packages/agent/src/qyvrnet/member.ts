// The deploy's membership of qyvr-net (D-0051; https://net.qyvr.dev/spec/join.md): the join request it signs with its
// own key (`key.ts`) when the owner asks, the approval it waits for, and what the owner's Settings pane is told. The
// owner approves on the gateway's own page, behind their own sign-in, after comparing the fingerprint shown here. The
// `Vault` hosts this over its SQLite; one row holds the state. What the gateway answers is data: a field the pane shows
// is checked first (the approval link must be on the gateway, the fingerprint must be this deploy's key).
import { Inbox, type InboxDeps } from "./inbox.ts";
import { type NetKey, type PublicKey } from "./key.ts";
import { type Refusal, refuse, Registry } from "./registry.ts";

/** The name the deploy asks for: its id is `<gateway>/agents/fletch`. */
export const AGENT_NAME = "fletch";
/** Where the gateway's webhook pointers arrive (`http/net-routes.ts`). */
export const HOOK_PATH = "/qyvr-net/hook";
/** The document the join's `agent_uri` names: the deploy's public key, served on its own hostname. */
export const DOCUMENT_PATH = "/qyvr-net/agent.json";

type Json = Record<string, unknown>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
type State = "not_joined" | "pending" | "joined" | "denied" | "expired" | "revoked" | "refused";

/** `QYVR_NET_GATEWAY` as the https origin it must be, or the deploy's refusal by name (D-0001). */
export function gatewayOf(raw: string | undefined): { ok: true; base: string } | Refusal {
  // An agent-local code, as HOST_IDEA_SHARE_UNAVAILABLE is: qyvr-net is the deploy's own config, not a `HostFeature`.
  const off = (why: string) => refuse("HOST_QYVR_NET_UNAVAILABLE", why);
  if (!raw?.trim()) return off("this deploy has no qyvr-net gateway configured (QYVR_NET_GATEWAY), so it joins nothing and receives nothing");
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.pathname !== "/" || u.search || u.hash || u.username) throw new Error("not an origin");
    return { ok: true, base: u.origin };
  } catch {
    return off("QYVR_NET_GATEWAY is not an https origin such as https://net.qyvr.dev, so this deploy joins nothing");
  }
}

export interface MemberDeps {
  sql: (query: string, ...bindings: unknown[]) => Array<Record<string, unknown>>;
  key: NetKey;
  base: string;
  fetch: Fetch;
  now: () => number;
}

interface Row {
  base: string;
  env: string | null;
  origin: string | null;
  status: string;
  request: string | null;
  answer: Json | null;
  membership: Json | null;
  refusal: { code: string; message: string } | null;
  polled_at: number | null;
  root_kid: string | null;
}

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const parse = (v: unknown) => {
  try {
    return typeof v === "string" ? (JSON.parse(v) as Json) : null;
  } catch {
    return null;
  }
};
const short = (v: unknown, n = 280) => (typeof v === "string" ? v.slice(0, n) : "");
const USER_CODE = /^[A-Z0-9]{2,8}-[A-Z0-9]{2,8}$/;

export class NetMember {
  private readonly deps: MemberDeps;
  private registryInstance?: Registry;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(deps: MemberDeps) {
    this.deps = deps;
  }

  private row(): Row | null {
    const r = this.deps.sql("SELECT base, env, origin, status, request, answer, membership, refusal, polled_at, root_kid FROM qyvr_net WHERE id = 1")[0];
    if (!r || r.base !== this.deps.base) return null;
    return { ...(r as unknown as Row), answer: parse(r.answer), membership: parse(r.membership), refusal: parse(r.refusal) as Row["refusal"] };
  }

  private write(patch: Partial<Record<keyof Row, unknown>>) {
    const cur = this.deps.sql("SELECT base FROM qyvr_net WHERE id = 1")[0];
    if (!cur || cur.base !== this.deps.base) {
      this.deps.sql("DELETE FROM qyvr_net WHERE id = 1");
      this.deps.sql("INSERT INTO qyvr_net (id, base, status, updated_at) VALUES (1, ?, 'not_joined', ?)", this.deps.base, this.deps.now());
    }
    for (const [k, v] of Object.entries(patch)) {
      const val = v !== null && typeof v === "object" ? JSON.stringify(v) : v;
      this.deps.sql(`UPDATE qyvr_net SET ${k} = ?, updated_at = ? WHERE id = 1`, val ?? null, this.deps.now());
    }
  }

  /** The verified-registry reader for this gateway and the network's environment the join recorded. */
  private registry(env: string): Registry {
    this.registryInstance ??= new Registry({
      base: this.deps.base,
      env,
      fetch: this.deps.fetch,
      now: this.deps.now,
      pinnedRoot: () => this.row()?.root_kid ?? null,
      pinRoot: (kid) => this.write({ root_kid: kid }),
    });
    return this.registryInstance;
  }

  /** One thing at a time: a join, a status poll and a sweep of the mailbox never overlap. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  private post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return this.deps.fetch(`${this.deps.base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), redirect: "manual" });
  }

  /**
   * Files the join request, signed with the deploy's own key (made here on first use), asking for the name `fletch`, with
   * the deploy's origin as `agent_uri` and its hook as the webhook. A pending or joined deploy files nothing new.
   */
  join(origin: string): Promise<Json | Refusal> {
    return this.serial(async () => {
      const cur = this.row();
      if (cur?.status === "pending" || cur?.status === "approved") return this.view();
      if (cur?.status === "revoked") return refuse("QYVR_NET_REVOKED", "this deploy was removed from qyvr-net, and its name stays taken; it cannot join again under it");
      let o: URL;
      try {
        o = new URL(origin);
      } catch {
        return refuse("QYVR_NET_ORIGIN_INVALID", "the deploy's address could not be read");
      }
      if (o.protocol !== "https:") return refuse("QYVR_NET_ORIGIN_INVALID", "qyvr-net delivers only to a public https address, and this deploy is not served on one");
      const discovery = await this.getJson("/.well-known/qyvr-net.json");
      if (!discovery || discovery.name !== "qyvr-net" || !isStr(discovery.env)) return refuse("QYVR_NET_GATEWAY_UNREACHABLE", "the gateway's description could not be read, so nothing was filed");
      const env = discovery.env;
      const pub = await this.deps.key.publicKey();
      if (!pub.ok) return pub;
      const now = Math.floor(this.deps.now() / 1000);
      // The signed request is kept before it is sent: a lost answer is asked for again with the same bytes while they are valid.
      let request = cur?.request && cur.env === env && cur.status === "filing" ? cur.request : null;
      const kept = request ? parse(atob(request.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/") ?? "")) : null;
      if (!request || !kept || Number(kept.exp) < now + 30) {
        const claims = {
          v: 1,
          env,
          aud: this.deps.base,
          iat: now,
          exp: now + 600,
          jti: crypto.randomUUID(),
          name: AGENT_NAME,
          display_name: "fletch",
          description: "A personal agent on its owner's own deploy. It holds every task it receives for its owner to decide.",
          agent_uri: `${o.origin}${DOCUMENT_PATH}`,
          delivery: { mode: "webhook", url: `${o.origin}${HOOK_PATH}` },
        };
        const signed = await this.deps.key.sign("qyvr-join+jwt", claims);
        if (!signed.ok) return signed;
        request = signed.jws;
      }
      this.write({ env, origin: o.origin, status: "filing", request, refusal: null });
      let res: Response;
      let body: Json | null;
      try {
        res = await this.post("/join", { request });
        body = (await res.json().catch(() => null)) as Json | null;
      } catch {
        return refuse("QYVR_NET_GATEWAY_UNREACHABLE", "the join request was not answered; asking again sends the same request");
      }
      if (res.status === 409 && body?.error === "key_in_use") return this.approved(body, pub.key);
      if (!res.ok || !body) {
        this.write({ status: "refused", request: null, refusal: { code: isStr(body?.error) ? body.error : `HTTP_${res.status}`, message: short(body?.message) } });
        return this.view();
      }
      const approve = this.onGateway(body.verification_uri_complete);
      if (!isStr(body.request_id) || !isStr(body.user_code) || !USER_CODE.test(body.user_code) || body.key_thumbprint !== pub.key.kid || !approve) {
        this.write({ status: "refused", request: null, refusal: { code: "QYVR_NET_ANSWER_INVALID", message: "the gateway's answer did not name this deploy's key and an approval page on the gateway" } });
        return this.view();
      }
      const expires = this.deps.now() + Math.max(0, Number(body.expires_in) || 0) * 1000;
      this.write({ status: "pending", request: null, polled_at: this.deps.now(), answer: { request_id: body.request_id, user_code: body.user_code, approve, expires_at: expires, interval: Number(body.interval) || 5 } });
      return this.view();
    });
  }

  /** An approval link the pane may show: on the gateway's own origin, or null. */
  private onGateway(v: unknown): string | null {
    try {
      const u = new URL(String(v));
      return u.origin === this.deps.base ? u.href : null;
    } catch {
      return null;
    }
  }

  private async getJson(path: string): Promise<Json | null> {
    try {
      const r = await this.deps.fetch(`${this.deps.base}${path}`, { headers: { accept: "application/json" }, redirect: "manual" });
      return r.ok ? ((await r.json()) as Json) : null;
    } catch {
      return null;
    }
  }

  /** Records an approved membership after checking it names this deploy's key and an agent of this gateway. */
  private approved(a: Json, pub: PublicKey): Promise<Json> {
    const ok = a.kid === pub.kid && isStr(a.agent_id) && a.agent_id === `${this.deps.base}/agents/${AGENT_NAME}` && isStr(a.principal) && isStr(a.delegation_jti);
    if (!ok) {
      this.write({ status: "refused", request: null, refusal: { code: "QYVR_NET_ANSWER_INVALID", message: "the approval did not name this deploy's key and the name fletch" } });
      return this.view();
    }
    const membership = { agent_id: a.agent_id, principal: a.principal, delegation_jti: a.delegation_jti, kid: a.kid, acts_for: a.acts_for === "owner" ? "owner" : "guest", delegation_expires_at: short(a.delegation_expires_at, 40) };
    this.write({ status: "approved", request: null, membership });
    return this.view();
  }

  /** Asks the gateway whether a pending request was decided, no faster than the interval it gave. */
  private async poll(): Promise<void> {
    const cur = this.row();
    if (cur?.status !== "pending" || !cur.answer) return;
    const interval = Math.max(5, Number(cur.answer.interval) || 5) * 1000;
    if (cur.polled_at && this.deps.now() - cur.polled_at < interval) return;
    this.write({ polled_at: this.deps.now() });
    let s: Json | null;
    try {
      s = (await (await this.post("/join/status", { request_id: cur.answer.request_id })).json()) as Json;
    } catch {
      return;
    }
    if (s?.status === "approved") {
      const pub = await this.deps.key.existing();
      if (pub) await this.approved(s, pub);
    } else if (s?.status === "denied" || s?.status === "expired" || s?.status === "revoked") this.write({ status: s.status });
    else if (s?.status === "pending" || s?.status === "slow_down") this.write({ answer: { ...cur.answer, interval: Number(s.interval) || cur.answer.interval } });
  }

  /** The pane's view: the state, the public key's fingerprint, the code and link while pending, the membership once joined. */
  async view(): Promise<Json> {
    const cur = this.row();
    const pub = await this.deps.key.existing();
    const out: Json = { ok: true, gateway: this.deps.base, name: AGENT_NAME, state: "not_joined" as State, ...(pub ? { fingerprint: pub.kid, publicKey: pub.x } : {}) };
    if (!cur) return out;
    if (cur.status === "pending" && cur.answer) {
      const expired = Number(cur.answer.expires_at) < this.deps.now();
      return { ...out, state: expired ? "expired" : "pending", ...(expired ? {} : { pending: { userCode: cur.answer.user_code, approveUrl: cur.answer.approve, expiresAt: cur.answer.expires_at } }) };
    }
    if (cur.status === "approved" && cur.membership) {
      const m = cur.membership;
      const live = await this.standing(String(m.agent_id), cur.env ?? "");
      if (live.revoked) return { ...out, state: "revoked" };
      return { ...out, state: "joined", joined: { agentId: m.agent_id, actsFor: m.acts_for, until: live.until ?? m.delegation_expires_at, status: live.status ?? "active", checked: live.checked }, tasks: this.inbox(cur).recent() };
    }
    if (cur.status === "refused") return { ...out, state: "refused", refusal: cur.refusal };
    if (cur.status === "denied" || cur.status === "expired" || cur.status === "revoked") return { ...out, state: cur.status };
    return out;
  }

  /** The joined deploy as the signed registry has it now: removed, or active or expired with its delegation's end. */
  private async standing(agentId: string, env: string): Promise<{ revoked?: true; until?: string; status?: string; checked: boolean }> {
    const reg = await this.registry(env).load(true);
    if ("code" in reg) return { checked: false };
    const entry = reg.signed.agents.find((a) => a?.client_id === agentId);
    if (!entry) return { revoked: true, checked: true };
    const d = await this.registry(env).delegation(reg, entry.del);
    return { checked: true, status: String(entry.status), ...(d && typeof d.exp === "number" ? { until: new Date(d.exp * 1000).toISOString() } : {}) };
  }

  /** The owner opened the pane: a pending request is asked about (at its interval), and waiting work is collected. */
  refresh(): Promise<Json> {
    return this.serial(async () => {
      await this.poll();
      const cur = this.row();
      if (cur?.status === "approved") await this.inbox(cur).sweep();
      return this.view();
    });
  }

  /** A webhook pointer arrived: it is checked as signed by the gateway for this deploy, then the mailbox is swept. */
  wake(pointer: string): Promise<{ ok: true } | Refusal> {
    return this.serial(async () => {
      const cur = this.row();
      if (!cur?.env || (cur.status !== "pending" && cur.status !== "approved")) return refuse("QYVR_NET_NOT_JOINED", "this deploy has not asked to join qyvr-net");
      if (!(await this.registry(cur.env).verifyPointer(pointer, `${this.deps.base}/agents/${AGENT_NAME}`))) return refuse("QYVR_NET_POINTER_INVALID", "the pointer is not signed by this gateway for this deploy");
      await this.poll();
      const now = this.row();
      if (now?.status === "approved") await this.inbox(now).sweep();
      return { ok: true };
    });
  }

  /** The document `agent_uri` names (join.md, CIMD-shaped): the deploy's public key, once it has one; null before. */
  async document(uri: string): Promise<Json | null> {
    const pub = await this.deps.key.existing();
    if (!pub) return null;
    return { client_id: uri, client_name: "fletch", jwks: { keys: [{ kty: "OKP", crv: "Ed25519", x: pub.x, kid: pub.kid, alg: "EdDSA", use: "sig" }] } };
  }

  private inbox(cur: Row): Inbox {
    const m = cur.membership as Json;
    const deps: InboxDeps = {
      sql: this.deps.sql,
      key: this.deps.key,
      base: this.deps.base,
      env: cur.env ?? "",
      me: { agentId: String(m.agent_id), principal: String(m.principal), del: String(m.delegation_jti) },
      registry: this.registry(cur.env ?? ""),
      post: (path, body, headers) => this.post(path, body, headers),
      now: this.deps.now,
    };
    return new Inbox(deps);
  }
}
