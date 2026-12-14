// T-P1-01 under vitest: the F10 harness with the fake model scripted "react 👍 on the win and a tool call, then words".
import { describe } from "vitest";
import { runTask } from "../../support/task.ts";
import task from "./win-reaction-with-work.task.ts";
import { p1Harness, react } from "./harness.ts";

describe("[F20] P1 reactions: a reaction on a win, set beside work, stored and drawn", () => {
  runTask(
    task,
    p1Harness({
      script: [{ toolCalls: [react("👍"), { name: "calendar_list", arguments: {} }] }, { text: "Well done! Your week: the walk on Saturday, the dentist on Tuesday, so Sunday is free for a drive." }],
    }),
  );
});
