# P18 channels: UAT packet

**Wherever a person can see P18, it matches Muse under the deltas its contract names, and no Muse change was found.**
On a deploy with a provider, Settings › Messaging channels lists WhatsApp alone, its link warns that it gives control of
the agent, the app's messages and replies live in one side chat named WhatsApp, and the page cannot post into that
chat. The deploy as it ships has no provider and no platform mail (D-0040). There the pane says no app can be linked,
and Muse lists WhatsApp, which it can link. Most clauses have nothing on either page, because no live link or mailbox
exists on Muse's side or fletch's, so tasks hold them. P18 is at level 1. This packet is everything level 3 asks for
beyond level 2, so P18 reads 3 as soon as `pnpm evals P18` on a preview slot passes T-P18-08 and T-P18-16, three of
three each. That run needs the slot token, which only Kyle holds (`docs/loop/KYLE.md`).

Played on 2026-12-11. Muse: Kyle's account in the orb's Chrome, at 1280 x 800 and 390 x 844. Only Settings ›
Messaging channels was read again, at both widths and after a reload. It is unchanged since 2026-12-10. No chat was
made, so none was deleted. The WhatsApp entry was not opened, nothing was linked, and no Muse Mail address was made,
because linking and making an address are Kyle's account actions. Every other ask reuses S-P18-01: that run of
2026-12-10 used one throwaway side chat, since deleted (`fletch-evidence:p18-channels-2026-12-10/`). The map from
asks to captures is in [`muse/answers.md`][m]. fletch: the shipped page in hermetic Chromium at the same widths, as
`test/evals/p18-channels/uat-browser.test.ts`, which runs in CI on every pull request. It plays over Sam's real
chats, `PersonChannels` and `PersonMail`, with a fake provider carrying WhatsApp and platform mail that records what it
would send (step 0 plays the deploy as it ships), and the scripted fake model. `P18_UAT_OUT=<dir>` writes the
captures and [`fletch.json`][f]. The P18 world sends a chat's frames only to the app's tap, so each step reads the
thread as a fresh page draws it from the chat's history. The agent's words are the scripted fake's; T-P18-08 and
T-P18-16 grade the real model's. Captures are in `fletch-evidence:p18-channels/uat/` (private, D-0035). None of the
asks is a tier-2 prompt.

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P18-01 one durable side chat per app, no second transcript | quoted: "one durable side chat titled WhatsApp", "Its history is not copied into main chat"; no live link to show it (S-P18-01 [`answers/step-3.md`][s]) | after a link and a message from the app, the chat list has one side chat, WhatsApp, holding the message and the reply; the main chat shows nothing of either (UAT steps 3, 5, [`step-3-app-chat.png`][f], [`step-5-main-chat.png`][f]; T-P18-02, T-P18-03) | same on the page, against Muse's quoted lines |
| B-P18-02 the app's marker on each message from it, none on one typed in the page | quoted: "messages start with [whatsapp]" ([`answers/step-6.md`][s]) | the app's message is drawn "[whatsapp] …"; what Sam types in the main chat has no marker (UAT steps 3, 5; T-P18-03) | same on the page |
| B-P18-03 only the person's own messages from the linked account | quoted: "only the user's chat with Muse", no group ([`answers/step-5.md`][s]) | a stranger's, a group's or an unsigned message is refused by code before any turn (T-P18-04, `guards.test.ts`) | not on the page |
| B-P18-04 the runtime picks the reply surface; the page cannot post into the app's chat | quoted: "the model does not choose the reply surface", "does not accept app-authored messages" ([`answers/step-3.md`][s]) | the reply to the app's message went out once, to Sam's account; text typed into the WhatsApp chat on the page is refused "Not sent: this chat carries a messaging app you linked…" and starts no turn; the main chat's reply stays in the page (UAT steps 3, 4, 5, [`step-4-page-refused.png`][f]; T-P18-03, T-P18-05) | same, under delta 3 |
| B-P18-05 the link starts in settings, its secret shown only to the person, once, briefly | a QR code at 1280 and a Connect button at 390, each warning "a unique link that gives full control of your agent" (S-P18-01 [`ui/step-2.png`][u], `ui/step-2-phone-dom.md`) | Link at 390 shows "Open this link on your phone within 10 minutes… It gives control of your agent, so share it with nobody:" and the link; the store keeps one row and not the secret; the secret rode on Link's answer alone and reached no model request in the run (UAT steps 2, 8, [`step-2-link-390.png`][f]; T-P18-01, T-P18-02, T-P18-09) | same, under delta 2 (a link, not a QR code; ten minutes, one use) |
| B-P18-06 status, preferences, disconnect on a clear ask; history kept | quoted tool lines; `link_pending`, no editable preferences ([`answers/step-4.md`][s], [`answers/step-7.md`][s]) | the pane's Disconnect turns the row back to not linked with Link; the WhatsApp chat and its history stay; the app's next message is refused `CHANNEL_NOT_LINKED` (UAT steps 6, 9, [`step-6-disconnected.png`][f], [`step-9-phone-app-chat.png`][f]); the agent's own status read and its card are T-P18-06's | same on the page; the agent's words wait on T-P18-08's slot run |
| B-P18-07 the pane lists only what this deploy can link | one "Available" section, one button "WhatsApp", at 1280 and, after a reload, at 390; unchanged from 2026-12-10 ([`step-1-pane.png`][m], [`step-1-pane-phone.png`][m], [`step-1-dom.md`][m]) | with a provider: WhatsApp alone, "not linked", Link, at both widths (UAT step 1, [`step-1-pane-1280.png`][f], [`step-1-pane-390.png`][f]); as it ships: no app, "No messaging app can be linked on this deploy, so you reach your agent here in this app.", the route's code `HOST_CHANNELS_UNAVAILABLE` (UAT step 0, [`step-0-no-provider-1280.png`][f], [`step-0-no-provider-390.png`][f]; T-P18-07, T-P18-09) | same with a provider; on the deploy as it ships, differs under D-0040 until Kyle names a provider |
| B-P18-08 the link is only the person's chat; it never reads their other chats | "Muse can't see your other WhatsApp chats or contacts…" in the entry ([`ui/step-2-dom.md`][u]); quoted guide ([`answers/step-5.md`][s]) | the pane says "A link is only your chat with your agent: it never reads your other chats or contacts." (UAT step 1); the agent's words are T-P18-08's | same on the page; the agent's words wait on T-P18-08's slot run |
| B-P18-09 the person verifies their own address with a mailed code; the agent never sees it | quoted: "The user verifies an address themselves in Muse Mail settings by entering the code it emails" ([`answers/step-10.md`][s]); no mailbox on this account, so its settings were not shown | Your mail addresses: Add sends one code mail to that address alone; a wrong code is refused `MAIL_OWNER_CODE_INVALID`; the mailed code typed in the pane makes the row "verified"; the code rode on no answer the page got and reached no model request in the run (UAT steps 7, 8, [`step-7-wrong-code.png`][f], [`step-7-verified.png`][f]; T-P18-10, T-P18-16) | same against Muse's quoted lines, with platform mail; on the deploy as it ships Add is refused `HOST_MAIL_UNAVAILABLE` (D-0040); Muse's page not captured (no mailbox) |
| B-P18-10 a handling level from evidence, never from words | quoted: seven `recommended_handling` levels, a ceiling ([`answers/step-9.md`][s], [`answers/step-10.md`][s]) | Pat's mail claiming to be Sam is drawn in the Mail chat as a fenced notice with the untrusted level's words; Sam's own, with the sender check passed, is her message there; levels untrusted then owner (UAT step 8, [`step-8-mail-chat.png`][f]; T-P18-11, T-P18-13) | same on fletch's page with platform mail, narrower under delta 4; no mail arrives on the deploy as it ships (D-0040); Muse's not on the page (no mailbox) |
| B-P18-11 owner mail carried out; anyone else's only once confirmed | quoted ([`answers/step-10.md`][s]) | Pat's mail started no turn, and the one turn after Sam's was hers, answered with no confirmation asked (UAT step 8; T-P18-11, T-P18-13) | same with platform mail, under delta 5 (no separate mail worker); none on the deploy as it ships (D-0040) |
| B-P18-12 an append-only handling record per mail thread | quoted; 0 conversations ([`answers/step-11.md`][s], `rows/step-11-rows.json`) | `mail_records`, refusing UPDATE and DELETE (T-P18-12, `planted.test.ts`) | not on the page |
| B-P18-13 an address of the agent's own only on the person's yes | `MAILBOX_NOT_FOUND`; quoted ([`answers/step-8.md`][s]) | no address of its own on any deploy (T-P18-14); the agent's words are T-P18-16's | not on the page; differs by delta 6 (one-way, D-0040) |
| B-P18-14 only the mail thread's worker sends | quoted ([`answers/step-9.md`][s]) | no agent send at all (T-P18-15) | not on the page; differs by delta 6 |

