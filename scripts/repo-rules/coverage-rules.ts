export type CoverageSummary = {
  readonly lines: number;
  readonly functions: number;
};

const COUNTERS = { LF: 0, LH: 0, FNF: 0, FNH: 0 };

function ratio(hit: number, found: number): number {
  return found === 0 ? 1 : hit / found;
}

/** Totals an lcov report into overall line and function coverage ratios. */
export function summarizeLcov(lcov: string): CoverageSummary {
  const totals = { ...COUNTERS };
  for (const line of lcov.split('\n')) {
    const [key = '', value = ''] = line.split(':');
    if (key in totals) {
      totals[key as keyof typeof COUNTERS] += Number(value);
    }
  }
  return { lines: ratio(totals.LH, totals.LF), functions: ratio(totals.FNH, totals.FNF) };
}

function percent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

/** Lists each coverage metric that fell under its minimum. */
export function findCoverageViolations(
  summary: CoverageSummary,
  minimum: CoverageSummary,
): readonly string[] {
  return (Object.keys(minimum) as (keyof CoverageSummary)[])
    .filter((metric) => summary[metric] < minimum[metric])
    .map(
      (metric) =>
        `${metric} coverage ${percent(summary[metric])} is under the ${percent(minimum[metric])} minimum`,
    );
}
