import type { ErrorComponentProps } from "@tanstack/react-router";
import { ByShell } from "@/core/shell/by-shell";
import { HistoryErrorBoundary } from "@/features/transactions/components/history-error-boundary";
import { TransactionEntryDesktopError } from "@/features/transactions/screens/transaction-entry.desktop";

interface TransactionEntryErrorProps extends ErrorComponentProps {
  /** The phone screen's own load error; history's unless the route says otherwise. */
  phoneError?: React.ComponentType<ErrorComponentProps>;
}

/** An entry route's load error: the form card's place on desktop, the phone screen's own below. */
export function TransactionEntryError({
  phoneError: PhoneError = HistoryErrorBoundary,
  ...props
}: Readonly<TransactionEntryErrorProps>) {
  return (
    <ByShell
      phone={<PhoneError {...props} />}
      desktop={<TransactionEntryDesktopError reset={props.reset} />}
    />
  );
}
