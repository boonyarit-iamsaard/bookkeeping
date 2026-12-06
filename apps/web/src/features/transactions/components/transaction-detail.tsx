import {
  APP_TIME_ZONE,
  formatCalendarDate,
  formatInstant,
} from "@bookkeeping/domain/dates";
import { Link } from "@tanstack/react-router";
import type { components } from "@/core/api/openapi.gen";
import { categoryLabel } from "@/features/categories/category-search";
import {
  CategoryIcon,
  CategoryTile,
} from "@/features/categories/components/category-icon";
import { useCategoryColors } from "@/features/categories/hooks/use-category-colors";
import { TagChip } from "@/features/tags/components/tag-chip";
import {
  isOutflow,
  TRANSACTION_TYPE_LABELS,
} from "@/features/transactions/transaction-labels";
import { WALLET_TYPE_LABELS } from "@/features/wallets/wallet-labels";
import { DisplayFigure } from "@/shared/components/display-figure";
import { listCardClass } from "@/shared/components/list-section";
import { Money } from "@/shared/components/money";

type ApiTransaction = components["schemas"]["Transaction"];

interface TransactionDetailsProps {
  transaction: ApiTransaction;
}

export function walletTerm(transaction: Readonly<ApiTransaction>) {
  if (transaction.destinationWallet) {
    return "From";
  }

  if (transaction.refundOf) {
    return "Received in";
  }

  return "Wallet";
}

function Row({ term, children }: Readonly<RowProps>) {
  return (
    <div className="flex min-h-16 flex-col justify-center gap-0.5 px-5 py-3 sm:flex-row sm:items-center sm:justify-start sm:gap-6 sm:px-7">
      <dt className="text-muted-foreground text-sm sm:w-28 sm:shrink-0">
        {term}
      </dt>
      <dd className="min-w-0 font-semibold wrap-break-word">{children}</dd>
    </div>
  );
}

export function TransactionAmount({
  transaction,
}: Readonly<TransactionDetailsProps>) {
  return (
    <DisplayFigure
      amount={transaction.amount}
      outflow={isOutflow(transaction.type)}
      heading="Amount"
      headingId="transaction-amount-heading"
      caption={`${TRANSACTION_TYPE_LABELS[transaction.type]} · ${formatCalendarDate(transaction.transactionDate)}`}
    />
  );
}

type ApiWallet = ApiTransaction["wallet"];

interface WalletValueProps {
  wallet: ApiWallet;
}

/** A wallet with its type, and "· Archived" once archived. */
export function WalletValue({ wallet }: Readonly<WalletValueProps>) {
  return (
    <>
      {wallet.name}
      <span className="text-muted-foreground">
        {" "}
        · {WALLET_TYPE_LABELS[wallet.type]}
        {wallet.archived && " · Archived"}
      </span>
    </>
  );
}

interface CategoryValueProps {
  category: NonNullable<ApiTransaction["category"]>;
}

export function CategoryValue({ category }: Readonly<CategoryValueProps>) {
  const colorOf = useCategoryColors();
  return (
    <span className="flex items-center gap-3">
      <CategoryTile color={colorOf(category.id)}>
        <CategoryIcon iconId={category.iconId} />
      </CategoryTile>
      {categoryLabel(category)}
    </span>
  );
}

interface TagsValueProps {
  tags: ApiTransaction["tags"];
}

/** Each tag as a link to the transactions it tags, or "No tags". */
export function TagsValue({ tags }: Readonly<TagsValueProps>) {
  if (tags.length === 0) {
    return <span className="text-muted-foreground">No tags</span>;
  }
  return (
    <ul aria-label="Tags" className="-my-2 flex flex-wrap gap-x-1.5">
      {tags.map((tag) => (
        <li key={tag.id} className="flex max-w-full">
          <Link
            to="/transactions"
            search={{ tagId: [tag.id] }}
            aria-label={`Transactions tagged ${tag.name}`}
            className="group/tag focus-visible:ring-ring/45 flex min-h-11 max-w-full items-center rounded-full outline-none focus-visible:ring-[3px]"
          >
            <TagChip
              name={tag.name}
              className="group-hover/tag:bg-accent transition-colors duration-150 motion-reduce:transition-none"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

interface NoteValueProps {
  note: string;
}

export function NoteValue({ note }: Readonly<NoteValueProps>) {
  return note || <span className="text-muted-foreground">No note</span>;
}

interface RefundOfLinkProps {
  refundOf: NonNullable<ApiTransaction["refundOf"]>;
  children?: React.ReactNode;
}

/** The refunded expense as a link to it, after any lead-in. */
export function RefundOfLink({
  refundOf,
  children,
}: Readonly<RefundOfLinkProps>) {
  return (
    <Link
      to="/transactions/$transactionId"
      params={{ transactionId: refundOf.id }}
      className="text-link font-semibold underline underline-offset-4"
    >
      {children}
      <Money amount={refundOf.amount} outflow /> on{" "}
      {formatCalendarDate(refundOf.transactionDate)}
    </Link>
  );
}

export function TransactionFacts({
  transaction,
}: Readonly<TransactionDetailsProps>) {
  return (
    <dl className={listCardClass}>
      {transaction.refundOf && (
        <Row term="Refund of">
          <RefundOfLink refundOf={transaction.refundOf} />
        </Row>
      )}
      {transaction.category && (
        <Row term="Category">
          <CategoryValue category={transaction.category} />
        </Row>
      )}
      {transaction.type !== "transfer" && (
        <Row term="Tags">
          <TagsValue tags={transaction.tags} />
        </Row>
      )}
      <Row term={walletTerm(transaction)}>
        <WalletValue wallet={transaction.wallet} />
      </Row>
      {transaction.destinationWallet && (
        <Row term="To">
          <WalletValue wallet={transaction.destinationWallet} />
        </Row>
      )}
      <Row term="Date">{formatCalendarDate(transaction.transactionDate)}</Row>
      <Row term="Note">
        <NoteValue note={transaction.note} />
      </Row>
      <Row term="Recorded">
        {formatInstant({
          instant: new Date(transaction.recordedAt),
          timeZone: APP_TIME_ZONE,
        })}
        <span className="text-muted-foreground"> Bangkok time</span>
      </Row>
    </dl>
  );
}

interface RowProps {
  term: string;
  children: React.ReactNode;
}
