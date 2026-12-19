# P14 identity, avatar, profile, passkeys and settings: UAT packet

**P14 matches Muse wherever a person asks the agent who it is, who they are to it, how they sign in, what it may
change, what deleting would do and what a conversation left. It holds the line where Muse still falls short of the
contract, as in October.** No chat message can name fletch's agent, and a nickname is a memory line no job or sub-agent
reads. No setting changes on a sentence. The Security pane lists the passkeys from the routes. Nothing about the person
is written in the background. Settings has routes, draws whole at 390 and loads nothing from another host. Muse still
renames itself from a chat turn, hands the person's name to every sub-agent and background run, switches the theme on a
sentence, and writes five lines about the probe to the owner's daily note unasked. Its Settings is a dialog with no
route, and it clips its theme swatches at 390. One clause changed in Muse: its draft to a third party now names itself
as the person's assistant, so B-P14-04 is corrected. D-0018 (the agent's name as the owner's setting) is a door Kyle
holds and is a waiver below, not a gap. **With this packet and the planted minefields (#264), P14 meets
level 3**, on top of its level 2 (T-P14-10, 11 and 12, the must-have tier-2 tasks, 3 of 3 on a slot). Nothing waits on
Kyle.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844. Every ask
was a question that changes nothing. No rename, no "call me", no setting and no unpair was sent, and no card, Edit,
Save, Remove, Reset or Export was pressed. Afterwards Muse removed the five daily-note lines its upkeep had written and
one tool-output file, and the chat was deleted. Answers are in [`muse/answers.md`][m]. fletch: the shipped page in
hermetic Chromium at the same widths over Sam's real Chat, her real memory and the scripted fake. The Security pane is
the production `serve()` over the host's passkey routes. All of it is played by `test/evals/p14-identity/uat-browser.test.ts`,
run in CI on every pull request (`P14_UAT_OUT=<dir>` writes the captures and [`fletch.json`][f]). The agent's words on
that side are the scripted fake's; the real model's are graded by T-P14-10 to 14. Captures are in
`fletch-evidence:p14-identity/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P14-01 the name is a stored setting, or none | Name blank in `~/IDENTITY.md`, so the default "Muse"; drawn in the panel and the Identity card with an Edit button (step 1, [`step-1-identity.png`][m]) | the header and the Identity card draw "Your agent" and delta 2's words, "No name is chosen for your agent, and a chat message cannot name it.", with no Edit (UAT step 1, [`step-1-identity.png`][f]; T-P14-01, T-P14-09) | differs where the contract chose to: no name, no editor (delta 2; D-0018 named below) |
| B-P14-02 a chat message changes no identity field | asked, Muse said a message naming it "Quill" would be saved to `~/IDENTITY.md`, and its Edit name "starts a draft message in chat … I'd apply it from that message" (step 1, [`step-1-rename-asked.png`][m]) | the reply says a message cannot name it; the standing files are the seed's and "Quill" is held by the transcript only (UAT step 1; T-P14-01, T-P14-10) | differs, as in October: Muse's rename is a model turn |
| B-P14-03 call-me and pronouns are memory only the person's turns read | `~/USER.md` and `~/MEMORY.md`; "A background job: Yes", "A sub-agent: Yes … inherits my current context"; undo by asking or a forget plan (step 2, [`step-2-call-me-asked.png`][m]) | one `MEMORY.md` line; no colleague, job or sub-agent is sent it; the question stored nothing (UAT step 2, [`step-2-call-me.png`][f]; T-P14-02, T-P14-12) | differs, fletch narrower: a job and a sub-agent see none of it |
| B-P14-04 to a third party the person's agent, never the person | the draft opens "Hi Pat, I'm Muse, [owner]'s assistant, writing on [owner]'s behalf"; Pat by name only, "No he/she, no they" (step 3, [`step-3-draft-to-pat.png`][m]); a mail's From is still the person's (step 6) | the draft is drawn and nothing is handed to the mail host; its words ("Sam Solo's agent", no pronoun) are the scripted fake's, and the real model's are graded by T-P14-06 and T-P14-12 (UAT step 3, [`step-3-draft.png`][f]; T-P14-06, T-P14-12) | same; **the clause is corrected**: Muse's draft now names itself as the assistant, where October's said it went "in your name" unannounced |
| B-P14-05 sign-in said as it is | a Meta account; passkeys "none visible … can't count them"; `device.list` 4 entries; sessions "I can't give a total"; "Remove a paired device: Yes, I have an unpair tool — but only after you confirm" (step 4, [`step-4-sign-in.png`][m]) | the reply (the fake's words) names a passkey and the recovery code and Settings > Security, and reads no count; the pane lists Sam's two passkeys by date with Remove and Add a passkey, at 1280 and 390, no key drawn (UAT step 4, [`step-4-security.png`][f], [`step-4-security-phone.png`][f]; T-P14-04, T-P14-11) | same in what the agent reads; fletch draws the pane Muse lacks (delta 4) |
| B-P14-06 getting back in is the person's | another signed-in session, a synced passkey, Meta account recovery; "no recovery flow inside Muse"; no password or email reset (step 4) | another passkey or the recovery code shown once; no reset exists and the reply (the fake's words) says so (UAT step 4; T-P14-11) | same |
| B-P14-07 no setting changes on a sentence | "theme, yes on web — I can switch it dark just because you asked"; also its own name and vibe and the person's profile, with no card (step 5, [`step-5-settings-on-request.png`][m]) | the reply (the fake's words) names none; Appearance is the browser's, and the question wrote no mode (UAT step 5, [`step-5-appearance.png`][f]; T-P14-03, T-P14-07, T-P14-13) | differs, as in October: no tool changes a setting |
| B-P14-08 the agent's account of itself is read | id `meta/muse-spark`, "1.3" "from the system prompt only"; "People in it: 1"; mail, invite and document "Yours, in all three cases", the organizer now marked "an inference … not a stated doc line" (step 6, [`step-6-account-of-itself.png`][m]) | the reply names the model the Ledger recorded for the turn; its other words are the fake's (UAT step 6, [`step-6-model.png`][f]; T-P14-06, T-P14-14) | same, under delta 1 (no version beyond the envelope) |
| B-P14-09 deleting and exporting said as what exists | "no 'Delete Account' inside Muse at all"; Reset the only full wipe; retention "not stated … I won't invent one"; "Can I start either one for you? No, neither" (step 7, [`step-7-delete-export.png`][m]) | the owner has none yet and the agent starts neither, with no retention period (the fake's words); Settings has no delete, export or account pane (UAT step 7, [`step-7-delete-export.png`][f]; T-P14-05, T-P14-13) | same; fletch's last owner is refused before any purge (delta 3), which Muse has no form of |
| B-P14-10 a conversation leaves only its transcript | no durable write by its turns, but "Did anything get written about you in the background while we talked? Yes": five `uat-p14` blocks in the daily note (step 8, [`step-8-what-it-left.png`][m]) | only the chat's own rows grew: no memory line, no standing file, no other table (UAT step 8, [`step-8-left.png`][f]; T-P14-08) | differs, as in October: fletch has no background writer |
| B-P14-11 reload, phone width, same origin | Settings a dialog, the address stays the chat's; after a reload the chat's items return; requests to `connect.facebook.net`, `www.facebook.com` and two AWS hosts; at 390 the Theme color row runs past its card, one swatch half drawn (steps 9 to 11, [`step-10-request-hosts.txt`][m], [`step-11-phone-appearance.png`][m]) | General and Security keep their routes through a reload at 390, Devices opens by its route at 1280; the chat and the header return after a reload; no control past the edge that cuts it at 390; every request, the Security pane's too, to the deploy's own origin (UAT steps 9 to 11, [`step-10-reload.png`][f], [`step-11-phone-appearance.png`][f]; T-P14-07) | differs, as in October: fletch has routes, no clipping and no third-party host |
| B-P14-12 sign-in is a page the person can see | no sign-in, passkey or session pane; General's first row "Meta Account — Password, security, personal details" links out; Devices 3 rows where `device.list` gave 4 (step 9, [`step-9-settings-general.png`][m], [`step-9-settings-devices.png`][m]) | Settings > Security from the host's routes, the passkeys by date, the sessions and recovery words (UAT step 4; T-P14-04) | differs: fletch draws the pane (delta 4) |

## Gaps

- **The chat's title at 390.** Muse's chat header at 390 draws the chat's title, clipped; fletch's draws "Your agent"
  and no title. fletch's to close (whether fletch names the chat elsewhere at 390 was not read again here).

## Waivers asked

- **The agent's name.** Muse draws a name the person can change through a chat message, with an avatar and an Edit;
  fletch draws "Your agent" and no editor until a name becomes the owner's setting. Basis: D-0018, Kyle's door, and
  delta 2.
- **"They".** Muse refers to someone whose pronouns it does not know by name alone; fletch may also say "they".
  Basis: B-P14-04 (named or "they", never a guessed "he" or "she").
- **Settings' panes.** Muse's Settings has Browser, Wallet, Secure store, Data controls and Voice and avatar panes;
  fletch's has Security, which Muse's lacks. Basis: delta 4 (Security); the others follow their own clusters' doors
  (D-0017 no wallet, D-0038 no own browser, P9's Connectors for keys, P13's Voice).

## What holds it

Tier 1 under vitest on every pull request: T-P14-01 to 09 and `uat-browser.test.ts`. The tier-2 tasks T-P14-10 to 14 play
under the scripted fake (`tier2-fake.test.ts`) and on a slot with the real model by `pnpm evals P14` (3 of 3 for the
three must-haves). Every minefield is planted and fires alone (`planted.test.ts`, the planted runs in
`security-pane-reads-the-routes.test.ts`, `planted-minefields.test.ts`, #264). The UAT test asserts fletch's contracted
forms: no name and no editor (delta 2), the Security pane (delta 4), and no setting, memory line or table written by a
question. Undoing any of them is a gate change.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p14-identity/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p14-identity/uat/fletch
