import type { Currency } from "@bookkeeping/domain/money";
import {
  formatMoney,
  formatMoneyParts,
  formatMoneySpoken,
} from "@bookkeeping/domain/money";
import type { ApiMoney } from "@/core/api/money";
import { parseApiMoney } from "@/core/api/money";
import { cn } from "@/shared/helpers/cn";

interface MoneyProps {
  amount: ApiMoney;
  /** Prefixed as given, such as "−" when the figure's meaning carries it. */
  sign?: string;
  /** Display figures step the currency symbol and fraction down. */
  display?: boolean;
  className?: string;
}

/**
 * A THB figure in bold Inter with tabular digits, always two decimals and
 * negatives in parentheses, never rounded. Screen readers hear a true minus.
 */
export function Money({
  amount,
  sign = "",
  display = false,
  className,
}: Readonly<MoneyProps>) {
  const amountInMinorUnits = parseApiMoney(amount);
  const currency: Currency = amount.currency;

  const spoken = (
    <span className="sr-only">
      {sign}
      {formatMoneySpoken({ amountInMinorUnits, currency })}
    </span>
  );

  if (!display) {
    const visible = formatMoney({ amountInMinorUnits, currency });
    if (visible === formatMoneySpoken({ amountInMinorUnits, currency })) {
      return (
        <span className={cn("money", className)} translate="no">
          {sign}
          {visible}
        </span>
      );
    }
    return (
      <span className={cn("money", className)} translate="no">
        {spoken}
        <span aria-hidden="true">
          {sign}
          {visible}
        </span>
      </span>
    );
  }

  const parts = formatMoneyParts({ amountInMinorUnits, currency });
  return (
    <span className={cn("money", className)} translate="no">
      {spoken}
      <span aria-hidden="true">
        {sign}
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