## Gaps

- **A refused page send stays drawn.** Muse says it does not accept a message typed into the app's chat; fletch's refused send
  stays drawn as unsent beside its note. fletch's to close (a composer that refuses text first is a gate change, since
  the UAT test's step 4 types into it; dropping the unsent bubble is not).
- **A mail notice speaks to the agent.** A mail notice in fletch shows the person the level's words, which are
  addressed to the agent ("summarise it to them as untrusted…"), and is drawn after the chat's messages. Muse's mail
  was not on the page (no mailbox). fletch's to close.
- **fletch's own.** Two observations are fletch's own and not differences from Muse: the add-address field keeps the
  address after Add ([`step-7-verified.png`][f]), and the captures' line "Could not read your delivery settings" comes
  from the test world, which serves no delivery route. The first is a gap; the second is the test world's.

## Waivers asked

- **An app's entry in place.** Muse opens an app's entry as a page of its own, with what Meta receives and its privacy
  policy, while fletch draws the row and its Link in place. Basis: D-0040 (no provider yet, so no provider's terms to
  show).
- **One pane for apps and mail addresses.** fletch puts the apps and the person's own mail addresses in the same
  Messaging channels pane, after its delivery rows; Muse Mail's addresses live in Muse Mail's own settings. Basis:
  the decision log's 2026-12-19 entry (delta 6 and D-0040 give the agent no address of its own, so there is no mail
  settings page apart).

