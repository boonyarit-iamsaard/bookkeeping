# Transaction entry is a page on both shells

Amends ADR 0017.

ADR 0017 opened New and Edit in a dialog from 1024px, while a direct URL to
the same form rendered it as a page, and the refund form followed. Desktop
then had two ways of entering one transaction, each with its own close, save
and error paths, and a dialog that a reload or a Ctrl-click could not keep.
From 1024px New transaction, Correction and Record refund are now pages on
their existing addresses, as they are on phone. This replaces ADR 0017's
"From 1024px New and Edit open in a dialog" line: there is one way of entering
data on both shells.

- Every way in is a link, so a Ctrl or ⌘ click opens a new tab and a reload
  keeps the form. The top bar's New transaction carries the screen it opened
  from as `origin`.
- Save on New returns to that origin with the new row highlighted; Save on a
  Correction or Refund returns to the transaction's detail. Cancel and the
  back link work as on phone, and Escape on the page does nothing.
- The desktop form keeps its look: one card with Cancel and Save in its foot.
- New wallet stays a dialog over its screen, as it is short and is not
  transaction entry.

## Considered options

- Keep the dialog and fix reload and new tab by putting it on the address:
  rejected because the form would still have two hosts to keep in step.

## Consequences

- The record-transaction dialog, its context, the detail and row-menu entry
  dialogs and the desktop Saved notice are gone; the entry dialog remains for
  New wallet only.
- Entering a transaction leaves the screen behind it; the origin brings the
  person back to it.
