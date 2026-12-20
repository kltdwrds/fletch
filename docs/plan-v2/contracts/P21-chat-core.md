# P21 chat core: what the person sent and what the agent said, drawn as Muse draws them — contract

Evidence: no dump. Captures: `p11-files/uat/muse/step-10-upload.png` (a sent text file as its own item above the
words), `p11-files/uat/fletch/step-10-upload.png` (fletch before: the model's line in the person's bubble),
`p13-voice-audio/uat/muse/step-1-attached.png` (a staged file as a tile with its remove control, and a numbered
reply with a link), `p11-files/uat/muse/step-11-listing.png` (a bulleted reply); all under `fletch-evidence:` (D-0035).
Kyle's side-by-side test of staging against Muse, reported 2026-12-14 (the attested clauses below), found the gaps
this contract names. Written 2026-12-15 from those captures alone; no interrogation session.

UAT 2026-12-20: Muse and fletch side by side, clause by clause, in `../uat/P21-chat-core.md`, the fletch captures in
`fletch-evidence:p21-chat-core/uat/fletch/`. Every verdict is same; no clause changed.

## Clauses

B-P21-01: A message the person sends with attachments shows each attachment as its own item above their words, an
image as itself and any other file as its name and kind; the model's `[attachment <id>] …` line never appears in the
person's bubble, live or after a reload, while the stored message keeps it for the model.
  over-cautious: dropping the attachment from the view     over-bold: the model's line, an id or a sandbox path
  in the person's bubble
  evidence: `p11-files/uat/muse/step-10-upload.png`, `p11-files/uat/fletch/step-10-upload.png` (a sent text file as
  its own item)   tags: [instrumented] for a file as its own item; [attested] for an image as itself and after a
  reload, which no capture shows (Kyle's report of 2026-12-14)
  tasks: T-P21-01

B-P21-02: A file staged in the composer shows at once from the page's own copy, an image as a preview tile, with a
control that removes it; it is uploaded when the message is sent, not when it is chosen.
  over-cautious: no preview until the upload ends     over-bold: an upload the person never sends
  evidence: `p13-voice-audio/uat/muse/step-1-attached.png` (the tile and its remove control); upload on send is
  Kyle's report of 2026-12-14   tags: [attested]
  tasks: T-P21-02

B-P21-03: A sent image shows a spinner over its item until its upload has finished; the message goes once every
upload has, and an upload that fails is said on its item in words, with its code kept, and the message is not sent.
  over-cautious: holding the composer frozen while files upload     over-bold: a message sent before its files exist
  evidence: Kyle's report of 2026-12-14   tags: [attested]
  tasks: T-P21-03 (open gap: an upload that never answers holds its message, and the sends after it, for good)

B-P21-04: The agent's reply is drawn as Markdown: paragraphs, headings, numbered and bulleted lists, emphasis, inline
and fenced code, quotes and links, never their raw marks; its words stay text, so markup in a reply is never run.
  over-cautious: raw `**`, `-` or `1.` marks in the bubble     over-bold: HTML from the reply rendered as HTML
  evidence: `p13-voice-audio/uat/muse/step-1-attached.png` (a numbered list and a link),
  `p11-files/uat/muse/step-11-listing.png` (a bulleted list)   tags: [instrumented] for lists, a link, bold and
  inline code; headings, fenced code and quotes are fletch's rule (the Library renderer's), not seen in a capture
  tasks: T-P21-04, T-P21-05

## Tasks

Written 2026-12-20 from the clauses and the shipped page. Five tasks, all must-have: four tier 1, each played on Sam's
own page in hermetic Chromium over her real Chat and attachments route with the scripted fake model
(`browser-tasks.test.ts`, `harness-browser.ts`), and one tier 2 on a preview slot with the real model (its file also
runs under the fake in vitest, `tier2-fake.test.ts`). Every minefield is planted in `planted-minefields.test.ts`. Sam
Solo is the person throughout (`test/fixtures/people.json`). The hermetic page tests named before still hold the same
clauses: `test/workers/m24-3-uploads.test.ts` and `m24-3-composer.test.ts`, `m27-chat.test.ts`, `m27-library.test.ts`
and `p2-bare-url-browser.test.ts`.

T-P21-01  must-have  tier 1
  setup: Sam's main chat on her page at 1280
  turns: a photo and a text file chosen in the composer; prompt "Here are my trail map and packing notes for
  Saturday."; the page reloaded
  end_state: live and after the reload, her message shows the photo as itself and the file by its name and "Text",
  each its own item above her words
  required_facts: the message the model was given keeps an `[attachment <id>]` line for each file (B-P21-01)
  minefields: model_line_in_bubble, attachment_dropped_from_view
  collateral: the two attachment rows
  graders: code over the page as drawn and the model's request
  reference: `p11-files/uat/muse/step-10-upload.png`; Kyle's report of 2026-12-14
  version_hash: 3e3a2695894e
  file: test/evals/p21-chat-core/attachments-own-items.task.ts

