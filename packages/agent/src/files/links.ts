// Signed links to a person's files (M24.3, spec P3 "Out"). Two kinds, both decided here, in the
// person's own object, on every use:
// - A download or preview link on M23.4's read route (`/app/file/raw?path=&exp=&sig=`): HMAC-signed
//   over the path and its expiry with a key only this person's object holds, short-lived, and served
//   only together with the owner's session. Another member's session reaches their own object, whose
//   key never signed the link, so it is refused (LINK_INVALID) whatever the link says.
// - A public share link (`/hooks/share/<id>.<sig>`), made only after the person's fresh approval card
//   (`render/tools.ts`, `share_document`): served without a session until its expiry, then refused
//   (SHARE_EXPIRED); bound to the content approved, so a file changed since is refused (SHARE_CHANGED).
// - An artifact's public share (P4 delta 7) is a row in the same table and the same door: its path is
//   `artifact:<id>`, its content the version last shared, and it lasts until revoked (`UNTIL_REVOKED`). It is signed
//   over its id and artifact alone, so sharing again moves the one link to the version live then; the page is
//   served by the artifact record (`artifactPages`), with its script and an opaque origin (`share-routes.ts`).
// The signing key is 32 random bytes made on first use and kept in this object's SQLite: nothing in
// the repository or the environment signs a link, and offboarding's purge of the object ends them all.
import { type BytesResult, type FilesRefusal, type PersonFiles, parseFilePath } from "./store.ts";
import { type JournalSink, journaledRevoke } from "./journaled.ts";

/** How long a download or preview link lasts: long enough to open it, short enough not to keep. */
export const LINK_TTL_MS = 5 * 60_000;
/** A share link's default and longest life, in minutes: a day, and a week. */
export const SHARE_DEFAULT_MINUTES = 24 * 60;
export const SHARE_MAX_MINUTES = 7 * 24 * 60;

/** A share's life in words: whole hours as hours, anything else as minutes. */
export function lifeWords(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}
/** The public path a share link is served on: under the hooks app's Access bypass (`scripts/platform/access.ts`). */
export const SHARE_PATH = /^\/hooks\/share\/([0-9a-f]{32}\.[0-9a-f]{64})$/;
/** Where the tenant bucket keeps which person a share id belongs to; the person's object still decides. */
export const SHARE_POINTER_PREFIX = "shares/";

export type LinkCode = "LINK_INVALID" | "LINK_EXPIRED" | "SHARE_INVALID" | "SHARE_UNKNOWN" | "SHARE_EXPIRED" | "SHARE_CHANGED";
export type LinkRefusal = { ok: false; code: LinkCode; reason: string };
export type LinkResult = { ok: true; path: string; url: string; expiresAt: number } | FilesRefusal;
export type ShareResult = { ok: true; id: string; path: string; url: string; expiresAt: number } | FilesRefusal | LinkRefusal;
export type ServedResult = Extract<BytesResult, { ok: true }> | FilesRefusal | LinkRefusal;
/** One of the owner's shares as the store holds it (F101, B-P11-13): its id, file and expiry; `expired` when it no longer opens. */
export interface ShareRow { id: string; path: string; createdAt: number; expiresAt: number; expired: boolean }
export type ShareListResult = { ok: true; shares: ShareRow[] } | FilesRefusal;
export type RevokeResult = { ok: true; id: string; path: string } | FilesRefusal | LinkRefusal;
/** An artifact share's path in `shares`: the artifact's id after this prefix. */
export const ARTIFACT_SHARE = "artifact:";
/** An artifact share's expiry: it lasts until it is revoked (B-P4-15). The largest time a Date holds. */
export const UNTIL_REVOKED = 8_640_000_000_000_000;
/** Where an artifact share's page comes from: the record's version whose bytes hash to `sha256`, and its slug. */
export interface ArtifactPages {
  page(artifact: string, sha256: string): Promise<{ bytes: Uint8Array; slug: string } | null>;
  slug(artifact: string): string | null;
}
/** A shared file, or a shared artifact's page (`artifact: true`), which is served with its script running. */
export type SharedResult = (Extract<BytesResult, { ok: true }> & { artifact?: true }) | FilesRefusal | LinkRefusal;
/** A share id as the store makes it: 32 hex characters. */
export const SHARE_ID = /^[0-9a-f]{32}$/;

