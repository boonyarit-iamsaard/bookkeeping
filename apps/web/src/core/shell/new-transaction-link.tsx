import { Link } from "@tanstack/react-router";
import type { CaptureLinkSearch } from "@/core/shell/capture-link-search";
import { buttonVariants } from "@/shared/components/ui/button";

interface NewTransactionLinkProps {
  captureSearch: CaptureLinkSearch;
}

/** The desktop's one Iris action, in the top bar or a screen's title row. */
export function NewTransactionLink({
  captureSearch,
}: Readonly<NewTransactionLinkProps>) {
  return (
    <Link
      to="/transactions/new"
      search={captureSearch}
      className={buttonVariants({ size: "lg" })}
    >
      New transaction
    </Link>
  );
}
