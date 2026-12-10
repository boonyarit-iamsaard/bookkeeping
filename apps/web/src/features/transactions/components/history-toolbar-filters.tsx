import { TRANSACTION_TYPES } from "@bookkeeping/domain/transactions";
import { ListFilter } from "lucide-react";
import type { components } from "@/core/api/openapi.gen";
import { categoryGroups } from "@/features/transactions/components/history-filters";
import { HistoryTagsPopover } from "@/features/transactions/components/history-tags-popover";
import {
  changeHistoryFilter,
  toggleHistoryTag,
} from "@/features/transactions/history-filter-change";
import type {
  HistoryFilterKey,
  HistoryFilterValues,
} from "@/features/transactions/history-schema";
import { HISTORY_FILTER_KEYS } from "@/features/transactions/history-schema";
import { useShowHistoryFilters } from "@/features/transactions/hooks/use-show-history-filters";
import { TRANSACTION_TYPE_LABELS } from "@/features/transactions/transaction-labels";
import { DatePicker } from "@/shared/components/date-picker";
import { FilterSelect } from "@/shared/components/filter-select";
import { Button } from "@/shared/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { cn } from "@/shared/helpers/cn";
import { useToday } from "@/shared/hooks/use-today";

type ApiWallet = components["schemas"]["Wallet"];
type ApiCategory = components["schemas"]["Category"];
type ApiTag = components["schemas"]["TagSummary"];

interface HistoryFilterFieldsProps {
  walletId?: string;
  wallets?: readonly ApiWallet[];
  categories: readonly ApiCategory[];
  /** The address's raw filter values: the one source of truth, so a bad value shows as typed. */
  values: Readonly<HistoryFilterValues>;
}

interface HistoryToolbarFiltersProps extends HistoryFilterFieldsProps {
  tags: readonly ApiTag[];
}

function Field({
  id,
  label,
  wide = false,
  children,
}: Readonly<{
  id: string;
  label: string;
  /** Spans both columns. */
  wide?: boolean;
  children: React.ReactNode;
}>) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 text-sm font-semibold",
        wide && "col-span-2",
      )}
    >
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

/** Single-choice filters that are set; the Tags button counts its own. */
function activeFilterCount(
  values: Readonly<HistoryFilterValues>,
  walletId?: string,
) {
  return HISTORY_FILTER_KEYS.filter(
    (key) => !(walletId && key === "walletId") && values[key] !== undefined,
  ).length;
}

/**
 * From 1024px the history's filters, stacked in two columns. Each change
 * writes the address at once, so there is nothing to apply.
 */
function HistoryFilterFields({
  walletId,
  wallets = [],
  categories,
  values,
}: Readonly<HistoryFilterFieldsProps>) {
  const show = useShowHistoryFilters(walletId);
  const today = useToday();

  function change(key: HistoryFilterKey) {
    return (value: string) =>
      show((current) => changeHistoryFilter(current, { key, value }));
  }

  return (
    <search aria-label="Filter transactions" className="grid grid-cols-2 gap-3">
      <Field id="history-from" label="From">
        <DatePicker
          id="history-from"
          today={today}
          max={today}
          value={values.from ?? ""}
          onChange={change("from")}
          placeholder="Any date"
          clearable
          keepMalformed
        />
      </Field>
      <Field id="history-to" label="To">
        <DatePicker
          id="history-to"
          today={today}
          max={today}
          value={values.to ?? ""}
          onChange={change("to")}
          placeholder="Any date"
          clearable
          keepMalformed
        />
      </Field>
      {!walletId && (
        <Field id="history-walletId" label="Wallet">
          <FilterSelect
            id="history-walletId"
            name="walletId"
            value={values.walletId ?? ""}
            onValueChange={change("walletId")}
            allLabel="All wallets"
            groups={[
              {
                options: wallets.map((wallet) => ({
                  value: wallet.id,
                  label: wallet.name,
                  hint: wallet.archivedAt ? "Archived" : undefined,
                })),
              },
            ]}
          />
        </Field>
      )}
      <Field id="history-type" label="Type" wide={Boolean(walletId)}>
        <FilterSelect
          id="history-type"
          name="type"
          value={values.type ?? ""}
          onValueChange={change("type")}
          allLabel="All types"
          groups={[
            {
              options: TRANSACTION_TYPES.map((type) => ({
                value: type,
                label: TRANSACTION_TYPE_LABELS[type],
              })),
            },
          ]}
        />
      </Field>
      <Field id="history-categoryId" label="Category" wide>
        <FilterSelect
          id="history-categoryId"
          name="categoryId"
          value={values.categoryId ?? ""}
          onValueChange={change("categoryId")}
          allLabel="All categories"
          groups={categoryGroups(categories)}
        />
      </Field>
    </search>
  );
}

/**
 * Tags and Filters in the table's toolbar: each a button counting what is on,
 * opening its own list. Tags come first, as the one filter whose list keeps growing.
 */
export function HistoryToolbarFilters(
  props: Readonly<HistoryToolbarFiltersProps>,
) {
  const { tags, ...fields } = props;
  const { values, walletId } = fields;
  const show = useShowHistoryFilters(walletId);
  const count = activeFilterCount(values, walletId);
  return (
    <>
      <HistoryTagsPopover
        tags={tags}
        chosen={values.tagId ?? []}
        onToggle={(tagId) =>
          show((current) => toggleHistoryTag(current, tagId))
        }
      />
      <Popover>
        <PopoverTrigger render={<Button variant="outline" size="sm" />}>
          <ListFilter aria-hidden="true" strokeWidth={1.75} />
          Filters{count > 0 ? ` · ${count}` : ""}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-(--available-height) w-[26rem] max-w-[calc(100vw-2rem)] [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-y-auto overscroll-contain p-4"
        >
          <HistoryFilterFields {...fields} />
        </PopoverContent>
      </Popover>
    </>
  );
}
