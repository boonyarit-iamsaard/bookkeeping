import { formatCalendarDate } from "@bookkeeping/domain/dates";
import { formatMoney, parseMoneyInput } from "@bookkeeping/domain/money";
import type { TransactionType } from "@bookkeeping/domain/transactions";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import { useCategoryColors } from "@/features/categories/hooks/use-category-colors";
import { useInDrawerTransactionNavigation } from "@/features/transactions/components/transaction-drawer";
import { refundAllowanceLabel } from "@/features/transactions/linked-expense";
import type {
  EditableTransaction,
  LinkedExpenseView,
  WalletOption,
} from "@/features/transactions/transaction.types";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { walletOptionSpokenLabel } from "@/features/transactions/wallet-options";
import { WalletTypeIcon } from "@/features/wallets/components/wallet-type-icon";
import { WALLET_TYPE_LABELS } from "@/features/wallets/wallet-labels";
import { pickerRowTileClass } from "@/shared/components/picker-list";
import { Field, FieldDescription } from "@/shared/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { cn } from "@/shared/helpers/cn";
import { openInPlace } from "@/shared/helpers/plain-click";

// The capture form's pieces: its cards, fixed labels, the type once it is
// fixed, chips, wallet choice, and the readbacks of what Save will record and
// which expense a refund returns. Only the capture form's components compose
// them.

interface SaveLabelProps {
  type: TransactionType;
  amountText: string;
  walletName: string | undefined;
  destinationWalletName?: string;
}

/** "Save ฿120.00 · Cash" once the amount parses; plain "Save" before that. */
export function SaveLabel({
  type,
  amountText,
  walletName,
  destinationWalletName,
}: Readonly<SaveLabelProps>) {
  const parsed = parseMoneyInput({ text: amountText, currency: "THB" });
  if (!parsed.ok || parsed.value <= 0n || !walletName) {
    return "Save";
  }
  const figure = formatMoney({
    amountInMinorUnits: parsed.value,
    currency: "THB",
  });
  if (type === "transfer" && destinationWalletName) {
    return (
      <span className="flex min-w-0 flex-col items-center gap-1 py-2">
        <span>
          Save{" "}
          <span className="money" translate="no">
            {figure}
          </span>
        </span>
        <span className="w-full text-sm font-normal wrap-break-word whitespace-normal">
          {walletName} → {destinationWalletName}
        </span>
      </span>
    );
  }
  // A long wallet name gives way so the figure always shows in full.
  return (
    <span className="flex min-w-0">
      <span className="shrink-0 whitespace-pre">
        Save{" "}
        <span className="money" translate="no">
          {figure}
        </span>{" "}
        ·{" "}
      </span>
      <span className="min-w-0 truncate">{walletName}</span>
    </span>
  );
}

interface FixedLabelProps {
  children: React.ReactNode;
  className?: string;
}

export function FixedLabel({ children, className }: Readonly<FixedLabelProps>) {
  return (
    <span
      data-slot="field-label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none",
        className,
      )}
    >
      {children}
    </span>
  );
}

interface LinkedCategoryFieldProps {
  expense: LinkedExpenseView;
}

/** A refund's fixed Category: the expense's, in its hue, never chosen here. */
export function LinkedCategoryField({
  expense,
}: Readonly<LinkedCategoryFieldProps>) {
  const colorOf = useCategoryColors();
  return (
    <Field>
      <FixedLabel>Category</FixedLabel>
      <p className="flex min-h-11 items-center gap-3 font-semibold">
        <CategoryTile
          color={expense.categoryId ? colorOf(expense.categoryId) : "neutral"}
          className="size-9 rounded-md"
        >
          <CategoryIcon iconId={expense.categoryIconId} className="size-4" />
        </CategoryTile>
        {expense.categoryLabel}
      </p>
      <FieldDescription>
        Follows the expense’s category, including later changes.
      </FieldDescription>
    </Field>
  );
}

interface LinkedExpenseChipProps {
  expense: LinkedExpenseView;
}

/** The refunded expense read back: category, date, amount, and what is left. */
export function LinkedExpenseChip({
  expense,
}: Readonly<LinkedExpenseChipProps>) {
  const colorOf = useCategoryColors();
  const inDrawer = useInDrawerTransactionNavigation();
  return (
    <Link
      to="/transactions/$transactionId"
      params={{ transactionId: expense.id }}
      onClick={openInPlace(
        inDrawer
          ? () =>
              inDrawer.openCorrection({
                transactionId: expense.id,
                transactionType: "expense",
              })
          : null,
      )}
      aria-label={`Refund of ${expense.categoryLabel}, ${expense.amountLabel} on ${formatCalendarDate(expense.transactionDate)}, ${refundAllowanceLabel(expense)} left to refund. Open the expense.`}
      className="bg-muted hover:bg-accent focus-visible:ring-ring/45 flex min-h-16 min-w-0 items-center gap-3.5 rounded-xl px-3 py-2.5 transition-colors duration-150 outline-none focus-visible:ring-[3px] motion-reduce:transition-none"
    >
      <CategoryTile
        color={expense.categoryId ? colorOf(expense.categoryId) : "neutral"}
      >
        <CategoryIcon iconId={expense.categoryIconId} />
      </CategoryTile>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="block text-base leading-snug font-semibold wrap-break-word">
          <span className="text-muted-foreground font-normal">Refund of</span>{" "}
          {expense.categoryLabel}
        </span>
        <span className="text-muted-foreground block text-sm wrap-break-word">
          <span className="money" translate="no">
            {expense.amountLabel}
          </span>{" "}
          ·{" "}
          <span className="whitespace-nowrap">
            {formatCalendarDate(expense.transactionDate)}
          </span>
        </span>
        <span className="text-secondary-foreground block text-sm font-semibold">
          <span className="money" translate="no">
            {refundAllowanceLabel(expense)}
          </span>{" "}
          left to refund
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        strokeWidth={1.75}
        className="text-muted-foreground size-4 shrink-0"
      />
    </Link>
  );
}

