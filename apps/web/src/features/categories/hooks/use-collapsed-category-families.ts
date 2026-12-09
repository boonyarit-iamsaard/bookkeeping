import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "bookkeeping.categories-collapsed";

function readCollapsed(): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    );
    return new Set(
      Array.isArray(saved)
        ? saved.filter((id): id is string => typeof id === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

/** The parent ids this browser keeps closed on the desktop Categories table; no entry means open. */
export function useCollapsedCategoryFamilies() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed]));
    } catch {
      // Blocked site data: the choice lasts as long as the page.
    }
  }, [collapsed]);
  const setOpen = useCallback((parentId: string, open: boolean) => {
    setCollapsed((current) => {
      if (current.has(parentId) !== open) {
        return current;
      }
      const next = new Set(current);
      if (open) {
        next.delete(parentId);
      } else {
        next.add(parentId);
      }
      return next;
    });
  }, []);
  return { collapsed, setOpen };
}
