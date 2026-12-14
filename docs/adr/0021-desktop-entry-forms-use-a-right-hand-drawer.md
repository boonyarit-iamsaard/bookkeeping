# Desktop entry forms use a right-hand drawer

Supersedes ADR 0019. Amends ADRs 0017 and 0020.

ADR 0019 made desktop transaction entry a full page to eliminate dual-host drift
and keep reload and Ctrl-click working, which forced a 6–7 field form into a
wide two-column workspace with a sticky Entry Summary rail. On desktop (from
1024px), all entry and edit forms now standardize on a full-height right-hand
drawer over the current screen, with transaction entry (New transaction,
Correction, and Record refund) adopting it first and New wallet, Edit category,
and Edit tag following in later work.

- **Geometry, motion, and dismissal**: Fixed `30rem` (`480px`) width, full
  `100dvh` height flush to the right edge with `rounded-l-3xl` (24px) left
  corners, `--shadow-float` over the Scrim, sliding in from the right (`260ms`
  `ease-out-expo`). `✕`, Cancel, and Escape close it; scrim clicks close it only
  while untouched (`dirty` blocks pointer dismissal).
- **URL and host model**: In-app triggers open the drawer over the current
  screen without changing the URL. Direct URLs (`/transactions/new`,
  `/transactions/:id/edit`, `/transactions/:id/refund`) remain valid and render
  the exact same single-column form body inside a centered `30rem` (`480px`)
  card, keeping one form layout across both hosts.
- **In-drawer linked navigation**: Clicking Record refund, a linked refund row,
  or a Linked expense chip swaps the view in place inside the same `30rem`
  drawer with a `‹` Back button in the header (no stacked drawers, no layout
  shift). Saving a Refund opened from an expense's Correction returns to that
  Correction; saving a Refund opened from a table row menu closes the drawer.
  Switching views while dirty follows the app's lightweight dismissal rule
  (discards unsaved edits without a confirmation prompt; `‹` Back reloads the
  parent fresh).
- **Balance preview and pinned footer**: Drops the wide `EntrySummaryPanel`
  field-by-field readback. Keeps a compact **Balance after saving** strip
  pinned right above Cancel and plain **Save** (disabled when unchanged on a
  Correction): one row per affected wallet (one for Expense or Income, two for
  Transfer showing Source wallet and Destination wallet), plus **Refund
  allowance** (`now → after`) on a Refund, showing `—` until the amount parses
  and `Unchanged` when now equals after.
- **Desktop field scale and grouping**: Standard desktop controls unify at
  `40px` (`control-desktop`, including Note), quick chips stay `28px`, and
  desktop `AmountInput` steps down from phone's `64px / 30px` to a compact
  prominent `48px` (`~20–22px` tabular money). Main form fields (including
  Category, Tag, and Note) use a clean vertical stack with subtle hairline
  dividers (no `h2` section titles); distinct sub-sections on Correction
  (Refunds, recording-time metadata, refund constraints, and Delete) sit at the
  bottom of the scrolling body behind hairlines, keeping the pinned footer
  calm.
- **Post-save feedback**: Save closes the drawer and refreshes the screen behind
  in place, highlighting the saved row when visible on the current page and
  showing the floating `EntrySavedNotice` (with an action to reopen the
  transaction in the drawer) when it lands outside the current page or filter.
- **Scope and boundaries**: Transaction entry migrates first; New wallet, Edit
  category, and Edit tag remain on their current centered dialogs until
  follow-up work migrates them to this drawer. Edit tag has since moved: a tag
  name or its row menu's Edit on the desktop Tags table opens it in this
  drawer, with no address of its own. Destructive confirmation alerts
  (`AlertDialog`) and sub-task pickers/create dialogs stay centered; multi-panel
  settings screens (Wallet management) remain full pages. Phone (below 1024px)
  is unchanged.

## Considered options

- Keep full-page transaction entry (ADR 0019): rejected because 6–7 fields do
  not justify a wide desktop workspace and leaving the table breaks bookkeeping
  context.
- Centered content-height modal (`SheetPortal`): rejected because Correction's
  Refunds section and Delete feel cramped in an `85dvh` box and height shifts
  between forms.
- URL-driven drawer (search param or masked route): rejected because opening New
  transaction from any screen's top bar adds router coupling across every
  route; a shared single-column form body on direct URLs avoids ADR 0017's
  layout drift without that complexity.
- Wide two-column drawer keeping `EntrySummaryPanel`: rejected because echoing
  6–7 visible fields beside themselves wastes width and obscures the table
  behind.

## Consequences

- Browser reload closes an open drawer, and Ctrl/⌘-click on direct links opens
  the `30rem` centered-card fallback page rather than a drawer over the list.
- Desktop entry forms gain one fixed-width container (`30rem`) with zero layout
  shift when moving between New transaction, Correction, and Record refund (and
  later other forms).
- `DESIGN.md` updates ship alongside the transaction-form implementation rather
  than ahead of the code.
