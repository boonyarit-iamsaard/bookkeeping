import { useLocation, useRouter } from "@tanstack/react-router";
import { isSignedInPathname } from "@/core/router/router";
import type { CaptureOrigin } from "@/features/transactions/capture-origin";
import { parseEntryOrigin } from "@/features/transactions/capture-origin";

/**
 * This screen's path and search, for a row's Correction and Refund links to
 * carry so they return to the same page, filters and sort.
 */
export function useRowOrigin(): string {
  return useLocation({
    select: (location) => `${location.pathname}${location.searchStr}`,
  });
}

/** The screen an entry route's `origin` search names, when it is safe to return to. */
export function useEntryOrigin(
  origin: string | undefined,
): CaptureOrigin | undefined {
  const router = useRouter();
  return parseEntryOrigin(origin, (pathname) =>
    isSignedInPathname(router, pathname),
  );
}
