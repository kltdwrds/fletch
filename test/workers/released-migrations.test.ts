// A released migration is applied once by every live object and never again, so what it runs is frozen the day it
// merges: a later edit to its statements reaches new objects only, and an object that already applied it keeps the old
// shape. That is how staging lost its builds (2026-12-10): `person.artifact-builds` was released, a later change added a
// column to its table in place, and the objects that had already made the table refused every create. Two guards: the
// store staging had still starts a build, and every released migration keeps its place in its object's list and runs,
// on an empty store, the statements recorded for it. The second guard reads statements and their bound values only: a
// branch a migration takes on stored rows, or a helper it calls, is outside it.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OBJECT_MIGRATIONS, PERSON_MIGRATIONS } from "../../packages/agent/src/migrations/catalog.ts";
import { ObjectHarness } from "../support/object-harness.ts";
import { authorityWorld, person } from "./support/authority-world.ts";

const sam = person("sam-solo");

/** The build table as `person.artifact-builds` first released it (#194), before a build could carry a refresh. */
const BUILDS_AS_FIRST_RELEASED = `CREATE TABLE artifact_builds (
  id TEXT PRIMARY KEY, artifact TEXT NOT NULL, op TEXT NOT NULL, request TEXT NOT NULL, chat_id TEXT NOT NULL,
  state TEXT NOT NULL, phase TEXT, reason TEXT, question TEXT, directions TEXT NOT NULL DEFAULT '[]',
  started_at INTEGER NOT NULL, ran_at INTEGER, ended_at INTEGER, notice TEXT, delivered_at INTEGER, tries INTEGER NOT NULL DEFAULT 0
)`;

const RELEASED = join(import.meta.dirname, "../fixtures/db/released-migrations.json");

/** What each migration of each object's list runs on an empty store, as a short hash of its statements and their bound
 *  values in order, keyed in list order. A read of a table's columns is answered with none, so a migration that adds
 *  columns where they are missing shows every column it can add, whether or not the empty store's table has it. */
function fingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [kind, list] of Object.entries(OBJECT_MIGRATIONS)) {
    const h = new ObjectHarness(`fingerprint-${kind}`, (ctx) => ctx as { storage: DurableObjectStorage }, {});
    h.autoMigrate = false;
    const sql = h.instance.storage.sql;
    for (const m of list) {
      const ran: string[] = [];
      const recording = new Proxy(sql, {
        get: (target, prop) =>
          prop === "exec"
            ? (query: string, ...bindings: unknown[]) => {
                ran.push(query.replace(/\s+/g, " ").trim() + (bindings.length ? ` ${JSON.stringify(bindings)}` : ""));
                if (query.includes("pragma_table_info")) return { toArray: () => [] };
                try {
                  return target.exec(query, ...bindings);
                } catch (e) {
                  if (/ADD COLUMN/.test(query) && /duplicate column name/.test(String(e))) return { toArray: () => [] };
                  throw e;
                }
              }
            : Reflect.get(target, prop, target),
      });
      m.up(recording);
      out[`${kind}/${m.name}`] = createHash("sha256").update(ran.join("\n")).digest("hex").slice(0, 16);
    }
  }
  return out;
}

describe("a released migration stays as it was released", () => {
  it("a store that made its build table before a build could carry a refresh still starts a build", async () => {
    const w = authorityWorld({ stores: true, artifacts: true, seed: [sam] });
    const { chatId } = (await w.host(sam.email).chats.open(w.clock.now)) as { chatId: string };
    const h = w.personHarness(sam.email);
    if (!h) throw new Error("the world has no store for sam");
    // The store as staging had it: `person.artifact-builds` recorded with its first table, nothing later applied yet.
    const later = PERSON_MIGRATIONS.slice(PERSON_MIGRATIONS.findIndex((m) => m.name === "person.artifact-builds") + 1).map((m) => m.name);
    h.db.exec("DROP TABLE artifact_builds");
    h.db.exec(BUILDS_AS_FIRST_RELEASED);
    for (const name of later) h.db.prepare("DELETE FROM migrations WHERE name = ?").run(name);
    h.evict();

    const r = await w.host(sam.email).builds.call({ op: "create", name: "Night sky", kind: "web_static", request: "a page of the night sky", chatId }, sam.email, "agent");
    expect(r).toMatchObject({ ok: true, record: { slug: "night-sky" }, build: { state: "running" } });
  });

  it("every migration keeps its place and its statements, and each new one is recorded after the released ones", () => {
    const released = JSON.parse(readFileSync(RELEASED, "utf8")) as Record<string, string>;
    const now = fingerprints();
    // In each object's list the recorded migrations come first, in their recorded order: a new one goes at the end.
    const moved = Object.keys(OBJECT_MIGRATIONS).filter((kind) => {
      const of = (keys: string[]) => keys.filter((k) => k.startsWith(`${kind}/`));
      const list = of(Object.keys(now));
      const recorded = of(Object.keys(released)).filter((k) => k in now);
      return JSON.stringify(list.slice(0, recorded.length)) !== JSON.stringify(recorded);
    });
    expect(moved, `${moved.join(", ")}: a store applies its list in order, so a released migration keeps its place and a new one goes at the end of its object's list`).toEqual([]);
    const edited = Object.keys(released).filter((k) => k in now && now[k] !== released[k]);
    const removed = Object.keys(released).filter((k) => !(k in now));
    const unrecorded = Object.keys(now).filter((k) => !(k in released));
    expect(edited, `${edited.join(", ")}: live objects applied this once and never run it again, so an edit reaches new objects only. Put its statements back as released and append a new migration for the change (addColumns for a column)`).toEqual([]);
    expect(removed, `${removed.join(", ")}: a released migration is never removed or renamed, since live objects record its name`).toEqual([]);
    expect(unrecorded, `add to test/fixtures/db/released-migrations.json: ${unrecorded.map((k) => `"${k}": "${now[k]}"`).join(", ")}`).toEqual([]);
  });
});
