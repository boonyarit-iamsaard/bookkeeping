import type { Currency } from "@bookkeeping/domain/money";
import {
  formatMoney,
  formatMoneyParts,
  formatMoneySpoken,
} from "@bookkeeping/domain/money";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney } from "@/core/api/money";
import { cn } from "@/shared/helpers/cn";

/** Reserves the width of a closing `)` so bare figures and headers align with bracketed outflows. */
export const COLUMN_ALIGNED_CLOSE_CLASS = "after:invisible after:content-[')']";

interface MoneyProps {
  amount: ApiMoney;
  /** Shows the figure as an outflow: in parentheses, read with a minus. */
  outflow?: boolean;
  /** Display figures step the currency symbol and fraction down. */
  display?: boolean;
  /**
   * In a right-aligned figure column, a figure without parentheses reserves
   * the width of `)` so its digits line up with bracketed figures.
   */
  columnAligned?: boolean;
  className?: string;
}

/**
 * A THB figure in bold Inter with tabular digits, always two decimals and
 * negatives in parentheses, never rounded. Screen readers hear a true minus.
 */
export function Money({
  amount,
  outflow = false,
  display = false,
  columnAligned = false,
  className,
}: Readonly<MoneyProps>) {
  const parsed = parseApiMoney(amount);
  const amountInMinorUnits = outflow ? -parsed : parsed;
  const currency: Currency = amount.currency;
  // A pseudo-element keeps the reserved `)` out of textContent, and being
  // invisible, out of what screen readers announce.
  const rootClassName = cn(
    "money",
    columnAligned && amountInMinorUnits >= 0n && COLUMN_ALIGNED_CLOSE_CLASS,
    className,
  );

  const spoken = (
    <span className="sr-only">
      {formatMoneySpoken({ amountInMinorUnits, currency })}
    </span>
  );

  if (!display) {
    const visible = formatMoney({ amountInMinorUnits, currency });
    if (amountInMinorUnits >= 0n) {
      return (
        <span className={rootClassName} translate="no">
          {visible}
        </span>
      );
    }
    return (
      <span className={rootClassName} translate="no">
        {spoken}
        <span aria-hidden="true">{visible}</span>
      </span>
    );
  }

  const parts = formatMoneyParts({ amountInMinorUnits, currency });
  return (
    <span className={rootClassName} translate="no">
      {spoken}
      <span aria-hidden="true">
        {parts.open}
        <span className="mr-[0.08em] text-[0.6em] font-semibold opacity-70">
          {parts.symbol}
        </span>
        {parts.whole}
        <span className="text-[0.6em] font-semibold opacity-70">
          .{parts.fraction}
        </span>
        {parts.close}
      </span>
    </span>
  );
}
