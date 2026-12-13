# Month to date compares with the Same point last month

Home's figures for the current Report month cover only the Month to date, and
comparing them with the whole previous month made every early-month figure
look far lower than last month's: on the 3rd, Net expenses always read as a
large drop. A Month-to-date figure is therefore compared with the Same point
last month, and a figure for a finished month with the whole previous month.
The server computes both sides through a date-range report, like every other
figure Home shows.

## Considered options

- Whole previous month: the existing behaviour, dropped for the misleading
  early-month comparisons above.
- Summing daily reports in the browser: rejected because it costs one request
  per elapsed day and lets Home's totals drift from the server's.

## Consequences

- When the previous month is shorter than Today's day of the month, the Same
  point last month is the whole previous month.
- With no previous data, Home hides the comparison instead of showing a
  placeholder.
