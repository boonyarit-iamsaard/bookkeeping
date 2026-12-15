interface FormModEnterForm {
  contains: (node: Node | null) => boolean;
  querySelector: (selector: string) => unknown;
  requestSubmit: () => void;
}

export interface FormModEnterEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  nativeEvent: { isComposing: boolean };
  target: unknown;
  currentTarget: FormModEnterForm;
  preventDefault: () => void;
}

function isDisabledSubmitter(element: unknown): boolean {
  return (
    typeof element === "object" &&
    element !== null &&
    "disabled" in element &&
    element.disabled === true
  );
}

/**
 * Submits a desktop entry form on Ctrl+Enter or ⌘+Enter from any control inside
 * the form subtree, ignoring portal popups and disabled submit buttons.
 */
export function submitFormOnModEnter(event: Readonly<FormModEnterEvent>): void {
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.key !== "Enter" ||
    !(event.ctrlKey || event.metaKey) ||
    event.altKey ||
    event.shiftKey
  ) {
    return;
  }
  if (
    typeof Node !== "undefined" &&
    event.target instanceof Node &&
    !event.currentTarget.contains(event.target)
  ) {
    return;
  }
  if (
    isDisabledSubmitter(
      event.currentTarget.querySelector('button[type="submit"]'),
    )
  ) {
    return;
  }
  event.preventDefault();
  event.currentTarget.requestSubmit();
}
