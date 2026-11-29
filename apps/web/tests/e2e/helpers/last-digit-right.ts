/**
 * The right edge of a figure's last visible digit, skipping the sr-only copy.
 * Runs in the page, through `locator.evaluate(lastDigitRight)`.
 */
export function lastDigitRight(element: Element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let right = Number.NaN;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(".sr-only")) {
      continue;
    }
    const text = node.textContent ?? "";
    const index = text.search(/\d(?!.*\d)/);
    if (index >= 0) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      right = range.getBoundingClientRect().right;
    }
  }
  return right;
}
