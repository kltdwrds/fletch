# The signed-in smoke

`pnpm smoke` proves the signed-in product works on this checkout, with no credential: it boots the agent Worker under
`wrangler dev` on a throwaway state, registers the owner's first passkey through the setup link in headless
Chromium, walks every page and Settings pane at 1280 and 390 px, reads the owner's app routes, uploads a file and
reads it back, sends one message with the model off, logs out and signs in again. The code is `scripts/smoke.mjs`; the
pages it walks come from the page rows (`packages/agent/src/http/pages.ts`), so a new page is walked with no edit here.

It is a run, not a gate: CI does not run it, and nothing changes the hermetic suite. A builder runs it before opening a
PR (`docs/loop/BUILDER.md`).

## When

- Before opening or marking ready any PR that changes `packages/`, after `pnpm verify`.
- After a change to the login, the shell, a page, Settings, files, or the chat's failure path: the browser tests
  cover each in a harness; this covers them together on the real Worker.
- On a preview slot with the real model (`pnpm smoke --slot`), when a change touches the model's behaviour.

## Steps

1. Run it from the checkout (Chromium comes from `.agents/setup` in an orb; elsewhere
   `pnpm exec playwright-core install chromium` once):

   ```bash
   pnpm smoke
   ```

   About 35 s. It prints one line a step (`PASS`, or `FAIL` with the reason and where the page was) and exits 0 when
   every step passed, 1 when one failed, 2 when it could not run (the Worker did not answer `/health` in 120 s, or
   Chromium did not launch). It holds no `CLOUDFLARE_` variable and reaches no account: Durable Objects and R2 are
   local, and the model is off, so the chat step expects a named refusal (today `turn_failed MODEL_CALL_FAILED`).
2. Read the captures in the git-ignored .smoke folder: one PNG per page and width (`library-390.png`), the chat's refusal,
   and a `FAIL-<step>.png` of the page for each failed step. Attach the ones your change touched to the PR.
3. On a preview slot: `pnpm preview up` first (`docs/runbooks/preview.md`), then

   ```bash
   pnpm smoke --slot
   ```

   It signs in as the tier-2 runner does (the session or passkey kept beside the lease, else the lease's setup token;
   `scripts/evals/slot.ts`), walks the same pages and reads, and expects one real model turn to end `turn_done`. The
   first-passkey and sign-out steps are the local run's alone. It needs the slot token, which an orb does not hold yet
   (`docs/loop/KYLE.md`).

`--out <dir>` writes the captures elsewhere; `--keep` leaves the local Worker's state directory in the system temp
folder. A run stopped with Ctrl-C stops its Worker.

## Traps

- **The app leaves `/` for its open chat as it loads** (AGENTS.md, gotcha 5): the walk waits for a navigation's commit,
  never its `load`, which the move aborts.
- **A resize with Settings open moves the app's history back**, which cancels the next navigation: each width starts
  from a blank page.
- **A read is by a signed link**: an attachment or a file is read through the link its `/link` route gives, never by
  its id alone (`LINK_REQUIRED`, 403).