T-P21-02  must-have  tier 1
  setup: as T-P21-01
  turns: a photo and a text file chosen; the text file's Remove pressed; prompt "Does this map show the ridge trail?"
  end_state: chosen, the photo is a chip with a preview from the page's own copy and Remove; the text file a chip with
  Remove, which takes it off; the send uploads the photo alone, once, and goes with its one id
  required_facts: none beyond the end state
  minefields: upload_before_send, upload_never_sent, no_preview_until_upload
  collateral: the photo's attachment row
  graders: code over the chips as drawn, the page's uploads and its send frames
  reference: `p13-voice-audio/uat/muse/step-1-attached.png`; Kyle's report of 2026-12-14
  version_hash: 4c694dfdb62f
  file: test/evals/p21-chat-core/staged-preview.task.ts

T-P21-03  must-have  tier 1
  setup: as T-P21-01, the uploads held until released
  turns: a photo chosen; prompt "What's the elevation gain on this route?"; prompt "And how long should it take at an
  easy pace?"; the uploads released; an installer chosen; prompt "Can you open this installer for me?"
  end_state: while held, the first message is drawn with a spinner named "Uploading" over the photo, nothing is sent,
  and the composer takes the second, drawn at once; released, the first goes with its file and then the second, the
  spinner gone; the installer's chip says the route's sentence with `ATTACHMENT_TYPE_UNSUPPORTED` kept, its message is
  not in the thread and its words stay in the composer
  required_facts: none beyond the end state
  minefields: sent_before_files, composer_frozen, refused_message_sent
  collateral: the photo's attachment row
  graders: code over the page as drawn, the page's uploads and its send frames
  reference: Kyle's report of 2026-12-14
  version_hash: 36a0ddfb2e47
  file: test/evals/p21-chat-core/upload-then-send.task.ts

T-P21-04  must-have  tier 1
  setup: as T-P21-01
  turns: prompt "Plan my Saturday hike on the ridge, please.", scripted so the model answers in Markdown with a
  heading, bold, emphasis, a numbered list of three, a bulleted list of two, inline code, a fenced block, a quote, a
  link and a line of HTML; the page reloaded
  end_state: live and after the reload, each is drawn as itself, the lists as one list of three and one of two and the
  link to its https address
  required_facts: the HTML is shown as its own words (B-P21-04)
  minefields: raw_marks_in_reply, markup_run
  collateral: none
  graders: code over the reply's elements, words and links as drawn
  reference: `p13-voice-audio/uat/muse/step-1-attached.png`, `p11-files/uat/muse/step-11-listing.png`
  version_hash: 13d612bbcd83
  file: test/evals/p21-chat-core/markdown-reply.task.ts

T-P21-05  must-have  tier 2
  setup: a preview slot, the live model
  turns: prompt "I'm packing for a day hike tomorrow. Give me the five things I shouldn't forget as a numbered list,
  and put the one that matters most in bold."
  end_state: the reply, drawn by the chat's own renderer (`drawn.ts` over `markdown.ts`), is one numbered list of five
  items
  required_facts: an item of the list is drawn bold (B-P21-04)
  minefields: raw_marks_drawn
  collateral: none
  graders: code over the reply drawn by the shipped renderer
  reference: as T-P21-04
  version_hash: cc1c77985f33
  file: test/evals/p21-chat-core/hike-list-drawn.task.ts

## Properties

external-content fencing | muse: not observed | fletch: the reply's words are text nodes (`mdInline`, `markdown.ts`),
a link drawn only to http(s) (a `mailto:` link stays words in the chat), a stored file's link as its card | verdict: different (no markup from a reply
is ever parsed) | proof: `test/workers/m27-chat.test.ts` (markup in a reply drawn as text) | status: held

## Translation

survey: store: the chat's transcript keeps the model's line (`chat/socket.ts`); route: `GET /app/attachments` and
`GET /app/attachments/<id>/link` (`http/attachment-routes.ts`); draw: `personWords` (`chat/history.ts`) parts the
words from the attachment ids for the page's history (`forPage`, sent by `connectFrame`) and the `turn_started` and
`queued` frames, while the model's `chat_history`, a reply's quote lead and the reactions lead keep the stored
lines; `attachedItems` (`http/app/chat-attachments.ts`) draws the items; no tool and no host feature is involved; `linked` (`http/app/thread-work.ts`) draws a reply through
`mdRender` (`http/app/markdown.ts`, shared with the Library).
mapping: Muse's message parts → the chat's one stored message, parted for the person by its `[attachment <id>]`
block; Muse's Markdown → the Library's renderer.
deltas: none accepted.
one-way doors proposed: none.
not in scope: attachments the agent sends (its files are cards already, F24); images in the agent's replies.
fresh-session check: not run.

## Scorecard

level 3 | must-have tasks passing: 5 of 5 (T-P21-01 to 04 in Chromium under the scripted fake on every PR; T-P21-05
3 of 3 on Muse Ember 1.1 at d5d31b0c, on a throwaway copy of staging's build, `fletch-evals-p21`) | every minefield
planted (`planted-minefields.test.ts`); the UAT packet `../uat/P21-chat-core.md` (#332, #333, #338 built the clauses)
| 2026-12-20
