import type { LucideIcon } from "lucide-react";
import {
  ChartPie,
  FolderTree,
  Hash,
  House,
  ReceiptText,
  Wallet,
} from "lucide-react";

export interface Destination {
  to: "/" | "/transactions" | "/wallets" | "/reports" | "/categories" | "/tags";
  label: string;
  icon: LucideIcon;
}

export interface DestinationGroup {
  label: string;
  destinations: readonly Destination[];
}

const HOME: Destination = { to: "/", label: "Home", icon: House };
const TRANSACTIONS: Destination = {
  to: "/transactions",
  label: "Transactions",
  icon: ReceiptText,
};
const WALLETS: Destination = { to: "/wallets", label: "Wallets", icon: Wallet };
const REPORTS: Destination = {
  to: "/reports",
  label: "Reports",
  icon: ChartPie,
};
const CATEGORIES: Destination = {
  to: "/categories",
  label: "Categories",
  icon: FolderTree,
};
const TAGS: Destination = { to: "/tags", label: "Tags", icon: Hash };

/** The four places the phone tab bar leads to, flanking the centre capture button. */
export const DESTINATIONS = [
  HOME,
  TRANSACTIONS,
  WALLETS,
  REPORTS,
] as const satisfies readonly Destination[];

/** The two labeled navigation groups in the desktop sidebar. */
export const DESKTOP_DESTINATION_GROUPS = [
  { label: "Overview", destinations: [HOME, REPORTS] },
  {
    label: "Manage",
    destinations: [TRANSACTIONS, WALLETS, CATEGORIES, TAGS],
  },
] as const satisfies readonly DestinationGroup[];
