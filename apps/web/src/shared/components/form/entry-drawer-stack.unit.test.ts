import { describe, expect, test } from "vitest";
import {
  activeDrawerView,
  canGoBackInDrawer,
  closeDrawer,
  completeChildDrawerSave,
  completeDrawerDelete,
  completeDrawerSave,
  createEntryDrawerCoordinator,
  createEntryDrawerState,
  dismissDeletedNotice,
  dismissSavedNotice,
  isDrawerOpen,
  openDrawer,
  popDrawerView,
  pushDrawerView,
  setDrawerDirty,
  syncDrawerLocation,
} from "@/shared/components/form/entry-drawer-stack";

type View =
  | { kind: "new" }
  | { kind: "edit"; id: string }
  | { kind: "refund"; id: string };

describe("entryDrawerStack", () => {
  test("starts closed with an empty stack and no saved notice", () => {
    const state = createEntryDrawerState<View, string>();

    expect(isDrawerOpen(state)).toBe(false);
    expect(activeDrawerView(state)).toBeNull();
    expect(canGoBackInDrawer(state)).toBe(false);
    expect(state.dirty).toBe(false);
    expect(state.saved).toBeNull();
  });

  test("openDrawer opens at href, clears saved and dirty, and advances generation", () => {
    const initial = createEntryDrawerState<View, string>();
    const opened = openDrawer(initial, {
      item: { kind: "new" },
      href: "/transactions",
    });

    expect(isDrawerOpen(opened)).toBe(true);
    expect(activeDrawerView(opened)).toEqual({ kind: "new" });
    expect(canGoBackInDrawer(opened)).toBe(false);
    expect(opened.dirty).toBe(false);
    expect(opened.saved).toBeNull();
    expect(opened.generation).toBe(1);

    const saved = completeDrawerSave(opened, {
      generation: opened.generation,
      detail: "tx-1",
      href: "/transactions",
    });
    expect(saved.saved).toEqual({ href: "/transactions", detail: "tx-1" });

    const reopened = openDrawer(setDrawerDirty(opened, { dirty: true }), {
      item: { kind: "edit", id: "tx-2" },
      href: "/transactions",
    });
    expect(reopened.dirty).toBe(false);
    expect(reopened.saved).toBeNull();
    expect(activeDrawerView(reopened)).toEqual({ kind: "edit", id: "tx-2" });
    expect(reopened.generation).toBeGreaterThan(opened.generation);
  });

  test("pushDrawerView and popDrawerView manage the navigation stack and reset dirty", () => {
    const base = openDrawer(createEntryDrawerState<View>(), {
      item: { kind: "edit", id: "exp-1" },
      href: "/transactions",
    });
    const dirtyBase = setDrawerDirty(base, { dirty: true });

    const pushed = pushDrawerView(dirtyBase, { kind: "refund", id: "exp-1" });
    expect(activeDrawerView(pushed)).toEqual({ kind: "refund", id: "exp-1" });
    expect(canGoBackInDrawer(pushed)).toBe(true);
    expect(pushed.dirty).toBe(false);
    expect(pushed.generation).toBe(dirtyBase.generation + 1);

    const dirtyPushed = setDrawerDirty(pushed, { dirty: true });
    const popped = popDrawerView(dirtyPushed);
    expect(activeDrawerView(popped)).toEqual({ kind: "edit", id: "exp-1" });
    expect(canGoBackInDrawer(popped)).toBe(false);
    expect(popped.dirty).toBe(false);
    expect(popped.generation).toBe(dirtyPushed.generation + 1);

    // Popping at root is a no-op.
    expect(popDrawerView(popped)).toBe(popped);
    // Pushing when closed is a no-op.
    const closed = closeDrawer(popped);
    expect(pushDrawerView(closed, { kind: "new" })).toBe(closed);
  });

  test("closeDrawer closes while retaining active view for exit transitions", () => {
    const opened = setDrawerDirty(
      openDrawer(createEntryDrawerState<View>(), {
        item: { kind: "new" },
        href: "/transactions",
      }),
      { dirty: true },
    );

    const closed = closeDrawer(opened);
    expect(isDrawerOpen(closed)).toBe(false);
    expect(closed.dirty).toBe(false);
    expect(activeDrawerView(closed)).toEqual({ kind: "new" });
    expect(closed.generation).toBe(opened.generation + 1);
    expect(closeDrawer(closed)).toBe(closed);
  });

  test("completeDrawerSave ignores stale generations", () => {
    const first = openDrawer(createEntryDrawerState<View, string>(), {
      item: { kind: "new" },
      href: "/transactions",
    });
    const closed = closeDrawer(first);
    const second = openDrawer(closed, {
      item: { kind: "new" },
      href: "/transactions",
    });

    const staleResult = completeDrawerSave(second, {
      generation: first.generation,
      detail: "tx-stale",
      href: "/transactions",
    });

    expect(staleResult).toBe(second);
    expect(isDrawerOpen(staleResult)).toBe(true);
    expect(staleResult.saved).toBeNull();
  });

  test("syncDrawerLocation closes open drawer and retires saved notice on route change", () => {
    const opened = openDrawer(createEntryDrawerState<View, string>(), {
      item: { kind: "new" },
      href: "/transactions?type=expense",
    });
    expect(syncDrawerLocation(opened, "/transactions?type=expense")).toBe(
      opened,
    );

    const movedWhileOpen = syncDrawerLocation(opened, "/reports");
    expect(isDrawerOpen(movedWhileOpen)).toBe(false);
    expect(movedWhileOpen.generation).toBe(opened.generation + 1);

    const saved = completeDrawerSave(opened, {
      generation: opened.generation,
      detail: "tx-1",
      href: "/transactions?type=expense",
    });
    expect(syncDrawerLocation(saved, "/transactions?type=expense")).toBe(saved);

    const movedAfterSave = syncDrawerLocation(saved, "/wallets");
    expect(movedAfterSave.saved).toBeNull();
  });

  test("setDrawerDirty ignores closed drawers and dismissSavedNotice clears saved", () => {
    const closed = createEntryDrawerState<View, string>();
    expect(setDrawerDirty(closed, { dirty: true })).toBe(closed);

    const opened = openDrawer(closed, {
      item: { kind: "new" },
      href: "/",
    });
    const saved = completeDrawerSave(opened, {
      generation: opened.generation,
      detail: "tx-9",
      href: "/",
    });
    expect(saved.saved).toEqual({ href: "/", detail: "tx-9" });

    const dismissed = dismissSavedNotice(saved);
    expect(dismissed.saved).toBeNull();
  });

  test("completeChildDrawerSave pops back to parent on current generation without closing", () => {
    const parent = openDrawer(createEntryDrawerState<View, string>(), {
      item: { kind: "edit", id: "exp-1" },
      href: "/transactions",
    });
    const child = setDrawerDirty(
      pushDrawerView(parent, { kind: "refund", id: "exp-1" }),
      { dirty: true },
    );

    const stale = completeChildDrawerSave(child, {
      generation: parent.generation,
    });
    expect(stale).toBe(child);

    const returned = completeChildDrawerSave(child, {
      generation: child.generation,
    });
    expect(isDrawerOpen(returned)).toBe(true);
    expect(activeDrawerView(returned)).toEqual({ kind: "edit", id: "exp-1" });
    expect(canGoBackInDrawer(returned)).toBe(false);
    expect(returned.dirty).toBe(false);
    expect(returned.saved).toBeNull();
    expect(returned.generation).toBe(child.generation + 1);

    // Saving a stacked Correction (e.g. linked refund opened from an expense) also pops back.
    const stackedEdit = pushDrawerView(parent, { kind: "edit", id: "ref-1" });
    const returnedFromEdit = completeChildDrawerSave(stackedEdit, {
      generation: stackedEdit.generation,
    });
    expect(isDrawerOpen(returnedFromEdit)).toBe(true);
    expect(activeDrawerView(returnedFromEdit)).toEqual({
      kind: "edit",
      id: "exp-1",
    });
    expect(canGoBackInDrawer(returnedFromEdit)).toBe(false);

    // Root frames cannot pop on save.
    expect(
      completeChildDrawerSave(parent, { generation: parent.generation }),
    ).toBe(parent);
  });

  test("completeDrawerDelete closes root drawer with floating deleted notice or pops child with in-drawer notice", () => {
    const root = openDrawer(createEntryDrawerState<View, string>(), {
      item: { kind: "edit", id: "tx-1" },
      href: "/transactions",
    });
    const afterRootDelete = completeDrawerDelete(root, {
      generation: root.generation,
      href: "/transactions",
    });
    expect(isDrawerOpen(afterRootDelete)).toBe(false);
    expect(afterRootDelete.deleted).toEqual({
      href: "/transactions",
      inDrawer: false,
    });
    expect(syncDrawerLocation(afterRootDelete, "/reports").deleted).toBeNull();

    const parent = openDrawer(createEntryDrawerState<View, string>(), {
      item: { kind: "edit", id: "exp-1" },
      href: "/transactions",
    });
    const child = pushDrawerView(parent, { kind: "edit", id: "ref-1" });
    const afterChildDelete = completeDrawerDelete(child, {
      generation: child.generation,
      href: "/transactions",
    });
    expect(isDrawerOpen(afterChildDelete)).toBe(true);
    expect(activeDrawerView(afterChildDelete)).toEqual({
      kind: "edit",
      id: "exp-1",
    });
    expect(afterChildDelete.deleted).toEqual({
      href: "/transactions",
      inDrawer: true,
    });
    expect(closeDrawer(afterChildDelete).deleted).toBeNull();
  });

  test("dismissDeletedNotice clears deleted without touching openOn or saved", () => {
    const closed = createEntryDrawerState<View, string>();
    expect(dismissDeletedNotice(closed)).toBe(closed);

    const root = openDrawer(closed, {
      item: { kind: "edit", id: "tx-1" },
      href: "/transactions",
    });
    const deleted = completeDrawerDelete(root, {
      generation: root.generation,
      href: "/transactions",
    });
    expect(deleted.deleted).toEqual({ href: "/transactions", inDrawer: false });

    const dismissed = dismissDeletedNotice(deleted);
    expect(dismissed.deleted).toBeNull();
    expect(dismissed.openOn).toBeNull();
    expect(dismissed.saved).toBeNull();
  });

  test("createEntryDrawerCoordinator closes the active drawer when another activates", () => {
    const coordinator = createEntryDrawerCoordinator();
    let closedA = 0;
    let closedB = 0;
    const closeA = () => {
      closedA += 1;
    };
    const closeB = () => {
      closedB += 1;
    };
    const closeC = () => {};

    coordinator.activate(closeA);
    expect(closedA).toBe(0);

    // Switching to B closes A.
    coordinator.activate(closeB);
    expect(closedA).toBe(1);
    expect(closedB).toBe(0);

    // Re-activating B does not close B.
    coordinator.activate(closeB);
    expect(closedB).toBe(0);

    // Releasing A while B is active does not clear B.
    coordinator.release(closeA);
    coordinator.activate(closeC);
    expect(closedB).toBe(1);

    // Releasing C allows activating A without calling C.
    coordinator.release(closeC);
    coordinator.activate(closeA);
    expect(closedA).toBe(1);
  });
});
