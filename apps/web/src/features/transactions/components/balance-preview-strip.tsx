import { useSelector } from "@tanstack/react-form";
import { useSuspenseQuery } from "@tanstack/react-query";
import { parseApiMoney } from "@/core/api/money";
import { walletQueries } from "@/core/api/queries";
import type {
  BalancePreview,
  EntryPreview,
} from "@/features/transactions/entry-preview";
import {
  entryPreview,
  MISSING,
  previewMoney,
} from "@/features/transactions/entry-preview";
import type { TransactionEntryForm } from "@/features/transactions/hooks/use-transaction-entry-form";
import { cn } from "@/shared/helpers/cn";

interface FigureProps {
  children: string;
}

function Figure({ children }: Readonly<FigureProps>) {
  return (
    <span className="money" translate="no">
      {children}
    </span>
  );
}

function Arrow() {
  return <span className="text-muted-foreground px-1"> → </span>;
}

interface PreviewChangeValueProps {
  now: bigint;
  after: bigint | null;
}

function PreviewChangeValue({ now, after }: Readonly<PreviewChangeValueProps>) {
  if (after !== null && after === now) {
    return (
      <span className="flex flex-wrap items-baseline justify-end gap-2 font-semibold">
        <span className="text-muted-foreground font-medium">
          <Figure>{previewMoney(now)}</Figure>
        </span>
        <span className="text-muted-foreground text-xs font-normal">
          Unchanged
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-baseline justify-end font-semibold">
      <span className="text-muted-foreground font-medium">
        <Figure>{previewMoney(now)}</Figure>
      </span>
      <Arrow />
      <Figure>{previewMoney(after)}</Figure>
    </span>
  );
}

interface BalanceRowProps {
  label: string;
  now: bigint;
  after: bigint | null;
}

function BalanceRow({ label, now, after }: Readonly<BalanceRowProps>) {
  return (
    <li className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground min-w-0 truncate">{label}</span>
      <PreviewChangeValue now={now} after={after} />
    </li>
  );
}

function balanceLabel(wallet: Readonly<BalancePreview>): string {
  if (wallet.role === "from") {
    return `From · ${wallet.name}`;
  }
  if (wallet.role === "to") {
    return `To · ${wallet.name}`;
  }
  return wallet.name;
}

interface BalancePreviewListProps {
  preview: EntryPreview;
}

function BalancePreviewList({ preview }: Readonly<BalancePreviewListProps>) {
  if (preview.balances.length === 0 && !preview.refundAllowance) {
    return <p className="text-muted-foreground text-sm">{MISSING}</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {preview.balances.map((wallet) => (
        <BalanceRow
          key={wallet.id}
          label={balanceLabel(wallet)}
          now={wallet.now}
          after={wallet.after}
        />
      ))}
      {preview.refundAllowance && (
        <BalanceRow
          label="Refund allowance"
          now={preview.refundAllowance.now}
          after={preview.refundAllowance.after}
        />
      )}
    </ul>
  );
}

interface BalancePreviewStripProps {
  entryForm: TransactionEntryForm;
  /** Cancel and Save, pinned directly below the balance strip. */
  renderActions: (state: { unchanged: boolean }) => React.ReactNode;
  className?: string;
}

/**
 * Compact Balance after saving strip pinned above Cancel and plain Save.
 */
export function BalancePreviewStrip({
  entryForm,
  renderActions,
  className,
}: Readonly<BalancePreviewStripProps>) {
  const { form, entry } = entryForm;
  const values = useSelector(form.store, (state) => state.values);
  const { data } = useSuspenseQuery(walletQueries.list());
  const correcting = Boolean(entry.correcting);
  const preview = entryPreview({
    values,
    saved: correcting ? entry.initialValues : undefined,
    linkedExpense: entry.linkedExpense,
    wallets: data.items.map((wallet) => ({
      id: wallet.id,
      name: wallet.name,
      balance: parseApiMoney(wallet.balance),
    })),
  });

  return (
    <section
      aria-label="Balance after saving"
      className={cn(
        "bg-card flex shrink-0 flex-col gap-4 border-t px-6 py-4",
        className,
      )}
    >
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs font-medium">
          Balance after saving
        </p>
        <BalancePreviewList preview={preview} />
      </div>
      <div className="flex items-center justify-end gap-2">
        {renderActions({ unchanged: preview.unchanged })}
      </div>
    </section>
  );
}
