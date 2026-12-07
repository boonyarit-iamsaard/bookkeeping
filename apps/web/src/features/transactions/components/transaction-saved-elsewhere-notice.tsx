import { Link } from "@tanstack/react-router";
import { SavedNotice } from "@/shared/components/saved-notice";

interface TransactionSavedElsewhereNoticeProps {
  /** The transaction an entry just saved, from the address's `created`. */
  savedId: string | undefined;
  /** The rows this page shows. */
  rows: readonly { id: string }[];
}

/**
 * Read back when a save returns to a history page that no longer shows the
 * row, because its date or a filter moved it, with a link to the transaction.
 */
export function TransactionSavedElsewhereNotice({
  savedId,
  rows,
}: Readonly<TransactionSavedElsewhereNoticeProps>) {
  if (!savedId || rows.some((row) => row.id === savedId)) {
    return null;
  }
  return (
    <SavedNotice>
      <span className="font-semibold">Saved.</span> It’s now outside this page
      or filter.{" "}
      <Link
        to="/transactions/$transactionId"
        params={{ transactionId: savedId }}
        className="text-link font-semibold underline underline-offset-4"
      >
        View transaction
      </Link>
    </SavedNotice>
  );
}
