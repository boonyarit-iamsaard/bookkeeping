import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { readSiteData, writeSiteData } from "@/shared/helpers/site-data";

const STORAGE_KEY = "bookkeeping.categories-collapsed";

/** What a browser remembers: the closed parents' ids. */
const storedCollapsedSchema = z.array(z.string()).catch([]);

function readCollapsed(): ReadonlySet<string> {
  try {
    return new Set(
      storedCollapsedSchema.parse(
        JSON.parse(readSiteData(STORAGE_KEY) ?? "[]"),
      ),
    );
  } catch {
    return new Set();
  }
}

/** The parent ids this browser keeps closed on the desktop Categories table; no entry means open. */
export function useCollapsedCategoryFamilies() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  useEffect(() => {
    writeSiteData(STORAGE_KEY, JSON.stringify([...collapsed]));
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
