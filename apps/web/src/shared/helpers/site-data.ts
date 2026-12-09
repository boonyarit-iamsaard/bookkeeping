/** A value this browser keeps under `key`; null when absent or site data is blocked. */
export function readSiteData(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Keeps a value in this browser under `key`. */
export function writeSiteData(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Blocked site data: the choice lasts as long as the page.
  }
}
