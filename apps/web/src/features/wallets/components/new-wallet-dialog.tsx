import { createContext, useContext } from "react";
import { WalletFormDesktop } from "@/features/wallets/screens/wallet-form.desktop";
import {
  EntryDialog,
  EntrySavedNotice,
  useEntryDialog,
} from "@/shared/components/form/entry-dialog";

const OpenNewWalletDialog = createContext<(() => void) | null>(null);

/**
 * Opens New wallet over the current screen, or null where there is no dialog
 * (below 1024px), so the caller navigates to the page instead.
 */
export function useOpenNewWalletDialog(): (() => void) | null {
  return useContext(OpenNewWalletDialog);
}

interface NewWalletDialogProps {
  children: (openNewWallet: () => void) => React.ReactNode;
}

/**
 * New wallet as a dialog over the screen it was opened from, for the desktop
 * shell. Save closes it, leaves the refreshed screen in place and confirms
 * with a Saved notice.
 */
export function NewWalletDialog({ children }: Readonly<NewWalletDialogProps>) {
  const newWallet = useEntryDialog();

  return (
    <OpenNewWalletDialog.Provider value={newWallet.open}>
      {children(newWallet.open)}
      {newWallet.saved && (
        <EntrySavedNotice>
          <span className="font-semibold">Wallet created.</span> The list
          includes it.
        </EntrySavedNotice>
      )}
      <EntryDialog
        {...newWallet.dialog}
        title="New wallet"
        className="sm:max-w-2xl"
        loadError="This form could not load. Try again; nothing has been saved."
      >
        <WalletFormDesktop host={newWallet.host} />
      </EntryDialog>
    </OpenNewWalletDialog.Provider>
  );
}
