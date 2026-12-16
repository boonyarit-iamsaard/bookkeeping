import { afterEach, describe, expect, test, vi } from "vitest";
import type { FormModEnterTarget } from "./form-submit";
import { bindFormModEnter, submitFormOnModEnter } from "./form-submit";

class FakeNode {}

interface FakeFormOptions {
  contained?: boolean;
  submitDisabled?: boolean;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function createFormEvent(
  overrides: {
    key?: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
    defaultPrevented?: boolean;
    isComposing?: boolean;
  } = {},
  { contained = true, submitDisabled = false }: FakeFormOptions = {},
) {
  vi.stubGlobal("Node", FakeNode);
  const preventDefault = vi.fn();
  const requestSubmit = vi.fn();
  const target = new FakeNode();
  const submitButton = { disabled: submitDisabled };

  return {
    preventDefault,
    requestSubmit,
    event: {
      key: overrides.key ?? "Enter",
      ctrlKey: overrides.ctrlKey ?? false,
      metaKey: overrides.metaKey ?? false,
      altKey: overrides.altKey ?? false,
      shiftKey: overrides.shiftKey ?? false,
      defaultPrevented: overrides.defaultPrevented ?? false,
      nativeEvent: { isComposing: overrides.isComposing ?? false },
      target,
      currentTarget: {
        contains: (node: unknown) => (node === target ? contained : false),
        querySelector: (selector: string) =>
          selector === 'button[type="submit"]' ? submitButton : null,
        requestSubmit,
      },
      preventDefault,
    },
  };
}

describe("submitFormOnModEnter", () => {
  test("submits and prevents default on Ctrl+Enter", () => {
    const { event, preventDefault, requestSubmit } = createFormEvent({
      ctrlKey: true,
    });

    submitFormOnModEnter(event);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(requestSubmit).toHaveBeenCalledTimes(1);
  });

  test("submits and prevents default on Meta+Enter", () => {
    const { event, preventDefault, requestSubmit } = createFormEvent({
      metaKey: true,
    });

    submitFormOnModEnter(event);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(requestSubmit).toHaveBeenCalledTimes(1);
  });

  test("ignores plain Enter, Shift+Enter, Alt+Enter, and modified combos", () => {
    for (const overrides of [
      {},
      { shiftKey: true },
      { altKey: true },
      { ctrlKey: true, shiftKey: true },
      { metaKey: true, altKey: true },
      { ctrlKey: true, key: "a" },
    ]) {
      const { event, preventDefault, requestSubmit } =
        createFormEvent(overrides);
      submitFormOnModEnter(event);
      expect(preventDefault).not.toHaveBeenCalled();
      expect(requestSubmit).not.toHaveBeenCalled();
    }
  });

  test("ignores defaultPrevented and IME composition events", () => {
    for (const overrides of [
      { ctrlKey: true, defaultPrevented: true },
      { metaKey: true, isComposing: true },
    ]) {
      const { event, preventDefault, requestSubmit } =
        createFormEvent(overrides);
      submitFormOnModEnter(event);
      expect(preventDefault).not.toHaveBeenCalled();
      expect(requestSubmit).not.toHaveBeenCalled();
    }
  });

  test("ignores events from portal targets outside the form subtree", () => {
    const { event, preventDefault, requestSubmit } = createFormEvent(
      { ctrlKey: true },
      { contained: false },
    );

    submitFormOnModEnter(event);

    expect(preventDefault).not.toHaveBeenCalled();
    expect(requestSubmit).not.toHaveBeenCalled();
  });

  test("ignores submission when the form submit button is disabled", () => {
    const { event, preventDefault, requestSubmit } = createFormEvent(
      { ctrlKey: true },
      { submitDisabled: true },
    );

    submitFormOnModEnter(event);

    expect(preventDefault).not.toHaveBeenCalled();
    expect(requestSubmit).not.toHaveBeenCalled();
  });
});

describe("bindFormModEnter", () => {
  test("returns undefined for null and registers/cleans up keydown listener for a form", () => {
    expect(bindFormModEnter(null)).toBeUndefined();

    type KeyDownListener = Parameters<
      FormModEnterTarget["addEventListener"]
    >[1];
    const listeners = new Map<string, KeyDownListener>();
    const requestSubmit = vi.fn();
    const form: FormModEnterTarget = {
      addEventListener: vi.fn((type, listener) => {
        listeners.set(type, listener);
      }),
      removeEventListener: vi.fn((type) => {
        listeners.delete(type);
      }),
      contains: () => true,
      querySelector: () => null,
      requestSubmit,
    };

    const cleanup = bindFormModEnter(form);
    expect(listeners.has("keydown")).toBe(true);

    const preventDefault = vi.fn();
    listeners.get("keydown")?.({
      key: "Enter",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      defaultPrevented: false,
      isComposing: false,
      target: form,
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(requestSubmit).toHaveBeenCalledTimes(1);

    cleanup?.();
    expect(listeners.has("keydown")).toBe(false);
  });
});
