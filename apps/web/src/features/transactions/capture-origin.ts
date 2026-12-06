import { z } from "zod";
import type { CaptureLinkSearch } from "@/core/shell/capture-link-search";
import type { HistorySearch } from "@/features/transactions/history-schema";

const INTERNAL_ORIGIN = "https://bookkeeping.invalid";
const ARRIVAL_KEY = "created" satisfies keyof HistorySearch;
const PAGE_KEY = "page" satisfies keyof HistorySearch;

interface CaptureLocation {
  pathname: string;
  searchStr: string;
}

export interface CaptureOrigin {
  pathname: string;
  search: string;
}

/** Where an entry's Save returns: its origin with the saved row marked. */
export interface EntryReturn {
  origin: CaptureOrigin;
  /** A new row lands on a list's first page, so history goes back there. */
  firstPage: boolean;
}

const searchValue = z.string().optional().catch(undefined);

/** Search parameters accepted by the capture route. */
export const captureSearchSchema = z.object({
  origin: searchValue,
  wallet: searchValue,
});

/** Search parameters accepted by the Correction and Refund routes. */
export const entrySearchSchema = captureSearchSchema.pick({ origin: true });

function pathWithSearch({ pathname, search }: Readonly<CaptureOrigin>): string {
  return `${pathname}${search}`;
}

function urlForCaptureOrigin(origin: Readonly<CaptureOrigin>): URL {
  return new URL(pathWithSearch(origin), INTERNAL_ORIGIN);
}

function homeCaptureOrigin(): CaptureOrigin {
  return { pathname: "/", search: "" };
}

/**
 * Where New returns when opened without a usable origin: Home on phone, as
 * before, and history on desktop, where a direct New lands its row.
 */
export function fallbackCaptureOrigin(
  shell: "phone" | "desktop",
): CaptureOrigin {
  return shell === "desktop"
    ? { pathname: "/transactions", search: "" }
    : homeCaptureOrigin();
}

function isCapturePathname(pathname: string): boolean {
  // Route matching ignores case, so capture is recognised in any case too.
  return /^\/transactions\/new\/?$/i.test(pathname);
}

function walletIdFromPathname(pathname: string): string | undefined {
  const walletId = /^\/wallets\/([^/]+)\/?$/.exec(pathname)?.[1];
  return walletId === "new" ? undefined : walletId;
}

function resetHistoryPage(url: URL): void {
  const isTransactionsHistory = url.pathname === "/transactions";
  const isWalletHistory = walletIdFromPathname(url.pathname) !== undefined;
  if (isTransactionsHistory || isWalletHistory) {
    url.searchParams.delete(PAGE_KEY);
  }
}

function captureLinkSearch(
  origin: string,
  wallet: string | undefined,
): CaptureLinkSearch {
  return wallet ? { origin, wallet } : { origin };
}

/**
 * The screen an entry opened from: a same-app absolute path to a signed-in
 * screen other than capture, keeping its query string; none when missing or
 * unsafe.
 */
export function parseEntryOrigin(
  origin: string | undefined,
  isSignedInPathname: (pathname: string) => boolean,
): CaptureOrigin | undefined {
  if (
    !origin?.startsWith("/") ||
    origin.startsWith("//") ||
    origin.includes("\\")
  ) {
    return undefined;
  }

  try {
    const url = new URL(origin, INTERNAL_ORIGIN);
    if (
      url.origin !== INTERNAL_ORIGIN ||
      isCapturePathname(url.pathname) ||
      !isSignedInPathname(url.pathname)
    ) {
      return undefined;
    }
    return { pathname: url.pathname, search: url.search };
  } catch {
    return undefined;
  }
}

/**
 * Builds capture link search from the screen's path, search, and optional
 * wallet. On capture itself the link passes on capture's own origin and
 * wallet, which the capture screen parses.
 */
export function captureSearchForLocation({
  pathname,
  searchStr,
}: Readonly<CaptureLocation>): CaptureLinkSearch {
  if (isCapturePathname(pathname)) {
    const search = captureSearchSchema.parse(
      Object.fromEntries(new URLSearchParams(searchStr)),
    );
    return captureLinkSearch(
      search.origin ?? pathWithSearch(homeCaptureOrigin()),
      search.wallet,
    );
  }

  return captureLinkSearch(
    pathWithSearch({ pathname, search: searchStr }),
    walletIdFromPathname(pathname),
  );
}

/** Builds the return link for Cancel, dropping any earlier arrival marker. */
export function captureOriginHref(origin: Readonly<CaptureOrigin>): string {
  const url = urlForCaptureOrigin(origin);
  url.searchParams.delete(ARRIVAL_KEY);
  return pathWithSearch(url);
}

/** Builds Save's return link with the saved transaction marked for its list. */
export function entryReturnHref(
  { origin, firstPage }: Readonly<EntryReturn>,
  transactionId: string,
): string {
  const url = urlForCaptureOrigin(origin);
  if (firstPage) {
    resetHistoryPage(url);
  }
  url.searchParams.set(ARRIVAL_KEY, transactionId);
  return pathWithSearch(url);
}