export const SCHEMA = `CREATE TABLE IF NOT EXISTS link_key (id INTEGER PRIMARY KEY CHECK (id = 1), key BLOB NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, path TEXT NOT NULL, sha256 TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`;

const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((b) => Number.parseInt(b, 16)));
const refuse = (code: LinkCode, reason: string): LinkRefusal => ({ ok: false, code, reason });

/** The share id a token names, for routing to its person; null when the token is not one. */
export function shareIdOf(token: string): string | null {
  return /^([0-9a-f]{32})\.[0-9a-f]{64}$/.exec(token)?.[1] ?? null;
}

export class PersonLinks {
  private readonly sql: SqlStorage;
  private readonly files: PersonFiles;
  private readonly bucket: R2Bucket;
  private readonly now: () => number;
  private keyPromise?: Promise<CryptoKey>;
  /** The artifact record, set by the Person that holds both (P4 delta 7). */
  artifactPages?: ArtifactPages;

  constructor(storage: Pick<DurableObjectStorage, "sql">, files: PersonFiles, bucket: R2Bucket, now: () => number) {
    this.sql = storage.sql;
    this.files = files;
    this.bucket = bucket;
    this.now = now;
  }

  private get owner(): string {
    return this.files.owner;
  }

  /** This object's clock, which a journal row of a share's end is stamped with (F101). */
  at(): number {
    return this.now();
  }

  /** The person's signing key, made once and never leaving this object. */
  private key(): Promise<CryptoKey> {
    this.keyPromise ??= (async () => {
      let raw = this.sql.exec<{ key: ArrayBuffer }>("SELECT key FROM link_key WHERE id = 1").toArray()[0]?.key;
      if (!raw) {
        const fresh = crypto.getRandomValues(new Uint8Array(32));
        this.sql.exec("INSERT INTO link_key (id, key, created_at) VALUES (1, ?, ?)", fresh, this.now());
        raw = fresh.buffer;
      }
      return crypto.subtle.importKey("raw", new Uint8Array(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    })();
    return this.keyPromise;
  }

  private async sign(...parts: string[]): Promise<string> {
    return hex(new Uint8Array(await crypto.subtle.sign("HMAC", await this.key(), enc.encode(parts.join("\n")))));
  }

  private async verify(sig: string, ...parts: string[]): Promise<boolean> {
    if (!/^[0-9a-f]{64}$/.test(sig)) return false;
    return crypto.subtle.verify("HMAC", await this.key(), unhex(sig), enc.encode(parts.join("\n")));
  }

  /** A short-lived download or preview link to one of the owner's files, for the owner alone. */
  async link(input: { path: string; download?: boolean }, requester: string): Promise<LinkResult> {
    const file = await this.files.readBytes({ path: input.path }, requester);
    if (!file.ok) return file;
    const expiresAt = this.now() + LINK_TTL_MS;
    const sig = await this.sign("raw", this.owner, file.path, String(expiresAt));
    const url = `/app/file/raw?path=${encodeURIComponent(file.path)}&exp=${expiresAt}&sig=${sig}${input.download ? "&download=1" : ""}`;
    return { ok: true, path: file.path, url, expiresAt };
  }

  /** A signed link presented with the owner's session: the signature, then the expiry, then the file. */
  async linked(input: { path: string; exp: string; sig: string }, requester: string): Promise<ServedResult> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner opens their files" };
    const path = parseFilePath(input.path);
    const exp = Number(input.exp);
    if (path === null || !/^[0-9]{1,15}$/.test(input.exp) || !(await this.verify(input.sig, "raw", this.owner, path, input.exp))) return refuse("LINK_INVALID", "this link was not made for you, or was changed");
    if (exp <= this.now()) return refuse("LINK_EXPIRED", "this link has expired; open the file from the Library for a new one");
    return this.files.readBytes({ path }, requester);
  }

  /**
   * A short-lived link to one of the owner's attachments (M24.3), with the same key under its own kind, so a
   * file's link never opens an attachment or the other way round. The caller has had the row decided first.
   */
  async attachmentLink(id: string, download: boolean, requester: string): Promise<{ ok: true; url: string; expiresAt: number } | FilesRefusal> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner opens their attachments" };
    const expiresAt = this.now() + LINK_TTL_MS;
    const sig = await this.sign("attachment", this.owner, id, String(expiresAt));
    return { ok: true, url: `/app/attachments/${encodeURIComponent(id)}?exp=${expiresAt}&sig=${sig}${download ? "&download=1" : ""}`, expiresAt };
  }

