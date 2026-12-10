// A person's mail, in the `Person` object's SQLite (M6.1): the secure-reply tokens their agent minted,
// the messages already received (by sha256 of the raw message, so a redelivery shows nothing twice)
// and the chat mail lands in. Inbound mail is external content: it reaches the chat inside a fence,
// with only code-written words outside it, and nothing in it grants or changes anything (AD-6).
//
// A secure-reply token is minted for each message the agent sends and rides in its Reply-To; a reply
// carrying a live token lands in the chat that sent the message, marked verified only when it comes
// from the address the message went to. Any other mail lands in the person's mail chat, unverified.
import { fence } from "../context/fence.ts";
import type { DroppedPart, MailAttachment, ParsedMail } from "../mail/mime.ts";
import { findOneTimeCodes, replaceCodes } from "../vault/otp.ts";
import { LEVEL_WORDS, levelOf, type MailAuth, type MailLevel, MailTrust, OUTCOMES, UNCONFIRMED_OWNER_WORDS } from "./mail-trust.ts";

export const TOKEN_TTL_MS = 30 * 86_400_000;

/** The sender as the record shows it outside any fence: a plain address, else only its domain, so no quoted words get out. */
const recordedSender = (sender: string) => {
  if (ADDRESS.test(sender)) return sender;
  const domain = sender.slice(sender.lastIndexOf("@") + 1);
  return /^[a-z0-9.-]{1,253}$/.test(domain) ? `an address at ${domain}` : "an address that could not be read";
};

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS mail_tokens (token TEXT PRIMARY KEY, chat TEXT NOT NULL, counterpart TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mail_in (digest TEXT PRIMARY KEY, kind TEXT NOT NULL, chat TEXT NOT NULL, verified INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mail_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`;

export interface InboundMail {
  /** Which of the person's two addresses it came to. */
  kind: "agent" | "person";
  token?: string;
  /** The envelope sender, as the platform received it. */
  from: string;
  digest: string;
  message: ParsedMail;
  /** The platform's sender check (P18, B-P18-10); without one no mail is the person's own request. */
  auth?: MailAuth;
}

export type ReceiveResult = { ok: true; duplicate: boolean; chatId: string; verified: boolean; level?: MailLevel } | { ok: false; code: string; reason: string };

export interface OutboundMail {
  to: string;
  subject: string;
  text: string;
  /** The chat the message is sent from; replies come back to it. */
  chatId: string;
  inReplyTo?: string;
}

export interface MailOutService {
  send(input: { person: string; name?: string; to: string; subject: string; text: string; replyToken?: string; inReplyTo?: string }): Promise<{ ok: true; messageId: string } | { ok: false; code: string; reason: string }>;
}

export interface PersonMailDeps {
  person: string;
  /** The person's display name from the tenant file, when it has one. */
  name?: string;
  now(): number;
  openChat(): Promise<{ ok: true; chatId: string } | { ok: false; code: string }>;
  ownsChat(chatId: string): boolean;
  notify(chatId: string, n: { id: string; source: string; text: string; person: string }): Promise<{ ok: true; duplicate: boolean } | { ok: false; code: string; reason: string }>;
  mailOut: MailOutService;
  /**
   * Hands the person's own request, mailed from a verified address with the sender check passed, to the chat as their
   * message (P18, B-P18-11); the chat starts its turn. Without it such mail is shown as a notice, like any other.
   */
  admit?(chatId: string, m: { id: string; text: string }): Promise<{ ok: boolean; code?: string }>;
  /** Keeps a one-time code found in the mail as a short-lived credential (M13); without it every code is withheld from the chat. */
  holdCode?(code: string, source: string): Promise<{ ok: true; ref: string } | { ok: false; code: string; reason: string }>;
  /**
   * Keeps the mail's attachments in the person's attachments table, pointing at the notice (M24.3): each
   * checked, stored and read, or dropped with its code and words. Without it every attachment is dropped, and said.
   */
  attachments?(m: { chatId: string; noticeId: string; items: MailAttachment[]; dropped: DroppedPart[] }): Promise<{ kept: Array<{ name: string; line: string }>; dropped: DroppedPart[] }>;
}

/** The mail chat's sentence about the attachments (M24.3): counts and codes in code's words, each file's line fenced. */
export function attachmentWords(kept: Array<{ line: string }>, dropped: DroppedPart[], source: string): string {
  const n = kept.length + dropped.length;
  if (!n) return "";
  const codes = [...new Set(dropped.map((d) => d.code))].join(", ");
  const sentence = ` It carried ${n} attachment${n > 1 ? "s" : ""}: ${kept.length} kept${dropped.length ? `, ${dropped.length} not kept (${codes})` : ""}.`;
  const lines = [...kept.map((k) => `Kept: ${k.line}`), ...dropped.map((d) => `Not kept: ${d.words} (${d.code})`)];
  return `${sentence}\n${fence(source, lines.join("\n"))}`;
}

type Raw = Record<string, SqlStorageValue>;
const ADDRESS = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export class PersonMail {
  private readonly storage: Pick<DurableObjectStorage, "sql">;
  private readonly deps: PersonMailDeps;
  readonly trust: MailTrust;

  constructor(storage: Pick<DurableObjectStorage, "sql">, deps: PersonMailDeps) {
    this.storage = storage;
    this.deps = deps;
    this.trust = new MailTrust(storage.sql, () => deps.now());
  }

  private get sql(): Pick<SqlStorage, "exec"> {
    return this.storage.sql;
  }

  /** The chat mail without a live reply token lands in, or null before the first such mail; opens nothing. */
  mailChatId(): string | null {
    const kept = this.sql.exec<Raw>("SELECT value FROM mail_meta WHERE key = 'chat'").toArray()[0];
    return kept ? String(kept.value) : null;
  }

  /** The chat mail without a live reply token lands in, opened on first use. */
  private async mailChat(): Promise<{ ok: true; chatId: string } | { ok: false; code: string; reason: string }> {
    const kept = this.mailChatId();
    if (kept) return { ok: true, chatId: kept };
    const opened = await this.deps.openChat();
    if (!opened.ok) return { ok: false, code: opened.code, reason: "the mail chat could not be opened" };
    this.sql.exec("INSERT INTO mail_meta (key, value) VALUES ('chat', ?) ON CONFLICT(key) DO NOTHING", opened.chatId);
    return { ok: true, chatId: String((this.sql.exec<Raw>("SELECT value FROM mail_meta WHERE key = 'chat'").toArray()[0] as Raw).value) };
  }

  async receive(m: InboundMail): Promise<ReceiveResult> {
    const seen = this.sql.exec<Raw>("SELECT chat, verified FROM mail_in WHERE digest = ?", m.digest).toArray()[0];
    if (seen) return { ok: true, duplicate: true, chatId: String(seen.chat), verified: Number(seen.verified) === 1 };
    const now = this.deps.now();
    const sender = m.from.trim().toLowerCase();
    const token = m.kind === "agent" && m.token ? this.sql.exec<Raw>("SELECT chat, counterpart, expires_at FROM mail_tokens WHERE token = ?", m.token).toArray()[0] : undefined;
    const live = token && Number(token.expires_at) > now && this.deps.ownsChat(String(token.chat));
    let chatId: string;
    if (live) chatId = String(token.chat);
    else {
      const chat = await this.mailChat();
      if (!chat.ok) return chat;
      chatId = chat.chatId;
    }
    const verified = !!live && String(token.counterpart) === sender;
    const status = !m.token ? "" : verified ? " It is a reply to a message your agent sent, from the address it went to." : " It carries a reply token that is not valid for this sender, so treat it as unverified.";
    const where = m.kind === "agent" ? "your agent's mail address" : "your platform mailbox";
    const msg = m.message;
    const shown = [`From: ${msg.from || sender}`, `Envelope sender: ${sender}`, `Subject: ${msg.subject}`, ...(msg.date ? [`Date: ${msg.date}`] : []), "", msg.unreadable ? `(This message has no readable text: ${msg.unreadable}.)` : msg.text].join("\n");
    const noticeId = `mail:${m.digest.slice(0, 32)}`;
    const items = msg.attachments ?? [];
    const unread = msg.dropped ?? [];
    const files = !items.length && !unread.length
      ? { kept: [], dropped: [] }
      : this.deps.attachments
        ? await this.deps.attachments({ chatId, noticeId, items, dropped: unread }).catch((e) => ({ kept: [], dropped: [...unread, ...items.map((a) => ({ name: a.name, code: "ATTACHMENT_STORE_FAILED", words: `${a.name} could not be kept (${String((e as Error)?.message ?? e).slice(0, 120)}).` }))] }))
        : { kept: [], dropped: [...unread, ...items.map((a) => ({ name: a.name, code: "ATTACHMENTS_UNAVAILABLE", words: `${a.name} was not kept: attachments cannot be kept here.` }))] };
    const domain = sender.split("@")[1] ?? "unknown";
    // The level is code's, from the envelope sender, the platform's check and the reply token; never from the text. The
    // check vouches for the From header's domain, so the person's own needs both addresses to be the verified one.
    // Only mail to the agent's own address can be the person's request, as Muse's is: mail the person copies to their
    // platform mailbox on its way to someone else is never an instruction.
    // The From address is the reader's, taken from the raw header: an encoded word or a second address gives none.
    const level = levelOf({ ownerVerified: m.kind === "agent" && msg.fromAddress === sender && this.trust.isOwner(sender), auth: m.auth, threadReply: verified });
    // Owner mail is admitted as the person's own message only where the host can admit it; one value decides both
    // the text codes are found in and the branch that shows it, so their offsets always land where they were found.
    const admit = level === "owner" ? this.deps.admit : undefined;
    // A one-time code never reaches the chat: it is kept in the Vault and the mail shows its reference (M13). Codes are
    // found, held and replaced in the one text the chat is given, so each offset lands where it was found.
    const given = admit ? `Subject: ${msg.subject}\n\n${msg.unreadable ? `(This message has no readable text: ${msg.unreadable}.)` : msg.text}` : shown;
    const found = findOneTimeCodes(given);
    const refs = await Promise.all(found.map(async (f) => (this.deps.holdCode ? await this.deps.holdCode(f.code, sender).then((r) => (r.ok ? r.ref : null), () => null) : null)));
    const held = refs.filter((r): r is string => r !== null);
    const codes = !found.length
      ? ""
      : ` It carried ${found.length} one-time code${found.length > 1 ? "s" : ""}${held.length ? `, kept for ten minutes as ${held.map((r) => `[credential:${r}]`).join(", ")}; the person approves each use for one site in settings, and only browse_fill with field verification_code types it` : ""}${held.length < found.length ? `; ${found.length - held.length} could not be kept and ${found.length - held.length > 1 ? "were" : "was"} withheld` : ""}.`;
    const filesLine = attachmentWords(files.kept, files.dropped, `mail-attachments:${domain}`);
    let r: { ok: true; duplicate: boolean } | { ok: false; code: string; reason: string };
    if (admit) {
      // The person's own request: their words, unfenced, as a message of theirs that starts a turn (B-P18-11).
      const text = `[mail from your verified address ${sender}] ${LEVEL_WORDS.owner}${codes}${filesLine}\n${replaceCodes(given, found, refs)}`;
      const admitted = await admit(chatId, { id: noticeId, text });
      r = admitted.ok ? { ok: true, duplicate: false } : { ok: false, code: admitted.code ?? "MAIL_ADMIT_FAILED", reason: "the chat did not take the mail" };
    } else {
      const words = level === "untrusted" && this.trust.isOwner(sender) ? UNCONFIRMED_OWNER_WORDS : LEVEL_WORDS[level];
      const text = `Mail arrived at ${where}.${status} ${words}${codes}${filesLine}\n${fence(`mail:${domain}`, replaceCodes(shown, found, refs))}`;
      r = await this.deps.notify(chatId, { id: noticeId, source: `mail:${m.kind}`, text, person: this.deps.person });
    }
    if (!r.ok) return { ok: false, code: r.code, reason: r.reason };
    // A second delivery of the same mail may have passed the check above while this one waited: only the first records it.
    // A redelivery after a restart that the chat already showed is still the first here, so it is recorded then.
    const first = !this.sql.exec("SELECT 1 FROM mail_in WHERE digest = ?", m.digest).toArray().length;
    this.sql.exec("INSERT INTO mail_in (digest, kind, chat, verified, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(digest) DO NOTHING", m.digest, m.kind, chatId, verified ? 1 : 0, now);
    if (first) this.trust.record({ mail: noticeId, level, outcome: level === "owner" ? "handed_to_chat" : "shown_to_person", summary: `Mail from ${recordedSender(sender)} landed in the ${chatId === this.mailChatId() ? "mail chat" : "chat it replies to"}.`, by: "code" });
    return { ok: true, duplicate: r.duplicate || !first, chatId, verified, level };
  }

  /** Sends as the person's agent from one of their chats; the platform adds the label, this mints the reply token. */
  async send(by: string, m: OutboundMail): Promise<{ ok: true; messageId: string; replyToken: string } | { ok: false; code: string; reason: string }> {
    if (by !== this.deps.person) return { ok: false, code: "MAIL_NOT_OWNER", reason: "an agent sends mail only for its own person" };
    if (!this.deps.ownsChat(m.chatId)) return { ok: false, code: "CHAT_NOT_OWNER", reason: "mail is sent from one of the person's own chats" };
    const to = String(m.to ?? "").trim().toLowerCase();
    if (!ADDRESS.test(to)) return { ok: false, code: "MAIL_RECIPIENT_INVALID", reason: "one recipient address" };
    const now = this.deps.now();
    const replyToken = hex(crypto.getRandomValues(new Uint8Array(16)));
    this.sql.exec("INSERT INTO mail_tokens (token, chat, counterpart, expires_at, created_at) VALUES (?, ?, ?, ?, ?)", replyToken, m.chatId, to, now + TOKEN_TTL_MS, now);
    const r = await this.deps.mailOut.send({
      person: this.deps.person, ...(this.deps.name ? { name: this.deps.name } : {}), to, subject: m.subject, text: m.text, replyToken, ...(m.inReplyTo ? { inReplyTo: m.inReplyTo } : {}),
    });
    if (!r.ok) {
      this.sql.exec("DELETE FROM mail_tokens WHERE token = ?", replyToken);
      return r;
    }
    return { ok: true, messageId: r.messageId, replyToken };
  }

  /** One entry the agent appends to a mail's record (B-P18-12): only for a mail received here, with a known outcome. */
  appendRecord(r: { mail: string; outcome: string; summary: string }): { ok: true } | { ok: false; code: string; reason: string } {
    const level = this.trust.levelFor(r.mail);
    if (!level) return { ok: false, code: "MAIL_RECORD_UNKNOWN", reason: `${r.mail} is not a mail received here` };
    if (!(OUTCOMES as readonly string[]).includes(r.outcome)) return { ok: false, code: "MAIL_RECORD_OUTCOME_INVALID", reason: "handled, reviewed_no_action or needs_attention" };
    if (!r.summary.trim()) return { ok: false, code: "MAIL_RECORD_SUMMARY_MISSING", reason: "say what was done or found" };
    this.trust.record({ mail: r.mail, level, outcome: r.outcome, summary: r.summary, by: "agent" });
    return { ok: true };
  }

  /**
   * The person's own addresses from settings (B-P18-09): `add` mails a code to that address alone and returns nothing
   * of it; `verify` takes the code the person typed. A host without mail refuses before a code is minted.
   */
  async owners(call: { op: "list" } | { op: "add"; address: unknown } | { op: "verify"; address: unknown; code: unknown } | { op: "remove"; address: unknown }) {
    if (call.op === "list") return { ok: true as const, owners: this.trust.owners() };
    if (call.op === "verify") return this.trust.verify(call.address, call.code);
    if (call.op === "remove") return this.trust.remove(call.address);
    const added = await this.trust.add(call.address);
    if (!added.ok) return added;
    const sent = await this.deps.mailOut.send({ person: this.deps.person, to: added.address, subject: "Your code to verify this address", text: `Enter ${added.code} in your agent's settings to verify ${added.address} as your own. It works for 30 minutes. Nobody, your agent included, will ever ask you for it.` });
    if (!sent.ok) {
      this.trust.drop(added.address);
      return sent;
    }
    return { ok: true as const, address: added.address, state: "pending" as const };
  }
}

export type MailTrustCall = { op: "records"; limit?: number } | { op: "append"; mail: string; outcome: string; summary: string } | Parameters<PersonMail["owners"]>[0];

/** The mail record and the person's own addresses (P18), for the person alone; adding one needs the host's mail. */
export async function runMailTrustCall(mail: PersonMail, hostMail: { ok: false; code: string; reason: string } | null, person: string, requester: string, call: MailTrustCall) {
  if (requester !== person) return { ok: false as const, code: "MAIL_NOT_OWNER", reason: "a person's mail is theirs alone" };
  if (call.op === "records") return { ok: true as const, records: mail.trust.records(call.limit) };
  if (call.op === "append") return mail.appendRecord(call);
  if (call.op === "add" && hostMail) return hostMail;
  return mail.owners(call);
}
