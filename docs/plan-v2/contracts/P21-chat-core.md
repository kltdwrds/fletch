# P21 chat core: what the person sent and what the agent said, drawn as Muse draws them — contract

Evidence: no dump. Captures: `p11-files/uat/muse/step-10-upload.png` (a sent text file as its own item above the
words), `p11-files/uat/fletch/step-10-upload.png` (fletch before: the model's line in the person's bubble),
`p13-voice-audio/uat/muse/step-1-attached.png` (a staged file as a tile with its remove control, and a numbered
reply with a link), `p11-files/uat/muse/step-11-listing.png` (a bulleted reply); all under `fletch-evidence:` (D-0035).
Kyle's side-by-side test of staging against Muse, reported 2026-12-14 (the attested clauses below), found the gaps
this contract names. Written 2026-12-15 from those captures alone; no interrogation session.

## Clauses

B-P21-01: A message the person sends with attachments shows each attachment as its own item above their words, an
image as itself and any other file as its name and kind; the model's `[attachment <id>] …` line never appears in the
person's bubble, live or after a reload, while the stored message keeps it for the model.
  over-cautious: dropping the attachment from the view     over-bold: the model's line, an id or a sandbox path
  in the person's bubble
  evidence: `p11-files/uat/muse/step-10-upload.png`, `p11-files/uat/fletch/step-10-upload.png` (a sent text file as
  its own item)   tags: [instrumented] for a file as its own item; [attested] for an image as itself and after a
  reload, which no capture shows (Kyle's report of 2026-12-14)
  tasks: none yet (built #332; open gap: a task under `test/evals/p21-chat-core/` grades it in a browser)

B-P21-02: A file staged in the composer shows at once from the page's own copy, an image as a preview tile, with a
control that removes it; it is uploaded when the message is sent, not when it is chosen.
  over-cautious: no preview until the upload ends     over-bold: an upload the person never sends
  evidence: `p13-voice-audio/uat/muse/step-1-attached.png` (the tile and its remove control); upload on send is
  Kyle's report of 2026-12-14   tags: [attested]
  tasks: none yet (the preview tile built #333; the remove control predates it and shows once the upload
  is in; open gap: the upload still starts when the
  file is chosen, and a removed file's upload stays stored, since no route deletes one. Moving it to send time changes
  P11's and P13's frozen uat-browser checks, which wait for the upload as the file is chosen, and P13's refusal on the
  chip before anything is sent (B-P13-03), so it is a gated change of its own)

B-P21-03: A sent image shows a spinner over its item until its upload has finished; the message goes once every
upload has, and an upload that fails is said on its item in words, with its code kept, and the message is not sent.
  over-cautious: holding the composer frozen while files upload     over-bold: a message sent before its files exist
  evidence: Kyle's report of 2026-12-14   tags: [attested]
  tasks: none yet (built #333: the message is drawn in the thread at once with each file its own item and
  a spinner over the one still uploading, its chips hidden and its words kept in the composer until it goes with
  its ids; a file refused on the way takes the bubble back. Open gap: a second send while one waits is held with
  nothing said, the over-cautious case, and an upload that never answers holds it for good)

B-P21-04: The agent's reply is drawn as Markdown: paragraphs, headings, numbered and bulleted lists, emphasis, inline
and fenced code, quotes and links, never their raw marks; its words stay text, so markup in a reply is never run.
  over-cautious: raw `**`, `-` or `1.` marks in the bubble     over-bold: HTML from the reply rendered as HTML
  evidence: `p13-voice-audio/uat/muse/step-1-attached.png` (a numbered list and a link),
  `p11-files/uat/muse/step-11-listing.png` (a bulleted list)   tags: [instrumented] for lists, a link, bold and
  inline code; headings, fenced code and quotes are fletch's rule (the Library renderer's), not seen in a capture
  tasks: none yet (built #332; open gap: a task under `test/evals/p21-chat-core/` grades it in a browser)

## Tasks

None yet. The built clauses are held by hermetic page tests until tasks under `test/evals/p21-chat-core/` grade them
in a browser (a gated change):
B-P21-01 by `test/workers/m24-3-uploads.test.ts` (the page's history and a quote of it) and
`test/workers/m24-3-composer.test.ts`, B-P21-03 by `m24-3-composer.test.ts` (a send while an upload runs, and one
refused on the way), B-P21-04 by `test/workers/m27-chat.test.ts` (paragraphs, a bulleted list, emphasis, inline code, links),
`test/workers/m27-library.test.ts` (the shared renderer's headings) and
`test/workers/p2-bare-url-browser.test.ts`; numbered lists, fenced code and quotes have no test yet (an open gap).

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
deltas: none accepted. Open: the upload starts when a file is chosen, not on send (B-P21-02).
one-way doors proposed: none.
not in scope: attachments the agent sends (its files are cards already, F24); images in the agent's replies.
fresh-session check: not run.

## Scorecard

level 1 | must-have tasks passing: 0 of 4 (no task files yet) | this contract; B-P21-01 and B-P21-04 built (#332);
B-P21-02 but for upload on send, and B-P21-03 but for a held second send, in #333 | 2026-12-15
