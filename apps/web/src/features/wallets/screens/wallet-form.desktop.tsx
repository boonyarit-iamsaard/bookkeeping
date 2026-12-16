"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Link } from "@tanstack/react-router";
import { Page } from "@/core/shell/page";
import { TitleBar } from "@/core/shell/title-bar";
import {
  CreateWalletButton,
  OpeningAmountField,
  OpeningDateField,
  WalletNameField,
  WalletSavingsField,
  WalletTypeField,
} from "@/features/wallets/components/wallet-form-sections";
import type { WalletFormProps } from "@/features/wallets/hooks/use-wallet-entry-form";
import { useWalletEntryForm } from "@/features/wallets/hooks/use-wallet-entry-form";
import { ErrorNotice } from "@/shared/components/error-notice";
import { DESKTOP_ENTRY_COLUMN } from "@/shared/components/form/entry-drawer";
import { Button, buttonVariants } from "@/shared/components/ui/button";
import { bindFormModEnter } from "@/shared/helpers/form-submit";

/**
 * The wallet form from 1024px: one 30rem column of hairline-divided field
 * groups, with Cancel and Create wallet pinned to the foot while only the
 * fields scroll. In the entry drawer the drawer is its surface; on a direct
 * URL it is its own centered card.
 */
export function WalletFormDesktop(props: Readonly<WalletFormProps>) {
  const entryForm = useWalletEntryForm(props);
  const { formRef, hosted, serverError, submit } = entryForm;

  return (
    <form
      ref={(node) => {
        formRef.current = node;
        return bindFormModEnter(node);
      }}
      noValidate
      className={
        hosted
          ? "flex min-h-0 flex-1 flex-col"
          : "bg-card shadow-card flex w-full flex-col overflow-hidden rounded-2xl"
      }
      onSubmit={submit}
    >
      <div
        className={
          hosted
            ? "min-h-0 flex-1 scrollbar-thin overflow-y-auto px-6"
            : "flex flex-col px-6"
        }
      >
        {serverError && (
          <div className="pt-5">
            <ErrorNotice>{serverError}</ErrorNotice>
          </div>
        )}
        <div className="flex flex-col gap-5 py-5">
          <WalletNameField entryForm={entryForm} />
          <WalletTypeField entryForm={entryForm} desktop />
          <WalletSavingsField entryForm={entryForm} desktop />
        </div>
        <div className="flex flex-col gap-5 border-t py-5">
          <OpeningAmountField entryForm={entryForm} desktop />
          <OpeningDateField entryForm={entryForm} />
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-3 border-t px-6 pt-4 pb-6">
        {hosted ? (
          <Dialog.Close
            render={<Button type="button" variant="ghost" size="lg" />}
          >
            Cancel
          </Dialog.Close>
        ) : (
          <Link
            to="/wallets"
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Cancel
          </Link>
        )}
        <CreateWalletButton entryForm={entryForm} />
      </footer>
    </form>
  );
}

export function NewWalletDesktop() {
  return (
    <Page layout="wide">
      <div className={DESKTOP_ENTRY_COLUMN}>
        <TitleBar title="New wallet" />
        <WalletFormDesktop />
      </div>
    </Page>
  );
}
