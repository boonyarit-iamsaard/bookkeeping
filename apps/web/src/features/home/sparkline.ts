/** The sparkline's drawing box, stretched to its figure's width. */
export const SPARKLINE_WIDTH = 120;
export const SPARKLINE_HEIGHT = 50;
// The line keeps clear of the box's top and bottom edges.
const TOP = 8;
const BOTTOM = 42;
/** Heights are exact to a thousandth of a unit before they become numbers. */
const PRECISION = 1000n;

export interface SparklinePaths {
  /** One path per run of months with records; a month without breaks the line. */
  solid: string[];
  /** The step into the last month, still running, when the month before has records. */
  dashed: string | null;
}

type Point = readonly [x: number, y: number];

function pathOf(points: readonly Point[]): string {
  // A lone month is a zero-length step, which the round cap draws as a dot.
  if (points.length === 1) {
    return pathOf([points[0], points[0]]);
  }
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`)
    .join(" ");
}

/**
 * A faint line through each month's value, oldest first; `null` is a month
 * with no records. The last month is still running, so its step is dashed.
 */
export function sparklinePaths(
  values: readonly (bigint | null)[],
): SparklinePaths {
  const present = values.filter((value) => value !== null);
  if (present.length === 0) {
    return { solid: [], dashed: null };
  }
  let min = present[0];
  let max = present[0];
  for (const value of present) {
    if (value < min) {
      min = value;
    }
    if (value > max) {
      max = value;
    }
  }
  const span = max - min;
  const x = (index: number) =>
    values.length === 1
      ? SPARKLINE_WIDTH / 2
      : (index * SPARKLINE_WIDTH) / (values.length - 1);
  const y = (value: bigint) =>
    span === 0n
      ? (TOP + BOTTOM) / 2
      : BOTTOM -
        Number(((value - min) * BigInt(BOTTOM - TOP) * PRECISION) / span) /
          Number(PRECISION);
  const runs: Point[][] = [];
  let run: Point[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (run.length > 0) {
        runs.push(run);
      }
      run = [];
      return;
    }
    run.push([x(index), y(value)]);
  });
  if (run.length > 0) {
    runs.push(run);
  }
  let dashed: string | null = null;
  const last = runs.at(-1);
  if (last && values.at(-1) !== null && last.length > 1) {
    dashed = pathOf(last.slice(-2));
    last.pop();
  }
  return { solid: runs.map(pathOf), dashed };
}
