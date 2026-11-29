import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

/**
 * Fails when the element's text is cut short: by its own ellipsis, by an
 * ancestor that hides or scrolls its overflow, or by running past the screen.
 * Half a pixel absorbs subpixel rounding.
 */
export async function expectUnclipped(locator: Readonly<Locator>) {
  await expect(locator).toBeVisible();
  const clipped = await locator.evaluate((element) => {
    if (element.scrollWidth > element.clientWidth + 0.5) {
      return true;
    }
    const { left, right } = element.getBoundingClientRect();
    if (left < -0.5 || right > window.innerWidth + 0.5) {
      return true;
    }
    for (
      let ancestor = element.parentElement;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      if (getComputedStyle(ancestor).overflowX === "visible") {
        continue;
      }
      const box = ancestor.getBoundingClientRect();
      const clipLeft = box.left + ancestor.clientLeft;
      if (
        left < clipLeft - 0.5 ||
        right > clipLeft + ancestor.clientWidth + 0.5
      ) {
        return true;
      }
    }
    return false;
  });
  expect(clipped, `"${await locator.textContent()}" is clipped`).toBe(false);
}

async function visibleMoneyLocators(page: Readonly<Page>) {
  const amounts = await page
    .locator(".money:not(.sr-only *)")
    .filter({ visible: true })
    .all();
  expect(amounts.length).toBeGreaterThan(0);
  return amounts;
}

/**
 * Every amount on screen shows whole. Hidden columns are off screen, and
 * screen-reader copies (a chart's table) are clipped by design.
 */
export async function expectNoClippedMoney(page: Readonly<Page>) {
  for (const amount of await visibleMoneyLocators(page)) {
    // Off-screen slides in Home's horizontal Summary carousel are scrolled
    // out of view by design until swiped.
    const inOffscreenCarouselSlide = await amount.evaluate((element) => {
      const strip = element.closest('[aria-label="Summary"]');
      if (!strip) {
        return false;
      }
      const { left, right } = element.getBoundingClientRect();
      return left >= window.innerWidth || right <= 0;
    });
    if (!inOffscreenCarouselSlide) {
      await expectUnclipped(amount);
    }
  }
}

/**
 * Fails when a visible `.money` amount wraps onto more than one line.
 * Measures non-empty visible text nodes via Range client rects so display
 * figures with stepped-down symbol/fraction spans still count as one line.
 */
export async function expectUnwrappedMoney(locator: Readonly<Locator>) {
  await expect(locator).toBeVisible();
  const wrapped = await locator.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.textContent?.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        const parent = node.parentElement;
        if (parent?.closest(".sr-only")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let minBottom = Number.POSITIVE_INFINITY;
    let maxTop = Number.NEGATIVE_INFINITY;
    const range = document.createRange();
    let current = walker.nextNode();
    while (current) {
      range.selectNodeContents(current);
      for (const rect of range.getClientRects()) {
        if (rect.width <= 0 || rect.height <= 0) {
          continue;
        }
        minBottom = Math.min(minBottom, rect.bottom);
        maxTop = Math.max(maxTop, rect.top);
      }
      current = walker.nextNode();
    }
    return Number.isFinite(minBottom) && maxTop >= minBottom - 1;
  });
  expect(wrapped, `"${await locator.textContent()}" wrapped`).toBe(false);
}

/** Every visible `.money` amount on screen stays on a single line. */
export async function expectNoWrappedMoney(page: Readonly<Page>) {
  for (const amount of await visibleMoneyLocators(page)) {
    await expectUnwrappedMoney(amount);
  }
}
