import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { transactionQueries } from "@/core/api/queries";
import { useCategoryColors } from "@/features/categories/hooks/use-category-colors";
import { ExpenseRefundsView } from "@/features/transactions/components/expense-refunds";
import { buttonVariants } from "@/shared/components/ui/button";

interface ExpenseRefundsSectionProps {
  transactionId: string;
  categoryId: string | undefined;
}

export function ExpenseRefundsSection({
  transactionId,
  categoryId,
}: Readonly<ExpenseRefundsSectionProps>) {
  const colorOf = useCategoryColors();
  const { data: refunds } = useSuspenseQuery(
    transactionQueries.refunds(transactionId),
  );
  return (
    <ExpenseRefundsView
      expense={{ id: transactionId }}
      refunds={refunds}
      color={categoryId ? colorOf(categoryId) : "neutral"}
    />
  );
}

interface EditTransactionLinkProps {
  transactionId: string;
}

export function EditTransactionLink({
  transactionId,
}: Readonly<EditTransactionLinkProps>) {
  return (
    <Link
      to="/transactions/$transactionId/edit"
      params={{ transactionId }}
      className={buttonVariants({ variant: "outline", size: "lg" })}
    >
      <Pencil data-icon="inline-start" strokeWidth={1.75} />
      Edit
    </Link>
  );
}
