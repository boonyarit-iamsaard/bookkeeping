import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/shared/components/ui/button";
import { openInPlace } from "@/shared/helpers/plain-click";

interface NewTransactionLinkProps {
  wallet?: string;
  /** Opens New transaction in the desktop drawer instead of navigating. */
  onOpen?: () => void;
}

/** The desktop's one Iris action, in the top bar or a screen's title row. */
export function NewTransactionLink({
  wallet,
  onOpen,
}: Readonly<NewTransactionLinkProps>) {
  return (
    <Link
      to="/transactions/new"
      search={wallet ? { wallet } : undefined}
      onClick={openInPlace(onOpen)}
      className={buttonVariants({ size: "lg" })}
    >
      New transaction
    </Link>
  );
}
