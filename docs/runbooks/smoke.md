# The signed-in smoke

`pnpm smoke` proves the signed-in product works on this checkout, with no credential. It boots the agent Worker under
`wrangler dev` on a fresh, throwaway deploy, registers the owner's first passkey through the setup link in headless
Chromium, then:

- reads the owner's app routes;
- walks every page and every Settings pane a solo deploy can open, at 1280 and 390 px;
- uploads a file and reads it back;
- sends one message with the model off;
- logs out and signs in again.

The code is `scripts/smoke.mjs`. The pages come from the page rows (`packages/agent/src/http/pages.ts`) and the panes
from Settings' own lists (`packages/agent/src/http/app/settings.ts`), so a new page or pane is walked with no edit here.

It is a run, not a gate: CI does not run it, and it changes nothing in the hermetic suite.

## When

Before opening or marking ready any PR that changes `packages/`, after `pnpm verify`. A PR that changes nothing
under `packages/` does not need it.

## Steps

1. Run it from the checkout. In an orb, `.agents/setup` has installed Chromium; elsewhere, install it once with
   `pnpm exec playwright-core install --with-deps chromium` (without `--with-deps`, a bare Linux machine lacks the
   libraries Chromium needs and the run exits 2).

   ```bash
   pnpm smoke
   ```

   It takes about 35 s and prints each step's line as the step ends: `PASS`, or `FAIL` with the reason and where the
   page was. A step has 60 s (the chat step 90 s); past that it fails and is abandoned, so nothing it was doing lands
   in the next step. A page error or failed request that comes between two steps fails a line of its own,
   `FAIL between steps, after "<step>"`. The exit code alone says whose fault a failure is:

   - **0**: every step passed.
   - **1**: this checkout is broken. A step failed; or the run passed its 5-minute limit after the walk began (the
     steps so far are already printed, the step in flight is printed as `FAIL ... still running`, and a last
     `smoke: stopped:` line says how far it got); or, before any step, a `smoke: broken:` line with wrangler's last
     output: the Worker does not build, wrangler refuses its config, it throws as it starts, it answers `/health` with
     an error ten times in a row, or the agent config, the page list or the Settings panes do not load.
   - **2**: this machine could not run the check, so nothing was proven: no ok answer from `/health` in 120 s with
     none of the above (timeouts between error answers start the count again), wrangler or Chromium did not start,
     `--out` was not empty, or the 5-minute limit came while booting.
   - **128 plus the signal**: it was stopped.

   A line for a limit passed names the machine's load (`machine load 9.2 on 4 CPU(s)`): a step past its 60 s, a
   Playwright wait that timed out, a view or pane not shown in 10 s, a page whose network did not settle, the boot
   limit and the run limit.
   When the load is above the CPU count it adds that the machine is busy: another agent's tests beside the smoke can
   make a sound page late, so rerun on a quieter machine before reading that failure as the product.

   Once the limit or a signal has stopped a run, its last line and exit code are the stop's (`smoke: stopped ...` or
   `smoke: could not run: the run passed its ... limit`), never a verdict of the steps it cut short.

   On each of those exits it stops the Worker (SIGTERM, then SIGKILL to wrangler and its workerd after 5 s, said as
   `the Worker ignored SIGTERM and was killed`) and removes its config and state. A second Ctrl-C skips the 5 s wait:
   the Worker is killed at once, and the last line says so. Every verdict and stop line goes to stdout, the usage
   line too; stderr carries only what Node itself prints.
   Only a SIGKILL of the smoke itself leaves them; then remove `packages/agent/wrangler.smoke-*.jsonc` and the
   `fletch-smoke-*` folder in the system temp folder.
2. Paste the last line (`smoke: all N steps passed; ...`) into the PR body. Nothing checks it: it is on trust, like
   the rest of the body.
3. Read the captures in the git-ignored .smoke folder, one subfolder a run, one PNG per page and width (`library-390.png`), plus the
   chat's refusal and a `FAIL-<step>.png` for each failed step. Attach the ones your change touched to the PR.

`--out <dir>` writes the captures to a new or empty folder instead (a folder holding anything is refused, and nothing
in it is deleted). `--keep` leaves the Worker's state directory in the system temp folder. Two runs on one checkout
do not touch each other: each has its own config file, port, state, wrangler home and captures folder.

## What it does not prove

- **The deploy is fresh and the model is off.** The Library, the chats and memory are only ever seen empty, and the
  chat step expects the turn to fail with a code (today `turn_failed MODEL_CALL_FAILED`) and the page to say so. A
  capture shows an empty account, never what a person with data sees. A change to the model's behaviour needs tier 2
  on a preview slot (`docs/runbooks/evals.md`).
- **Some panes are skipped.** A connector's pane needs a connector, and Company a company deploy.
- **Log out is clicked as a person does**: Settings opened, the button shown, then clicked. The open chat's page
  is walked at the id `/app/chats` names, and a deploy that names none fails the reads step.
- **A page passes on what it shows, not on how it looks.** A page passes when its view or pane is shown with the right
  title, the network settles, and nothing failed: no page error, console error, failed app request, or 401 once
  signed in. The captures are for a person to judge.
- **The tests never start a Worker or a browser.** `scripts/smoke.test.mjs` points `FLETCH_SMOKE_WRANGLER` at a fake
  wrangler and `FLETCH_SMOKE_PLAYWRIGHT` at a stand-in for playwright-core that draws nothing, so they prove the exit
  codes, the stop and the cleanup on any machine, CI's code job included. Only a real run proves the walk.
- **It reaches no account** because of how it runs, not because of the environment you run it in. The Worker gets no
  `CLOUDFLARE_*` or `CF_*` variable and a wrangler home of its own, so no `wrangler login` session is in reach either,
  and a config asking for a remote resource is refused before boot: `remote: true` anywhere, or a binding wrangler dev
  always serves from the account (`REMOTE_KINDS` in `scripts/smoke.mjs`, checked against the pinned wrangler).

## Traps

- **The app leaves `/` for its open chat as it loads** (AGENTS.md, gotcha 5). The walk waits for a navigation's
  commit, never for its `load`, which that move aborts.
- **A resize with Settings open moves the app's history back**, which cancels the next navigation, so each width starts
  from a blank page.
- **A read is by a signed link.** An attachment or a file is read through the link its `/link` route gives, never by
  its id alone (`LINK_REQUIRED`, 403).