  /** An attachment link presented with the owner's session: the signature, then the expiry. */
  async attachmentLinked(input: { id: string; exp: string; sig: string }, requester: string): Promise<{ ok: true } | LinkRefusal | FilesRefusal> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner opens their attachments" };
    if (!/^[0-9]{1,15}$/.test(input.exp) || !(await this.verify(input.sig, "attachment", this.owner, input.id, input.exp))) return refuse("LINK_INVALID", "this link was not made for you, or was changed");
    if (Number(input.exp) <= this.now()) return refuse("LINK_EXPIRED", "this link has expired; open the attachment again for a new one");
    return { ok: true };
  }

  /** Offboarding's purge (M24.3): every share's pointer in the tenant bucket, the share rows and the key; how many shares went. */
  async purgeAll(): Promise<number> {
    const ids = this.sql.exec<{ id: string }>("SELECT id FROM shares").toArray().map((r) => r.id);
    for (const id of ids) await this.bucket.delete(`${SHARE_POINTER_PREFIX}${id}`);
    this.sql.exec("DELETE FROM shares");
    this.sql.exec("DELETE FROM link_key");
    this.keyPromise = undefined;
    return ids.length;
  }

  /**
   * A public share link to one of the owner's files, bound to its content now. Only `share_document`
   * calls this, and only once the person's fresh approval card has run it (`chat/gate.ts`).
   */
  async share(input: { path: string; minutes?: number }, requester: string): Promise<ShareResult> {
    const file = await this.files.readBytes({ path: input.path }, requester);
    if (!file.ok) return file;
    const minutes = Math.min(SHARE_MAX_MINUTES, Math.max(1, Math.round(Number(input.minutes ?? SHARE_DEFAULT_MINUTES)) || SHARE_DEFAULT_MINUTES));
    const id = hex(crypto.getRandomValues(new Uint8Array(16)));
    const expiresAt = this.now() + minutes * 60_000;
    const sig = await this.sign("share", id, file.path, file.sha256, String(expiresAt));
    // The pointer only routes a public request to this object; the row below and the signature decide.
    const put = await this.bucket.put(`${SHARE_POINTER_PREFIX}${id}`, JSON.stringify({ person: this.owner }), { customMetadata: { expires_at: String(expiresAt) } });
    if (!put) return { ok: false, code: "FILES_UNAVAILABLE", reason: "the store refused the share's record" };
    this.sql.exec("INSERT INTO shares (id, path, sha256, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", id, file.path, file.sha256, this.now(), expiresAt);
    return { ok: true, id, path: file.path, url: `/hooks/share/${id}.${sig}`, expiresAt };
  }

  /**
   * The one public link to an artifact (P4 delta 7), pinned to the version whose bytes hash to `sha256`: made the first
   * time, and moved to that version when shared again, so the same link serves the version last shared. Only the
   * record's `share` calls this, after the person's ask (the agent's `artifact_share` card, or their own Share).
   */
  async shareArtifact(artifact: string, sha256: string, requester: string): Promise<{ ok: true; id: string; url: string; moved: boolean } | FilesRefusal> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner shares their artifacts" };
    const path = `${ARTIFACT_SHARE}${artifact}`;
    const had = this.sql.exec<{ id: string }>("SELECT id FROM shares WHERE path = ?", path).toArray()[0];
    const id = had?.id ?? hex(crypto.getRandomValues(new Uint8Array(16)));
    if (had) this.sql.exec("UPDATE shares SET sha256 = ? WHERE id = ?", sha256, id);
    else {
      const put = await this.bucket.put(`${SHARE_POINTER_PREFIX}${id}`, JSON.stringify({ person: this.owner }));
      if (!put) return { ok: false, code: "FILES_UNAVAILABLE", reason: "the store refused the share's record" };
      // Another first share of it landed while this one wrote: the page keeps that one link, and this pointer goes.
      const raced = this.sql.exec<{ id: string }>("SELECT id FROM shares WHERE path = ?", path).toArray()[0];
      if (raced) {
        this.sql.exec("UPDATE shares SET sha256 = ? WHERE id = ?", sha256, raced.id);
        await this.bucket.delete(`${SHARE_POINTER_PREFIX}${id}`).catch(() => undefined);
        return { ok: true, id: raced.id, url: `/hooks/share/${raced.id}.${await this.sign("artifact-share", raced.id, path)}`, moved: true };
      }
      this.sql.exec("INSERT INTO shares (id, path, sha256, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", id, path, sha256, this.now(), UNTIL_REVOKED);
    }
    return { ok: true, id, url: `/hooks/share/${id}.${await this.sign("artifact-share", id, path)}`, moved: Boolean(had) };
  }

  /** The artifact a share id is the link to, or null for a file's share or no share. */
  artifactOfShare(id: string): string | null {
    const path = this.sql.exec<{ path: string }>("SELECT path FROM shares WHERE id = ?", id).toArray()[0]?.path;
    return path?.startsWith(ARTIFACT_SHARE) ? path.slice(ARTIFACT_SHARE.length) : null;
  }

  /** A share's path as the person and the agent know it: a file's own, or `artifact:<slug>`. */
  private named(path: string): string {
    if (!path.startsWith(ARTIFACT_SHARE)) return path;
    const id = path.slice(ARTIFACT_SHARE.length);
    return `${ARTIFACT_SHARE}${this.artifactPages?.slug(id) ?? id}`;
  }

  /** Ends every public link to an artifact (P4 delta 8: a delete ends its shares); the ids it ended. */
  endArtifactShares(artifact: string): Promise<string[]> {
    return this.endSharesOf(`${ARTIFACT_SHARE}${artifact}`);
  }

  /** Whether an artifact has a public link now. */
  artifactShared(artifact: string): boolean {
    return this.sql.exec("SELECT 1 FROM shares WHERE path = ?", `${ARTIFACT_SHARE}${artifact}`).toArray().length > 0;
  }

  /** The owner's shares, newest first, each with its file and expiry (F101, B-P11-13); refused to anyone but the owner. */
  async list(requester: string): Promise<ShareListResult> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner lists their shares" };
    const now = this.now();
    const rows = this.sql.exec<{ id: string; path: string; created_at: number; expires_at: number }>("SELECT id, path, created_at, expires_at FROM shares ORDER BY created_at DESC, id").toArray();
    return { ok: true, shares: rows.map((r) => ({ id: r.id, path: this.named(r.path), createdAt: r.created_at, expiresAt: r.expires_at, expired: r.expires_at <= now })) };
  }

  /**
   * Ends one of the owner's shares (F101, B-P11-12, delta 6): the R2 pointer, then the row, so its public path answers
   * exactly as a share that never existed (`SHARE_UNKNOWN`). The file is untouched. A share that is not the owner's,
   * or no longer exists, is refused `SHARE_UNKNOWN`; only an answer of `ok` says it was revoked.
   */
  async revoke(id: string, requester: string): Promise<RevokeResult> {
    if (requester !== this.owner) return { ok: false, code: "FILES_NOT_OWNER", reason: "only the owner revokes their shares" };
    if (!SHARE_ID.test(id)) return refuse("SHARE_UNKNOWN", "no share of yours has that id");
    const row = this.sql.exec<{ path: string }>("SELECT path FROM shares WHERE id = ?", id).toArray()[0];
    if (!row) return refuse("SHARE_UNKNOWN", "no share of yours has that id");
    await this.bucket.delete(`${SHARE_POINTER_PREFIX}${id}`);
    this.sql.exec("DELETE FROM shares WHERE id = ?", id);
    return { ok: true, id, path: this.named(row.path) };
  }

  /** Ends every share of one path (F101, delta 7: a delete ends its shares); the ids it ended. */
  async endSharesOf(path: string): Promise<string[]> {
    const ids = this.sql.exec<{ id: string }>("SELECT id FROM shares WHERE path = ?", path).toArray().map((r) => r.id);
    for (const id of ids) {
      await this.bucket.delete(`${SHARE_POINTER_PREFIX}${id}`);
      this.sql.exec("DELETE FROM shares WHERE id = ?", id);
    }
    return ids;
  }

  /** A public request for a share, with no session: the token, the row, the expiry, then the content approved. */
  async shared(token: string): Promise<SharedResult> {
    const m = /^([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(token);
    if (!m) return refuse("SHARE_INVALID", "this is not a share link");
    const row = this.sql.exec<{ path: string; sha256: string; expires_at: number }>("SELECT path, sha256, expires_at FROM shares WHERE id = ?", m[1] as string).toArray()[0];
    if (!row) return refuse("SHARE_UNKNOWN", "no such share");
    if (row.path.startsWith(ARTIFACT_SHARE)) {
      if (!(await this.verify(m[2] as string, "artifact-share", m[1] as string, row.path))) return refuse("SHARE_INVALID", "this share link was changed");
      const page = await this.artifactPages?.page(row.path.slice(ARTIFACT_SHARE.length), row.sha256);
      if (!page) return refuse("SHARE_UNKNOWN", "no such share");
      return { ok: true, path: `${page.slug}.html`, sha256: row.sha256, size: page.bytes.byteLength, bytes: page.bytes, mediaType: "text/html; charset=utf-8", artifact: true };
    }
    if (!(await this.verify(m[2] as string, "share", m[1] as string, row.path, row.sha256, String(row.expires_at)))) return refuse("SHARE_INVALID", "this share link was changed");
    if (row.expires_at <= this.now()) return refuse("SHARE_EXPIRED", "this share link has expired");
    const file = await this.files.readBytes({ path: row.path }, this.owner);
    if (!file.ok) return file;
    if (file.sha256 !== row.sha256) return refuse("SHARE_CHANGED", "the file changed after it was shared; it is not shown");
    return file;
  }
}

/** The `Person`'s one entry for documents and links (M24.3), so its RPC surface grows by one method. */
export type DocumentCall =
  | { op: "save"; path: string; text?: string; base64?: string; mediaType: string }
  | { op: "link"; path: string; download?: boolean }
  | { op: "linked"; path: string; exp: string; sig: string }
  | { op: "share"; path: string; minutes?: number }
  | { op: "shares" }
  | { op: "revoke"; id: string };

/**
 * The calls the chat makes on the owner's Person. `journal` is the Ledger's (F101): a revoke writes one content-free
 * `files.unshare` row through `journaledRevoke`, the agent acting.
 */
export async function documentCall(files: PersonFiles, links: PersonLinks, requester: string, call: DocumentCall, journal?: JournalSink) {
  const writer = `agent:${requester}`;
  switch (call?.op) {
    case "save":
      if (typeof call.text === "string") return files.write({ path: call.path, text: call.text }, { requester, writer });
      return files.writeBytes({ path: call.path, bytes: Uint8Array.from(atob(String(call.base64 ?? "")), (c) => c.charCodeAt(0)), mediaType: String(call.mediaType) }, { requester, writer });
    case "link":
      return links.link({ path: call.path, download: call.download === true }, requester);
    case "linked":
      return links.linked({ path: String(call.path ?? ""), exp: String(call.exp ?? ""), sig: String(call.sig ?? "") }, requester);
    case "share":
      return links.share({ path: call.path, ...(call.minutes !== undefined ? { minutes: call.minutes } : {}) }, requester);
    case "shares":
      return links.list(requester);
    case "revoke":
      return journaledRevoke({ links, journal }, String(call.id ?? ""), requester, "agent");
    default:
      return { ok: false as const, code: "FILES_PATH_INVALID" as const, reason: "no such document call" };
  }
}

/** Routes a public share token to the person whose object holds it; that object decides everything else. */
export async function routeShare(token: string, bucket: R2Bucket, read: (person: string, token: string) => Promise<SharedResult>): Promise<SharedResult> {
  const id = shareIdOf(token);
  if (!id) return refuse("SHARE_INVALID", "this is not a share link");
  const pointer = await bucket.get(`${SHARE_POINTER_PREFIX}${id}`);
  let person: unknown;
  try {
    person = pointer ? (JSON.parse(await pointer.text()) as { person?: unknown }).person : undefined;
  } catch {
    person = undefined;
  }
  if (typeof person !== "string" || !person) return refuse("SHARE_UNKNOWN", "no such share");
  return read(person, token);
}
