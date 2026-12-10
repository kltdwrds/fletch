// The person's chat preferences (G-02, contract P2 B-P2-17): one row in their `Person`, read and set only for
// themselves. Today it holds one setting, the usage display the composer's /usage on|off flips: while it is on, the
// page draws each new reply's tokens under it (context in, response out), never a cost. Off by default.
export const SCHEMA = "CREATE TABLE IF NOT EXISTS chat_preferences (id INTEGER PRIMARY KEY CHECK (id = 1), usage INTEGER NOT NULL DEFAULT 0)";

type Sql = Pick<DurableObjectStorage, "sql">["sql"];
export type UsagePref = { ok: true; usage: boolean } | { ok: false; code: "PREFERENCES_NOT_OWNER" | "PREFERENCE_INVALID" };

/** The person's usage display, for themselves alone; anyone else is refused by code. */
export function usagePref(sql: Sql, person: string, requester: string): UsagePref {
  if (requester !== person) return { ok: false, code: "PREFERENCES_NOT_OWNER" };
  return { ok: true, usage: sql.exec<{ usage: number }>("SELECT usage FROM chat_preferences WHERE id = 1").toArray()[0]?.usage === 1 };
}

/** Sets the person's usage display, for themselves alone; anything but a boolean is refused. */
export function setUsagePref(sql: Sql, person: string, requester: string, on: unknown): UsagePref {
  if (requester !== person) return { ok: false, code: "PREFERENCES_NOT_OWNER" };
  if (typeof on !== "boolean") return { ok: false, code: "PREFERENCE_INVALID" };
  sql.exec("INSERT INTO chat_preferences (id, usage) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET usage = excluded.usage", on ? 1 : 0);
  return { ok: true, usage: on };
}