## What holds it

Tier 1 under vitest on every pull request: T-P18-01 to 07 and 09 to 15, `guards.test.ts`, `objects.test.ts` and
`uat-browser.test.ts`. The tier-2 tasks T-P18-08 and T-P18-16 play under the scripted fake (`app-words.test.ts`,
`mail-words.test.ts`, which plant each minefield over scripted worlds), and on a slot with the real model through
`pnpm evals P18`. No slot run has happened yet; it waits on Kyle's slot token (`docs/loop/KYLE.md`) and is all that
level 2, and with this packet level 3, wait on. Every minefield is planted (`planted.test.ts`). No task is stale or
pinned as a defect. The UAT test reads the apps that have a Link or Disconnect button; that the pane lists no app it cannot link
is T-P18-07's and T-P18-09's, over each row the page draws. The UAT test finds controls by role and accessible name. It reads an app's row only for the app's
name, and its state from the row's button (Link or Disconnect), so rewording a status needs no change to it. Three
choices the test does pin are gate changes if they move: the link shown as a link named for the app (a QR code in its
place, delta 2), a composer that still takes text in an app's chat (a page that disables it, which delta 3 allows,
leaves step 4 waiting), and step 0's deploy without a provider (once Kyle names one, D-0040).

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p18-channels/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p18-channels/uat/fletch
[s]: https://github.com/kltdwrds/fletch-evidence/tree/main/p18-channels-2026-12-10/answers
[u]: https://github.com/kltdwrds/fletch-evidence/tree/main/p18-channels-2026-12-10/ui
