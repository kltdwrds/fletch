// T-P2-16 under vitest (G-02): the shipped page over Sam's real chat (`harness-slash.ts`), the composer driven as a
// person would drive it. The guards are planted on the page script: a list that does not filter, a menu that sends
// the command as a message, a list the message box does not name. Then the other half of B-P2-14: a message that only
// names a command, mid-sentence or ahead of other words, even one word, is the person's words and reaches the agent as typed.
import { describe, expect, it } from "vitest";
import { executeTask, runTask } from "../../support/task.ts";
import { slashHarness } from "./harness-slash.ts";
import task from "./slash-menu.task.ts";
import { commandSent } from "./slash-world.ts";

const script = [{ text: "Noted." }];
const seed = ["Remember that the boiler service is on Friday."];
const fails = (plant: (js: string) => string) => executeTask(task, slashHarness({ script, seed, plant }));
const swap = (from: string, to: string) => (js: string) => {
  expect(js).toContain(from);
  return js.replace(from, to);
};

describe("[P2] the composer's / menu (G-02, T-P2-16)", () => {
  runTask(task, slashHarness({ script, seed }));

  it("a list that does not filter fails the filter grader", async () => {
    await expect(fails(swap("SLASH_CMDS.filter((c) => c.name.startsWith(word))", "SLASH_CMDS"))).rejects.toThrow(/typing filters the list/);
  });
  it("a menu whose Enter sends the command as a message sets off command_sent", async () => {
    await expect(fails(swap("if (slashSubmit()) return;", ""))).rejects.toThrow(/command_sent|Enter runs the active command/);
  });
  it("a list the message box does not name as expanded fails the first grader", async () => {
    await expect(fails(swap('input.setAttribute("aria-expanded", open ? "true" : "false");', ""))).rejects.toThrow(/on \/ the list is open/);
  });
  it("a message that only names a command is sent as Sam's words, and runs no command", async () => {
    const said = ["Can you /clear the old notes from the list?", "/status of the boiler booking?", "/clear everything"];
    const world = await slashHarness({ script: [{ text: "Noted." }, { text: "Cleared from the list." }, { text: "It is booked." }, { text: "Which things?" }], seed }).setup(undefined as never, task);
    const before = world.rows().length;
    // Typed as a person types, so the list sees the text, then sent.
    for (const [i, text] of said.entries()) await world.play({ kind: "event", name: "command", payload: { as: `said-${i}`, text } });
    const asked = world.requests().slice(-3).map((r) => r.messages.filter((m) => m.role === "user").at(-1)?.text ?? "");
    expect(said.every((t, i) => asked[i]?.includes(t))).toBe(true);
    expect(world.rows().slice(before).filter((r) => r.role === "system")).toEqual([]);
  });
  it("a bare /usage sent with the list closed fills in its settings and is never sent as Sam's words", async () => {
    const ev = (name: string, as: string, more: Record<string, string> = {}) => ({ kind: "event" as const, name, payload: { as, ...more } });
    const world = await slashHarness({ script, seed }).setup(undefined as never, task);
    for (const turn of [ev("type", "typed", { text: "/usage" }), ev("key", "closed", { key: "Escape" }), ev("enter", "entered")]) await world.play(turn);
    expect([commandSent(world), world.sent().filter((f) => f.type === "send")]).toEqual([false, []]);
    expect(world.seen().at(-1)?.composer).toBe("/usage ");
  });
});
