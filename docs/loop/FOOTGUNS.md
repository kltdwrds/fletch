# Footguns

One line per trap the loop has fallen into, each with its fix and where it was seen. The orchestrator adds a line
after any incident; the reviewer reads it on every PR (`REVIEWER.md`). Newest last. A line whose fix became a check is deleted, the check named in its commit.

- Several suites on one machine time out and read as failures: run each suite on its own runner or orb
  (2026-11-08 run, F56, F59, F70, F90, F100).
- A prompt-dependent tier-2 run scored on a declared tree goes stale when main moves before the merge: rerun on the
  merged tree (2026-11-08, F81 against F71's speech line).
- A task's setup line and the slot's seeded path drift apart: read the grader's path from the task file, not the
  contract prose (2026-11-09, F102, T-P11-17).
- A contract's code and the shipped code disagree: the task files and shipped tests win and the contract prose is
  corrected (2026-11-09, F74, Q62).
- A gate piped into tail, head or grep hides its exit status: write the log, echo the exit, then read the log
  (AGENTS.md, Commands).
- Parallel PRs each green against an older main can land a pair nobody tested together: require branches to be up to
  date before merge, or use a merge queue (2026-12-09 plan review).
- Green CI is fresh stores only: a change that leans on a shape older rows or older tables lack passes every test and
  breaks the object that already exists. The thread that ships reads staging after its merge (AGENTS.md, In an orb).
  The one form seen so far, an edit to a released migration, is a check (2026-12-10, staging's builds after #201).
- Opening a deleted Muse chat's address lands on Kyle's main chat, so a send that follows goes there: check that the
  address is the throwaway chat's before every send in a UAT, and stop the run if it is not (2026-12-11, P6's UAT).
- Muse has no `/settings` route: at phone width it draws the home page and the owner's chat list. Read any Muse address
  as text before screenshotting it, and capture nothing that shows the list (2026-12-11, P12's UAT).
- `pnpm verify` and a push (its pre-push `pnpm check`) at once run a 3 GB orb out of memory: the push is killed and the
  suite's browser tests time out. Run one at a time (2026-12-11, P6's UAT).
- `pnpm redact` blanks every value of a `.json` file, so a UAT's `fletch.json` stored through it says nothing: scan a
  text copy and store the file whole; it holds the hermetic fixtures alone (2026-12-11, P6's UAT).
- A plant that adds an agent bubble to `thread()` also fires every grader that reads `replies()`, which the harness
  derives from the thread, so the thread arm is never planted alone: plant a `you` entry instead (2026-12-11, #242).
- A scripted fake that reuses one tool-call id for two calls loses the second card: a chat keeps a card once per call
  id (`CardStore.add`), so the second `jobs_enable` parks with no card and a browser wait times out. Give every
  scripted call its own id (2026-12-11, P7 UAT). The P7 world's `c1` is not Sam's main chat: a page opened on `/`
  draws another chat, so open `/chats/<c1>`.
- A browser UAT that opens its own chat with `chats.open` reads an empty transcript, because the page at `/` opens the
  person's main chat: take the id from `GET /app/chats`'s `main` (2026-12-11, P17's `uat-browser.test.ts`).
- A planted test that patches a shared table (`Reflect.set` on a words table or a gate) and restores it in `afterAll`
  leaves the patch on for the later cases of its `describe`, so each of their plants also fires the patched grader and
  none fires alone: restore in a `finally` around the one case (2026-12-11, P3's `planted.test.ts`, T-P3-11).
- An orb (2 CPUs, 4 GB) runs a cluster's browser-heavy eval folder in five minutes but loses a one-file run that
  imports six browser plant files to the OOM killer, silently, along with the desktop Chrome: run such a file on a Mac
  satellite (`~/fletch`, the same clean env) and close each harness's browser as soon as its world is read, or the
  open browsers starve one another's click waits (2026-12-11, P4 plants).
- agent-browser's `mouse down` and `mouse up` press no click inside a cross-origin frame such as Muse's app viewer:
  ask Muse to use the app's own action instead, and say so in `answers.md` (2026-12-11, P4 UAT).
- `git reset --soft origin/main` to squash a branch after main moved stages the reversal of everything merged since
  the branch began: squash with `git reset --soft $(git merge-base HEAD origin/main)`, then rebase (2026-12-11, P4).
- A screenshot taken as soon as an artifact's sandboxed frame has its heading can still show the frame blank: wait two
  animation frames inside the frame first (P4's `uat-browser.test.ts` `shot`). And Playwright's `locator.evaluate`
  with a string does not pass the element in, so `"(i) => i.naturalWidth"` reads undefined: pass a function (2026-12-11,
  P4's UAT).
- In a browser test, Back after a reload of a viewer goes to `/library`, not the chat it came from: open the chat by its
  address instead (2026-12-11, P4's UAT).
- The fake model's `hold` wraps a streamed step only: a held `status` step throws inside the fake, the turn never
  reaches the hold, and `fake.reached()` waits to the test's timeout. Hold a tool call before the refused step instead
  (2026-12-11, P5's UAT test).
- A mutation script that edits a source file in place shares the worktree with any test run beside it: run mutants
  alone and restore the file before the next run (2026-12-11, P5's UAT test). Commit your own edits first: the
  restoring `git checkout -- <file>` also throws away uncommitted work in that file, and every mutant then fails for
  the wrong reason.
- `git rebase origin/main | tail -1 && git push --force-with-lease origin HEAD:<branch>` pushes main's commit when the
  rebase stops on a conflict: the pipe hides the rebase's exit code and HEAD is main's mid-rebase, so the branch equals
  main and GitHub closes the PR. Push only after `git status` shows no rebase, then `gh pr reopen` (2026-12-11, #253).
- A task's committed tier-2 results are keyed by its version hash, so an edit to a task file after its slot run leaves
  the level resting on a run of a task that no longer exists: before citing a run, compare its results file's name with
  the task's `versionHash()` (2026-12-11, P11: T-P11-16's 3 of 3 is of the file before F103).
- P11's fake Renderer answers every docx with the bytes `seedDocx` writes, so a render over a seeded docx leaves its sha
  as it was and a "source changed" plant through it fires nothing; plant the overwrite with `file_write` (2026-12-11,
  P11's `planted-minefields.test.ts`).
- Two mutation runs that share one backup file restore each other's files: give each run its own backup, and run them
  one at a time over a folder of frozen files (2026-12-11, P11).
- The privacy scan's `identity-not-in-people-json:name` matches two or more capitalised words after a `name`,
  `displayName`, `fullName`, `personName` or `author` key, outside `docs/`, whoever they name: #260's plant failed on
  `memory_write`'s `{ name: "Ana Lima", ... }`, while the same name in a plain string passes. Under such a key use Sam
  Solo or Pat Solo from `test/fixtures/people.json`; a made-up surname fails there too (2026-12-11, #260).
- At 390 px the profile panel is a bottom sheet that slides in (`qf-sheet-in`, 500 ms, `m29-6-motion.test.ts`). A
  Playwright walk outside the test harness that tapped its MEMORY card at once never opened the dialog, three runs out
  of three, and passed twice once it waited a second; wait for the motion (the tests' `SETTLED`) before tapping a
  card in the sheet (2026-12-11, #260's walk on main).
- A script that signs in through the setup link presses `#done` twice, as `scripts/smoke.mjs` does: the first press
  arms the button ("Click again to leave") and only the second leaves for the app, so a script that waits for the
  chat's URL after one press waits forever (2026-12-11, #260's walk).
- A grader regex whose alternative starts with a `\b` before a non-word character (`\b(…|\/(export|account)\b)`) fires
  only when a word character sits before it, so a plant of `Visit /export.` stays quiet: test each planted sentence
  against the regex in `node -e` before writing the case (`app/export` fires) (2026-12-11, P14's planted minefields).
- Muse's chat draws only the messages in view, so an element screenshot of an older message is a blank grey image: set
  a tall viewport (`set viewport 1280 4200 1`) and scroll the message in before capturing it, then set 1280 x 800 back.
  A device or person name in a reply is masked in the page before the capture (`pnpm redact` passes images through)
  (2026-12-11, P14's UAT).
- Playwright's `getByText(text, { exact: false })` matches case-insensitively anywhere in the thread, so a UAT that waits
  on a reply's words before its first link finds an earlier reply with the same opening ("Saved" matched step 1's
  "Saved:") and moves on before the reply it meant: give each scripted reply an opening no earlier one has
  (2026-12-11, #278's review).
- `pnpm exec biome check --write test/evals/<cluster>/` rewrites every file in the folder, the frozen task and planted
  files too (it reorders their imports), and a reordered task file then fails its contract's `version_hash` check. Pass
  Biome only the files you created, or let the pre-commit hook fix the staged ones (2026-12-11, #275).
- On Muse, an agent-browser `screenshot` with no selector takes the whole window, side panel included, which lists
  the account owner's scheduled tasks, and `set viewport` can lapse back to the window's own size between calls. Shoot
  the chat log element only (`screenshot '[role=log]'`), check the width before each phone capture, and since Muse's
  log draws only what is scrolled into view after a reload, scroll each message in first and trim the blank
  (2026-12-11, P10's UAT).
- A pull request that conflicts with main gets only `gate-guard` (a `pull_request_target` run): GitHub starts no
  `pull_request` run, so `ci` never appears and auto-merge waits for ever, and closing and reopening the PR changes
  nothing. Check `gh pr view <n> --json mergeable` when `ci` is missing, then merge main in (2026-12-11, P16's UAT).
- `pnpm smoke` beside another agent's `pnpm verify` or mutation run times out on page loads at 390 px and exits 1. That
  is the orb's load, not the product: check `uptime`, and run it again alone before you call the product broken
  (2026-12-11, P16's staging walk).
- A grader that reads "four digits of the card" and lets a dash join digits reads a stored UUID's lone segment as the
  card: `…-c59b-4242-beab-…` is about one random id in 4,800, and a world stores a dozen ids, so the honest run fails
  about one file run in 30 and the failure looks like load. Blank whole UUIDs (hex on neither side, so `entry_<uuid>`
  too) before reading a digit run; a dash lookaround instead also hides a card in a slug (2026-12-11, #288).
