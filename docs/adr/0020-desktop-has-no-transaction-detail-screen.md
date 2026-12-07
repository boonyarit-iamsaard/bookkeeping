# Desktop has no transaction detail screen

Amends ADRs 0017 and 0019.

ADR 0017 gave each screen a phone and a desktop composition, including the
transaction detail. Once ADR 0019 made the Correction a page on both shells,
the desktop detail repeated the Correction's fields read-only and added one
click before any change. From 1024px opening a transaction now opens its
Correction page; phone keeps its detail screen.

- `/transactions/:id` redirects to `/transactions/:id/edit` on desktop,
  replacing the history entry, so Back skips it.
- History, wallet-page and home rows link straight to the Correction and carry
  `origin`. The row menu drops Edit and keeps Refund and Delete.
- A Correction or Refund with no origin returns to history page 1, Save
  highlighting the row. Its back link reads "Back to transactions". This
  replaces ADR 0019's "From the detail screen, or from an address with no
  origin, Save and Cancel return to the detail" on desktop.
- An expense's refunds card sits under the Correction's field card, so its
  refunds and Record refund stay one click away.

## Considered options

- Keep the desktop detail and restyle it to match the entry pages: rejected
  because it would still be a read-only copy of the Correction.

## Consequences

- The desktop detail composition is gone; a link to a transaction's detail
  works on both shells.
- Opening a transaction on desktop shows an editable form; nothing is saved
  until Save.
