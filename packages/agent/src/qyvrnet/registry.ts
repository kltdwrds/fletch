// What arrives from qyvr-net is checked against documents the network's root key signed, and nothing else (join.md
// section 6, envelope-v1): the signed registry, the root-signed delegations it names, and the gateway's own key for a
// webhook pointer. The gateway already checked a task, but a member need not trust it: an envelope that does not verify
// here is refused, whatever the gateway said. Keys are found only in the registry, never at a URL an envelope names.
import { jcsHash, type Jws, parseJws, thumbprint, verifiedBy } from "./jws.ts";

export type Refusal = { ok: false; code: string; reason: string };
export const refuse = (code: string, reason: string): Refusal => ({ ok: false, code, reason });

type Json = Record<string, unknown>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** One verified copy of `/registry`: the signed payload, the unsigned parts used only to find keys and delegations. */
export interface SignedRegistry {
  iat: number;
  signed: Json & { env: string; exp: number; principal: string; agents: Json[] };
  agents: Json[];
  delegations: Array<{ jti: string; jws: string }>;
  rootX: string;
  rootKid: string;
}

export interface RegistryDeps {
  base: string;
  env: string;
  fetch: Fetch;
  now: () => number;
  /** The root key's id pinned on first use, and how to pin it. */
  pinnedRoot: () => string | null;
  pinRoot: (kid: string) => void;
}

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const seconds = (ms: number) => ms / 1000;

async function getJson(f: Fetch, url: string): Promise<Json | null> {
  try {
    const r = await f(url, { headers: { accept: "application/json" }, cache: "no-store" } as RequestInit);
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Json) : null;
  } catch {
    return null;
  }
}

/** The gateway's published keys by kid, each checked to be its own thumbprint. */
async function jwks(deps: RegistryDeps): Promise<Map<string, string> | null> {
  const j = await getJson(deps.fetch, `${deps.base}/.well-known/jwks.json`);
  if (!j || !Array.isArray(j.keys)) return null;
  const out = new Map<string, string>();
  for (const k of j.keys as Json[]) {
    if (k?.kty === "OKP" && k.crv === "Ed25519" && isStr(k.x) && isStr(k.kid) && (await thumbprint(k.x)) === k.kid) out.set(k.kid, k.x);
  }
  return out;
}

const edAlg = (h: Json) => (h.alg === "EdDSA" || h.alg === "Ed25519") && h.crit === undefined;

export class Registry {
  private readonly deps: RegistryDeps;
  private newest: SignedRegistry | null = null;

  constructor(deps: RegistryDeps) {
    this.deps = deps;
  }

  /** The newest verified registry (the highest `iat` seen), fetched again when `fresh` or when none is held. */
  async load(fresh = false): Promise<SignedRegistry | Refusal> {
    if (this.newest && !fresh) return this.newest;
    const r = await this.read();
    // A fresh read that fails drops the copy held: nothing is verified against a registry that could not be confirmed now.
    if ("code" in r) this.newest = null;
    return r;
  }

  private async read(): Promise<SignedRegistry | Refusal> {
    const reg = await getJson(this.deps.fetch, `${this.deps.base}/registry`);
    const keys = await jwks(this.deps);
    if (!reg || !keys) return refuse("QYVR_NET_GATEWAY_UNREACHABLE", "the registry or the network's keys could not be read from the gateway");
    const root = reg.root as Json | undefined;
    const jws = parseJws(reg.registry_jwt);
    const rootKid = isStr(root?.kid) ? root.kid : "";
    const pinned = this.deps.pinnedRoot();
    if (pinned && pinned !== rootKid) return refuse("QYVR_NET_REGISTRY_UNVERIFIED", "the registry names another root key than the one this deploy pinned");
    const rootX = keys.get(rootKid);
    if (!jws || !rootX || !edAlg(jws.header) || jws.header.typ !== "qyvr-registry+jwt" || !(await verifiedBy(jws, rootX))) return refuse("QYVR_NET_REGISTRY_UNVERIFIED", "the registry is not signed by the network's root key");
    const s = jws.claims as SignedRegistry["signed"];
    if (s.env !== this.deps.env) return refuse("QYVR_NET_REGISTRY_UNVERIFIED", `the registry is for ${String(s.env)}, not ${this.deps.env}`);
    if (!Array.isArray(s.agents) || !isStr(s.principal) || typeof s.exp !== "number") return refuse("QYVR_NET_REGISTRY_UNVERIFIED", "the signed registry is missing its agents or principal");
    if (!pinned) this.deps.pinRoot(rootKid);
    const iat = typeof s.iat === "number" ? s.iat : 0;
    const copy: SignedRegistry = {
      iat,
      signed: s,
      agents: Array.isArray(reg.agents) ? (reg.agents as Json[]) : [],
      delegations: Array.isArray(reg.delegations) ? (reg.delegations as Array<{ jti: string; jws: string }>) : [],
      rootX,
      rootKid,
    };
    if (!this.newest || iat >= this.newest.iat) this.newest = copy;
    return this.newest;
  }

  /** A root-signed delegation by its jti, verified, with its claims; null when it is missing or does not verify. */
  async delegation(reg: SignedRegistry, jti: unknown): Promise<Json | null> {
    const d = reg.delegations.find((x) => x?.jti === jti);
    const jws = d ? parseJws(d.jws) : null;
    if (!jws || !edAlg(jws.header) || jws.header.typ !== "qyvr-delegation+jwt" || !(await verifiedBy(jws, reg.rootX))) return null;
    return jws.claims.jti === jti ? jws.claims : null;
  }

