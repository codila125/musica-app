import { describe, expect, it } from 'bun:test';

import { findCoverageViolations, summarizeLcov } from './coverage-rules';

function makeRecord(
  path: string,
  counts: { lines: [number, number]; functions: [number, number] },
) {
  const [linesHit, linesFound] = counts.lines;
  const [functionsHit, functionsFound] = counts.functions;
  return [
    `SF:${path}`,
    `FNF:${functionsFound}`,
    `FNH:${functionsHit}`,
    `LF:${linesFound}`,
    `LH:${linesHit}`,
    'end_of_record',
  ].join('\n');
}

describe('summarizeLcov', () => {
  it('totals line and function coverage across every file', () => {
    // Given two files with partial coverage
    const lcov = [
      makeRecord('src/a.ts', { lines: [9, 10], functions: [1, 2] }),
      makeRecord('src/b.ts', { lines: [81, 90], functions: [3, 3] }),
    ].join('\n');

    // When the report is summarized
    const summary = summarizeLcov(lcov);

    // Then the ratios cover all lines and functions together
    expect(summary).toEqual({ lines: 0.9, functions: 0.8 });
  });

  it('treats a report with nothing to cover as fully covered', () => {
    // Given an empty report

    // When it is summarized
    const summary = summarizeLcov('');

    // Then nothing is missing
    expect(summary).toEqual({ lines: 1, functions: 1 });
  });
});

describe('findCoverageViolations', () => {
  it('reports each metric under its minimum', () => {
    // Given line coverage under its floor and function coverage above it
    const summary = { lines: 0.97, functions: 0.96 };

    // When it is checked against the floors
    const violations = findCoverageViolations(summary, { lines: 0.98, functions: 0.95 });

    // Then only lines are reported, as percentages
    expect(violations).toEqual(['lines coverage 97.00% is under the 98.00% minimum']);
  });
});
