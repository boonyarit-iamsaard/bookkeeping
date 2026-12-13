import type { CalendarDate } from "@bookkeeping/domain/dates";
import { useSuspenseQueries } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ApiMoney } from "@/core/api/money";
import { reportQueries } from "@/core/api/queries";
import type { HalfYearColumn } from "@/features/reports/half-year-table";
import {
  createHalfYearTable,
  halfYearMonths,
} from "@/features/reports/half-year-table";
import { REPORT_FIGURE_LABELS } from "@/features/reports/report-labels";
import { reportMonthOf } from "@/features/reports/report-month";
import { DashboardCard } from "@/shared/components/dashboard-card";
import { Money } from "@/shared/components/money";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/helpers/cn";

const ROWS = [
  { key: "income", label: REPORT_FIGURE_LABELS.income },
  { key: "netExpenses", label: REPORT_FIGURE_LABELS.netExpenses },
  { key: "net", label: REPORT_FIGURE_LABELS.net },
  { key: "totalBalance", label: "Total balance" },
] as const satisfies readonly {
  key: keyof HalfYearColumn;
  label: string;
}[];

const SELECTED_CELL = "bg-accent/60";

/** The half-year's months that have started, whose figures can be read. */
function startedMonths(month: string, today: CalendarDate) {
  return halfYearMonths(month).filter((entry) => entry <= reportMonthOf(today));
}

interface FigureCellProps {
  amount: ApiMoney | null;
}

function FigureCell({ amount }: Readonly<FigureCellProps>) {
  return amount ? (
    <Money amount={amount} className="whitespace-nowrap" />
  ) : (
    <>
      <span aria-hidden="true" className="text-muted-foreground">
        —
      </span>
      <span className="sr-only">None</span>
    </>
  );
}

interface HalfYearTableCardProps {
  today: CalendarDate;
  month: string;
  onSelectMonth: (month: string) => void;
}

/**
 * Six months side by side, Jan–Jun or Jul–Dec, so selecting a month only
 * moves the highlight; ‹ and › step a half-year.
 */
export function HalfYearTableCard({
  today,
  month,
  onSelectMonth,
}: Readonly<HalfYearTableCardProps>) {
  const started = startedMonths(month, today);
  const reports = useSuspenseQueries({
    queries: started.map((entry) => reportQueries.monthly(entry)),
  });
  const closingBalances = useSuspenseQueries({
    queries: started.map((entry) => reportQueries.closingBalances(entry)),
  });
  const table = createHalfYearTable({
    selectedMonth: month,
    today,
    reports: reports.map((query) => query.data),
    closingBalances: closingBalances.map((query) => query.data),
  });
  const { previous, next } = table;
  return (
    <DashboardCard
      headingId="half-year-heading"
      heading={table.heading}
      action={
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous half-year"
            disabled={previous === null}
            onClick={() => previous && onSelectMonth(previous)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next half-year"
            disabled={next === null}
            onClick={() => next && onSelectMonth(next)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      }
    >
      <table className="w-full table-fixed text-sm tabular-nums">
        <thead>
          <tr className="border-border border-b">
            <td className="w-36" />
            {table.columns.map((column) => (
              <th
                key={column.month}
                scope="col"
                className={cn(
                  "px-2 py-1 text-right font-medium",
                  column.selected && SELECTED_CELL,
                )}
              >
                <button
                  type="button"
                  aria-pressed={column.selected}
                  disabled={!column.selectable}
                  onClick={() => onSelectMonth(column.month)}
                  className="focus-visible:ring-ring/45 inline-flex min-h-11 cursor-pointer flex-col items-end justify-center rounded-sm outline-none focus-visible:ring-[3px] disabled:cursor-default disabled:opacity-50"
                >
                  {column.label}
                  {column.runsTo && (
                    <span className="text-muted-foreground text-xs font-normal">
                      {column.runsTo}
                    </span>
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-border/70 divide-y">
          {ROWS.map((row) => (
            <tr
              key={row.key}
              className={cn(row.key === "net" && "font-semibold")}
            >
              <th scope="row" className="py-3 text-left font-normal">
                {row.label}
              </th>
              {table.columns.map((column) => (
                <td
                  key={column.month}
                  className={cn(
                    "px-2 py-3 text-right",
                    column.selected && SELECTED_CELL,
                  )}
                >
                  <FigureCell amount={column[row.key]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardCard>
  );
}