  /**
   * A task envelope sent to `me`, verified as join.md section 6 does, or the refusal saying which check failed. An
   * expiry is looked at again against a freshly fetched registry before it is refused, since a renewal moves `exp`.
   */
  async verifyTask(raw: unknown, me: string): Promise<{ ok: true; claims: Json; actsForOwner: boolean } | Refusal> {
    const first = await this.verifyWith(raw, me, false);
    if (first.ok || first.code !== "QYVR_NET_DELEGATION_EXPIRED") return first;
    return this.verifyWith(raw, me, true);
  }

  private async verifyWith(raw: unknown, me: string, fresh: boolean): Promise<{ ok: true; claims: Json; actsForOwner: boolean } | Refusal> {
    const r = await this.load(fresh);
    if ("code" in r) return r;
    const now = seconds(this.deps.now());
    if (r.signed.exp < now) return fresh ? refuse("QYVR_NET_REGISTRY_UNVERIFIED", "the signed registry has expired") : refuse("QYVR_NET_DELEGATION_EXPIRED", "the registry copy has expired");
    const jws = parseJws(raw) as Jws | null;
    if (!jws || !edAlg(jws.header) || jws.header.typ !== "qyvr-envelope+jwt") return refuse("QYVR_NET_ENVELOPE_INVALID", "it is not a signed qyvr envelope");
    const h = jws.header;
    const p = jws.claims;
    // 1. The sender's key is pinned in its signed entry.
    const entry = r.signed.agents.find((a) => a?.client_id === p.iss);
    const listed = r.agents.find((a) => a?.client_id === p.iss) as { jwks?: { keys?: Json[] } } | undefined;
    const key = listed?.jwks?.keys?.find((k) => k?.kid === h.kid);
    if (entry?.status === "expired") return refuse("QYVR_NET_DELEGATION_EXPIRED", "the sender's delegation has expired");
    if (!entry || entry.status !== "active" || !key || !isStr(key.x) || !(entry.jkts as unknown[] | undefined)?.includes(h.kid) || (await thumbprint(key.x)) !== h.kid) return refuse("QYVR_NET_SENDER_UNKNOWN", "the sender's key is not pinned in the signed registry");
    if (!(await verifiedBy(jws, key.x))) return refuse("QYVR_NET_SIGNATURE_BAD", "the envelope's signature does not match the sender's pinned key");
    // 2. For this network, for this deploy, current, and its message is the one hashed.
    if (p.v !== 1 || p.env !== this.deps.env || p.aud !== me || p.kind !== "task") return refuse("QYVR_NET_ENVELOPE_INVALID", "the envelope is not a task for this deploy on this network");
    if (!(typeof p.exp === "number" && p.exp > now - 60) || !(typeof p.iat === "number" && p.iat <= now + 60)) return refuse("QYVR_NET_ENVELOPE_INVALID", "the envelope has expired or is not valid yet");
    if (p.msg !== undefined && p.msg_sha256 !== (await jcsHash(p.msg))) return refuse("QYVR_NET_ENVELOPE_INVALID", "msg_sha256 does not match the message");
    // 3. Its delegation is the one its signed entry names, root-signed, current, for this key.
    if (p.del !== entry.del) return refuse("QYVR_NET_DELEGATION_INVALID", "del is not the sender's current delegation");
    const dc = await this.delegation(r, entry.del);
    const jkts = dc ? [(dc.cnf as Json | undefined)?.jkt, ...((dc.qyvr_jkts as unknown[]) ?? [])] : [];
    if (!dc || dc.client_id !== p.iss || !jkts.includes(h.kid)) return refuse("QYVR_NET_DELEGATION_INVALID", "no root-signed delegation covers this sender's key");
    if (typeof dc.exp !== "number" || dc.exp < now) return refuse("QYVR_NET_DELEGATION_EXPIRED", "the sender's delegation has expired");
    // 4. sub is the delegation's, and a new task's skill is one this deploy accepts from this sender.
    if (p.sub !== dc.sub) return refuse("QYVR_NET_DELEGATION_INVALID", "sub does not match the sender's delegation");
    const actsForOwner = dc.sub === r.signed.principal;
    const mine = r.signed.agents.find((a) => a?.client_id === me);
    const skills = (mine?.skills as unknown[] | undefined) ?? [];
    const scope = typeof dc.scope === "string" ? dc.scope.split(" ") : [];
    const offered = (mine?.offered_to_owner as unknown[] | undefined) ?? [];
    if (!p.task_id && !(skills.includes(p.skill) && (scope.includes(p.skill as string) || (actsForOwner && offered.includes(p.skill))))) return refuse("QYVR_NET_SKILL_NOT_ALLOWED", "this sender may not send this deploy that skill");
    // 5. A delegation for the owner's agents only starts tasks with agents that act for the owner.
    if (!p.task_id && dc.qyvr_audience === "owner") {
      const md = mine ? await this.delegation(r, mine.del) : null;
      if (!md || md.sub !== r.signed.principal) return refuse("QYVR_NET_AUDIENCE_NOT_ALLOWED", "this sender may start tasks only with the owner's agents");
    }
    return { ok: true, claims: p, actsForOwner };
  }

  /** A webhook pointer (join.md section 5): signed by a key the gateway publishes, from this gateway, for `me`, current. */
  async verifyPointer(raw: unknown, me: string): Promise<boolean> {
    const jws = parseJws(raw);
    if (!jws || !edAlg(jws.header) || jws.header.typ !== "qyvr-pointer+jwt" || !isStr(jws.header.kid)) return false;
    const x = (await jwks(this.deps))?.get(jws.header.kid);
    const c = jws.claims;
    const now = seconds(this.deps.now());
    return !!x && (await verifiedBy(jws, x)) && c.iss === this.deps.base && c.aud === me && typeof c.exp === "number" && c.exp > now - 60;
  }
}
