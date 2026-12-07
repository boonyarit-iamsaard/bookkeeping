/** A saved outcome belonging to the route address where the drawer closed. */
export interface DrawerSaved<S> {
  href: string;
  detail: S;
}

/**
 * Navigation-stack state for a desktop right-hand entry drawer.
 * `stack` keeps the last rendered views while closed so exit transitions hold
 * their content; `openOn` and `saved` belong to the route address they were
 * created on so route changes close the drawer and retire the notice.
 */
export interface EntryDrawerState<T, S = void> {
  readonly stack: readonly T[];
  readonly openOn: string | null;
  readonly saved: DrawerSaved<S> | null;
  readonly dirty: boolean;
  readonly generation: number;
}

/** Initial closed drawer state. */
export function createEntryDrawerState<T, S = void>(): EntryDrawerState<T, S> {
  return {
    stack: [],
    openOn: null,
    saved: null,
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

/** Opens the drawer with a single root view on `href`, retiring any prior notice. */
export function openDrawer<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  options: Readonly<{ item: T; href: string }>,
): EntryDrawerState<T, S> {
  return {
    stack: [options.item],
    openOn: options.href,
    saved: null,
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
    generation: state.generation + 1,
  };
}

/** Updates whether the active drawer form has unsaved changes. */
export function setDrawerDirty<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  dirty: boolean,
): EntryDrawerState<T, S> {
  if (state.openOn === null || state.dirty === dirty) {
    return state;
  }
  return { ...state, dirty };
}

/** Closes an open drawer and retires any saved notice when the route changes. */
export function syncDrawerLocation<T, S>(
  state: Readonly<EntryDrawerState<T, S>>,
  href: string,
): EntryDrawerState<T, S> {
  const shouldClose = state.openOn !== null && state.openOn !== href;
  const shouldRetireSaved = state.saved !== null && state.saved.href !== href;
  if (!shouldClose && !shouldRetireSaved) {
    return state;
  }
  return {
    ...state,
    openOn: shouldClose ? null : state.openOn,
    dirty: shouldClose ? false : state.dirty,
    saved: shouldRetireSaved ? null : state.saved,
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
