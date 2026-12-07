# Wallet management opens in the entry drawer

Amends ADR 0021.

ADR 0021 kept Wallet management a full page as a multi-panel settings screen.
On desktop (from 1024px) it now opens in the same `30rem` right-hand drawer as
New wallet, from the wallet page's Manage button and the wallet table's row
menu, because its content (one Opening correction plus three single-button
actions) fits a single column and leaving the wallet's history to reach it
breaks context the same way full-page transaction entry did.

- **Body shape mirrors Correction**: Opening balance and opening date lead the
  body, with Cancel and a pinned **Save** (disabled while unchanged) that
  performs only the Opening correction. Savings wallet, Archive, and Delete
  (inline confirm) sit below behind hairlines and act immediately, reporting
  inside their own section while the drawer stays open.
- **Dirty and dismissal**: Only edited opening fields count as dirty; toggles
  are already saved and never block scrim dismissal.
- **Saving and deleting**: Save closes the drawer, refreshes the screen behind,
  and shows a floating notice. Delete closes the drawer and shows "Wallet
  deleted."; from the wallet's own page it also navigates to `/wallets`, since
  the screen behind no longer exists.
- **One wallet host**: New wallet and Wallet management are two views of one
  `WalletDrawer`, separate from the transaction drawer, with no Back navigation
  between them. `/wallets/new` and `/wallets/:id/manage` remain direct-URL
  fallbacks rendering the same body in a centered `30rem` card. Phone is
  unchanged.

## Considered options

- Keep the full-page management screen (ADR 0021): rejected because four short
  actions do not justify a wide two-column page away from the wallet history.
- One form saving the opening and Savings wallet together: rejected because it
  turns two independent writes into one non-atomic Save whose partial failure
  the user would have to untangle.
- Stacked panels each with its own button and no pinned footer: rejected
  because it breaks the drawer's pinned-footer rule that every other entry
  form follows.
