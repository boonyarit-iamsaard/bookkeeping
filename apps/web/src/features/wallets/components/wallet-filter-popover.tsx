import { WALLET_TYPES } from "@bookkeeping/domain/wallets";
import { ListFilter } from "lucide-react";
import type {
  WalletFilterKey,
  WalletFilterValues,
} from "@/features/wallets/wallet-filters";
import {
  changeWalletFilter,
  WALLET_FILTER_KEYS,
  WALLET_HELD_AS_FILTERS,
  WALLET_HELD_AS_LABELS,
  WALLET_STATUS_FILTERS,
  WALLET_STATUS_LABELS,
} from "@/features/wallets/wallet-filters";
import { WALLET_TYPE_LABELS } from "@/features/wallets/wallet-labels";
import { FilterSelect } from "@/shared/components/filter-select";
import { Button } from "@/shared/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";

interface WalletFilterPopoverProps {
  values: Readonly<WalletFilterValues>;
  onChange: (next: WalletFilterValues) => void;
}

function Field({
  id,
  label,
  children,
}: Readonly<{
  id: string;
  label: string;
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function activeFilterCount(values: Readonly<WalletFilterValues>) {
  return WALLET_FILTER_KEYS.filter((key) => values[key] !== undefined).length;
}

function WalletFilterFields({
  values,
  onChange,
}: Readonly<WalletFilterPopoverProps>) {
  function change(key: WalletFilterKey) {
    return (value: string) =>
      onChange(changeWalletFilter(values, { key, value }));
  }

  return (
    <search aria-label="Filter wallets" className="flex flex-col gap-3">
      <Field id="wallet-status" label="Status">
        <FilterSelect
          id="wallet-status"
          name="status"
          value={values.status ?? ""}
          onValueChange={change("status")}
          allLabel="All"
          groups={[
            {
              options: WALLET_STATUS_FILTERS.map((status) => ({
                value: status,
                label: WALLET_STATUS_LABELS[status],
              })),
            },
          ]}
        />
      </Field>
      <Field id="wallet-type" label="Type">
        <FilterSelect
          id="wallet-type"
          name="type"
          value={values.type ?? ""}
          onValueChange={change("type")}
          allLabel="All types"
          groups={[
            {
              options: WALLET_TYPES.map((type) => ({
                value: type,
                label: WALLET_TYPE_LABELS[type],
              })),
            },
          ]}
        />
      </Field>
      <Field id="wallet-heldAs" label="Held as">
        <FilterSelect
          id="wallet-heldAs"
          name="heldAs"
          value={values.heldAs ?? ""}
          onValueChange={change("heldAs")}
          allLabel="All"
          groups={[
            {
              options: WALLET_HELD_AS_FILTERS.map((heldAs) => ({
                value: heldAs,
                label: WALLET_HELD_AS_LABELS[heldAs],
              })),
            },
          ]}
        />
      </Field>
    </search>
  );
}

/** Filters in the Wallets table toolbar: a button counting active filters, opening Status, Type, and Held as selectors. */
export function WalletFilterPopover(props: Readonly<WalletFilterPopoverProps>) {
  const count = activeFilterCount(props.values);
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <ListFilter aria-hidden="true" strokeWidth={1.75} />
        Filters{count > 0 ? ` · ${count}` : ""}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-[20rem] max-w-[calc(100vw-2rem)] [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-y-auto overscroll-contain p-4"
      >
        <WalletFilterFields {...props} />
      </PopoverContent>
    </Popover>
  );
}