interface TransactionTypeFieldProps {
  fixedType: TransactionType | undefined;
  linked: LinkedExpenseView | undefined;
  editing: EditableTransaction | undefined;
  /** Hides the "Type" label from sight when a section title already reads "Type". */
  labelClassName?: string;
  children: React.ReactNode;
}

export function TransactionTypeField({
  fixedType,
  linked,
  editing,
  labelClassName,
  children,
}: Readonly<TransactionTypeFieldProps>) {
  if (linked) {
    return (
      <Field className="min-w-0">
        <FixedLabel className={labelClassName}>Type</FixedLabel>
        <p className="flex min-h-6 items-center font-semibold">Refund</p>
        <LinkedExpenseChip expense={linked} />
        <FieldDescription>
          {editing
            ? "The type and the linked expense are fixed once saved. To change them, delete this refund and record it again."
            : "Money returned for this expense. It reduces expenses rather than counting as income."}
        </FieldDescription>
      </Field>
    );
  }
  if (fixedType) {
    return (
      <Field>
        <FixedLabel className={labelClassName}>Type</FixedLabel>
        <p className="flex min-h-6 items-center font-semibold">
          {TRANSACTION_TYPE_LABELS[fixedType]}
        </p>
        <FieldDescription>
          The type is fixed once saved. To change it, delete this transaction
          and record it again.
        </FieldDescription>
      </Field>
    );
  }
  return children;
}

interface WalletSelectProps {
  id: string;
  name: string;
  wallets: readonly WalletOption[];
  /** The form's value; "" means nothing chosen yet. */
  value: string;
  placeholder: string;
  onValueChange: (value: string) => void;
  onBlur: () => void;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
  /** One-line 36px rows, as the desktop form's other lists. */
  desktop?: boolean;
}

function submitFormOnEnter(event: React.KeyboardEvent<HTMLElement>): void {
  if (event.key === "Enter") {
    event.preventDefault();
    event.currentTarget.closest("form")?.requestSubmit();
  }
}

/** A wallet choice with its type, balance, and archived state in the list. */
export function WalletSelect({
  id,
  name,
  wallets,
  value,
  placeholder,
  onValueChange,
  onBlur,
  desktop = false,
  ...aria
}: Readonly<WalletSelectProps>) {
  const byId = new Map(wallets.map((wallet) => [wallet.id, wallet]));
  return (
    <Select
      name={name}
      value={value || null}
      onValueChange={(next) => onValueChange(next ?? "")}
    >
      <SelectTrigger
        id={id}
        onBlur={onBlur}
        // On desktop Enter on the closed field saves, as the other pickers do.
        onKeyDown={desktop ? submitFormOnEnter : undefined}
        {...aria}
      >
        <SelectValue>
          {(selected: string | null) => {
            const wallet = selected ? byId.get(selected) : undefined;
            if (!wallet) {
              return (
                <span className="text-muted-foreground truncate">
                  {placeholder}
                </span>
              );
            }
            return (
              <>
                <WalletTypeIcon type={wallet.type} className="size-4" />
                <span className="truncate">{wallet.name}</span>
                {wallet.archived && (
                  <span className="text-muted-foreground shrink-0">
                    · Archived
                  </span>
                )}
              </>
            );
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {wallets.map((wallet) =>
          desktop ? (
            <SelectItem
              key={wallet.id}
              value={wallet.id}
              label={wallet.name}
              aria-label={walletOptionSpokenLabel(wallet)}
              className="min-h-9 py-1.5 sm:min-h-9"
            >
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className={cn(pickerRowTileClass, "bg-muted text-foreground")}
                >
                  <WalletTypeIcon type={wallet.type} />
                </span>
                <span title={wallet.name} className="min-w-0 flex-1 truncate">
                  {wallet.name}
                  {wallet.archived && (
                    <span className="text-muted-foreground"> · Archived</span>
                  )}
                </span>
                <span
                  className="money text-muted-foreground shrink-0 text-[0.8125rem] whitespace-nowrap tabular-nums"
                  translate="no"
                >
                  {wallet.balanceLabel}
                </span>
              </span>
            </SelectItem>
          ) : (
            <SelectItem
              key={wallet.id}
              value={wallet.id}
              label={wallet.name}
              className="min-h-14"
            >
              <span className="flex items-center gap-3">
                <span className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-md">
                  <WalletTypeIcon type={wallet.type} className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">
                    {wallet.name}
                    {wallet.archived && (
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · Archived
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {WALLET_TYPE_LABELS[wallet.type]} ·{" "}
                    <span className="money" translate="no">
                      {wallet.balanceLabel}
                    </span>
                  </span>
                </span>
              </span>
            </SelectItem>
          ),
        )}
      </SelectContent>
    </Select>
  );
}
