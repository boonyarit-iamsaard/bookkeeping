import type { Currency } from "@bookkeeping/domain/money";
import { formatMoney, formatMoneyParts } from "@bookkeeping/domain/money";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney } from "@/core/api/money";
import { cn } from "@/shared/helpers/cn";

interface MoneyProps {
  amount: ApiMoney;
  /** Shows the figure as an outflow with a true minus. */
  outflow?: boolean;
  /** Display figures step the currency symbol and fraction down. */
  display?: boolean;
  className?: string;
}

/**
 * A THB figure in bold Inter with tabular digits, always two decimals and
 * negatives prefixed with a true minus, never rounded.
 */
export function Money({
  amount,
  outflow = false,
  display = false,
  className,
}: Readonly<MoneyProps>) {
  const parsed = parseApiMoney(amount);
  const amountInMinorUnits = outflow ? -parsed : parsed;
  const currency: Currency = amount.currency;
  const rootClassName = cn("money", className);
  const formatted = formatMoney({ amountInMinorUnits, currency });

  if (!display) {
    return (
      <span className={rootClassName} translate="no">
        {formatted}
      </span>
    );
  }

  const parts = formatMoneyParts({ amountInMinorUnits, currency });
  return (
    <span className={rootClassName} translate="no">
      <span className="sr-only">{formatted}</span>
      <span aria-hidden="true">
        {parts.sign}
        <span className="mr-[0.08em] text-[0.6em] font-semibold opacity-70">
          {parts.symbol}
        </span>
        {parts.whole}
        <span className="text-[0.6em] font-semibold opacity-70">
          .{parts.fraction}
        </span>
      </span>
    </span>
  );
}
