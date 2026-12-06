import { useStore } from "@tanstack/react-form";
import { useSuspenseQuery } from "@tanstack/react-query";
import { parseApiMoney } from "@/core/api/money";
import { walletQueries } from "@/core/api/queries";
import { useCategoryCatalog } from "@/features/categories/hooks/use-category-catalog";
import { editTransactionTitle } from "@/features/transactions/components/edit-transaction";
import type {
  EntryPreview,
  PreviewRow,
} from "@/features/transactions/entry-preview";
import {
  entryPreview,
  MISSING,
  previewMoney,
} from "@/features/transactions/entry-preview";
import type { TransactionEntryForm } from "@/features/transactions/hooks/use-transaction-entry-form";
import type { EntryMode } from "@/features/transactions/transaction-entry";
import { cn } from "@/shared/helpers/cn";

/** The entry the panel is named after, as its screen's title reads it. */
function entryName(mode: Readonly<EntryMode>): string {
  switch (mode.kind) {
    case "record":
      return "New transaction";
    case "correct":
      return editTransactionTitle(mode.transaction.type);
    case "refund":
      return "Record refund";
  }
}

const ROWS_TITLE = {
  record: "Summary",
  correct: "Changes",
  refund: "Refund",
} as const satisfies Record<EntryMode["kind"], string>;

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
  // Padded, since a flex item drops the spaces around it.
  return <span className="text-muted-foreground px-1.5"> → </span>;
}

interface PanelSectionProps {
  title: string;
  children: React.ReactNode;
}

function PanelSection({ title, children }: Readonly<PanelSectionProps>) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </div>
  );
}

/** Each affected wallet's balance now → after saving; "—" while incomplete. */
interface BalanceListProps {
  preview: EntryPreview;
}

function BalanceList({ preview }: Readonly<BalanceListProps>) {
  if (preview.balances.length === 0) {
    return <p className="text-muted-foreground text-sm">{MISSING}</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {preview.balances.map((wallet) => (
        <li key={wallet.id} className="flex flex-col gap-0.5">
          <span className="text-muted-foreground truncate text-sm">
            {wallet.name}
          </span>
          {wallet.after !== null && wallet.after === wallet.now ? (
            <span className="flex flex-wrap items-baseline gap-2 text-lg font-semibold">
              <span className="text-muted-foreground font-medium">
                <Figure>{previewMoney(wallet.now)}</Figure>
              </span>
              <span className="text-muted-foreground text-sm font-normal">
                Unchanged
              </span>
            </span>
          ) : (
            <span className="flex flex-wrap items-baseline text-lg font-semibold">
              <span className="text-muted-foreground font-medium">
                <Figure>{previewMoney(wallet.now)}</Figure>
              </span>
              <Arrow />
              <Figure>{previewMoney(wallet.after)}</Figure>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The entry's values; a Correction's as "was → now", or "No changes yet". */
interface PreviewRowsProps {
  preview: EntryPreview;
  correcting: boolean;
}

function PreviewRows({ preview, correcting }: Readonly<PreviewRowsProps>) {
  const { rows, refundAllowance } = preview;
  if (correcting && rows.length === 0) {
    return <p className="text-muted-foreground text-sm">No changes yet</p>;
  }
  const all: PreviewRow[] = refundAllowance
    ? [
        ...rows,
        {
          key: "refundAllowance",
          label: "Refund allowance",
          was: previewMoney(refundAllowance.now),
          value: previewMoney(refundAllowance.after),
          kind: "money",
        },
      ]
    : [...rows];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
      {all.map((row) => (
        <div key={row.key} className="contents">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="flex min-w-0 flex-wrap items-baseline justify-end text-right font-medium">
            {row.was !== undefined && (
              <>
                <span className="text-muted-foreground font-normal">
                  {row.kind === "money" ? <Figure>{row.was}</Figure> : row.was}
                </span>
                <Arrow />
              </>
            )}
            {row.kind === "money" ? (
              <Figure>{row.value}</Figure>
            ) : (
              // Wraps rather than truncates, so a category's child stays read.
              <span className="min-w-0 wrap-break-word">{row.value}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface EntrySummaryPanelProps {
  entryForm: TransactionEntryForm;
  /** Save and Cancel, at the panel's foot. */
  actions: (state: { unchanged: boolean }) => React.ReactNode;
  className?: string;
}

/**
 * The desktop entry's sticky panel: a region named after the entry that leads
 * with the balance preview, reads the entry back, and ends with Save.
 */
export function EntrySummaryPanel({
  entryForm,
  actions,
  className,
}: Readonly<EntrySummaryPanelProps>) {
  const { form, entry, mode } = entryForm;
  const values = useStore(form.store, (state) => state.values);
  const { categories } = useCategoryCatalog();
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
    categories,
  });
  const unchanged = correcting && preview.rows.length === 0;

  return (
    <section
      aria-label={`${entryName(mode)} summary`}
      className={cn(
        "bg-card shadow-card flex flex-col overflow-hidden rounded-2xl",
        className,
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-6">
        <PanelSection title="Balance after saving">
          <BalanceList preview={preview} />
        </PanelSection>
        <hr className="border-border" />
        <PanelSection title={ROWS_TITLE[mode.kind]}>
          <PreviewRows preview={preview} correcting={correcting} />
        </PanelSection>
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t p-6 pt-5">
        {actions({ unchanged })}
      </div>
    </section>
  );
}
