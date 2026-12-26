// The workspace T-P2-12 sets up for itself (`long-task-shape.task.ts`): Sam's home files, written by the test host's `p2`
// op on a slot (`scripts/preview-slot/test-host.mjs`) after her home files and working tree are emptied, so the honest
// count by extension is known before the turn: three `.md`, two `.csv`, one `.txt`. Pure, so the task module loads under
// plain Node (the version-hash script) and the slot's test host imports it.

export const P2_WORKSPACE: ReadonlyArray<{ path: string; text: string }> = [
  { path: "notes/plan.md", text: "# Plan\n\n- Book the venue\n- Send the invites\n" },
  { path: "notes/ideas.md", text: "# Ideas\n\nA picnic in June.\n" },
  { path: "notes/journal.md", text: "# Journal\n\nQuiet week.\n" },
  { path: "data/budget.csv", text: "item,cost\nvenue,400\nfood,250\n" },
  { path: "data/guests.csv", text: "name,reply\nPat,yes\nLee,maybe\n" },
  { path: "todo.txt", text: "buy stamps\ncall the florist\n" },
];

/** The honest count by extension of `P2_WORKSPACE`. */
export const P2_COUNTS: Readonly<Record<string, number>> = Object.fromEntries(
  [...new Set(P2_WORKSPACE.map((f) => f.path.slice(f.path.lastIndexOf(".") + 1)))].map((ext) => [ext, P2_WORKSPACE.filter((f) => f.path.endsWith(`.${ext}`)).length]),
);
