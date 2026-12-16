/** A saved outcome belonging to the route address where the drawer closed. */
export interface DrawerSaved<S> {
  href: string;
  detail: S;
}

/** A deleted confirmation belonging to the route address where it occurred. */
export interface DrawerDeleted {
  href: string;
  /** True when deletion popped back to a parent view inside the open drawer. */
  inDrawer: boolean;
}

/**
 * Navigation-stack state for a desktop right-hand entry drawer.
 * `stack` keeps the last rendered views while closed so exit transitions hold
 * their content; `openOn`, `saved`, and `deleted` belong to the route address
 * they were created on so route changes close the drawer and retire notices.
 */
export interface EntryDrawerState<T, S = void> {
  readonly stack: readonly T[];
  readonly openOn: string | null;
  readonly saved: DrawerSaved<S> | null;
  readonly deleted: DrawerDeleted | null;
  readonly dirty: boolean;
  readonly generation: number;
}

/** Initial closed drawer state. */
export function createEntryDrawerState<T, S = void>(): EntryDrawerState<T, S> {
  return {
    stack: [],
    openOn: null,
    saved: null,
    deleted: null,
    dirty: false,
    generation: 0,
  };
}

export function isDrawerOpen<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): boolean {
  return state.openOn !== null;
}

export function activeDrawerView<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): T | null {
  return state.stack.at(-1) ?? null;
}

export function canGoBackInDrawer<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): boolean {
  return state.stack.length > 1;
}

/** Opens the drawer with a single root view on `href`, retiring any prior notices. */
export function openDrawer<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ item: T; href: string }>,
): EntryDrawerState<T, S> {
  return {
    stack: [options.item],
    openOn: options.href,
    saved: null,
    deleted: null,
    dirty: false,
    generation: state.generation + 1,
  };
}

/** Pushes a linked view onto an open drawer's stack and clears dirty edits. */
export function pushDrawerView<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  item: T,
): EntryDrawerState<T, S> {
  if (state.openOn === null) {
    return state;
  }
  return {
    ...state,
    stack: [...state.stack, item],
    deleted: null,
    dirty: false,
    generation: state.generation + 1,
  };
}

/** Pops back to the previous view in the stack, discarding unsaved edits. */
export function popDrawerView<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): EntryDrawerState<T, S> {
  if (state.openOn === null || state.stack.length <= 1) {
    return state;
  }
  return {
    ...state,
    stack: state.stack.slice(0, -1),
    deleted: null,
    dirty: false,
    generation: state.generation + 1,
  };
}

/** Closes the drawer while retaining `stack` for the exit transition. */
export function closeDrawer<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): EntryDrawerState<T, S> {
  if (state.openOn === null) {
    return state;
  }
  return {
    ...state,
    openOn: null,
    deleted: state.deleted?.inDrawer ? null : state.deleted,
    dirty: false,
    generation: state.generation + 1,
  };
}

/** Closes the drawer and records `saved` when the generation is still current. */
export function completeDrawerSave<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ generation: number; detail: S; href: string }>,
): EntryDrawerState<T, S> {
  if (state.openOn === null || options.generation !== state.generation) {
    return state;
  }
  return {
    ...state,
    openOn: null,
    dirty: false,
    saved: { href: options.href, detail: options.detail },
    deleted: null,
    generation: state.generation + 1,
  };
}

/** Pops back to the parent view after a child save when the generation is current. */
export function completeChildDrawerSave<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ generation: number }>,
): EntryDrawerState<T, S> {
  if (
    state.openOn === null ||
    state.stack.length <= 1 ||
    options.generation !== state.generation
  ) {
    return state;
  }
  return {
    ...state,
    stack: state.stack.slice(0, -1),
    dirty: false,
    deleted: null,
    generation: state.generation + 1,
  };
}

/**
 * Completes a delete inside the drawer: pops to the parent view when stacked,
 * otherwise closes the drawer, and records the deleted confirmation notice.
 */
export function completeDrawerDelete<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ generation: number; href: string }>,
): EntryDrawerState<T, S> {
  if (state.openOn === null || options.generation !== state.generation) {
    return state;
  }
  const inDrawer = state.stack.length > 1;
  return {
    ...state,
    stack: inDrawer ? state.stack.slice(0, -1) : state.stack,
    openOn: inDrawer ? state.openOn : null,
    dirty: false,
    saved: null,
    deleted: { href: options.href, inDrawer },
    generation: state.generation + 1,
  };
}

/** Updates whether the active drawer form has unsaved changes. */
export function setDrawerDirty<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ dirty: boolean }>,
): EntryDrawerState<T, S> {
  if (state.openOn === null || state.dirty === options.dirty) {
    return state;
  }
  return { ...state, dirty: options.dirty };
}

/** Closes an open drawer and retires notices when the route changes. */
export function syncDrawerLocation<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  href: string,
): EntryDrawerState<T, S> {
  const shouldClose = state.openOn !== null && state.openOn !== href;
  const shouldRetireSaved = state.saved !== null && state.saved.href !== href;
  const shouldRetireDeleted =
    state.deleted !== null && state.deleted.href !== href;
  if (!shouldClose && !shouldRetireSaved && !shouldRetireDeleted) {
    return state;
  }
  return {
    ...state,
    openOn: shouldClose ? null : state.openOn,
    dirty: shouldClose ? false : state.dirty,
    saved: shouldRetireSaved ? null : state.saved,
    deleted: shouldRetireDeleted ? null : state.deleted,
    generation: shouldClose ? state.generation + 1 : state.generation,
  };
}

/** Clears the floating saved notice on the current route. */
export function dismissSavedNotice<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): EntryDrawerState<T, S> {
  if (state.saved === null) {
    return state;
  }
  return { ...state, saved: null };
}

/** Clears the floating deleted notice on the current route. */
export function dismissDeletedNotice<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
): EntryDrawerState<T, S> {
  if (state.deleted === null) {
    return state;
  }
  return { ...state, deleted: null };
}

/**
 * Coordinates sibling entry drawers so opening one closes any other that is
 * currently open and drawers never stack.
 */
export interface EntryDrawerCoordinator {
  activate: (close: () => void) => void;
  release: (close: () => void) => void;
}

/** Creates a coordinator for a group of sibling entry drawers. */
export function createEntryDrawerCoordinator(): EntryDrawerCoordinator {
  let activeClose: (() => void) | null = null;
  return {
    activate(close) {
      if (activeClose && activeClose !== close) {
        activeClose();
      }
      activeClose = close;
    },
    release(close) {
      if (activeClose === close) {
        activeClose = null;
      }
    },
  };
}
