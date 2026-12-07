import type { Locator } from "@playwright/test";
import { expect } from "@playwright/test";

/** Each element starts below the one before it. */
export async function expectInOrder(items: readonly Locator[]): Promise<void> {
  const boxes = await Promise.all(items.map((item) => item.boundingBox()));
  for (const [index, box] of boxes.entries()) {
    expect(box).not.toBeNull();
    const previous = boxes[index - 1];
    if (box && previous) {
      expect(box.y).toBeGreaterThan(previous.y);
    }
  }
}
