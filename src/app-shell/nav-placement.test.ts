import { describe, expect, it } from 'bun:test';

import { rimRadius } from '@/shared/layout/horizon';

import { bottomTabStep, railTabStep, tabRimPoint } from './nav-placement';

describe('bottomTabStep', () => {
  it('moves the tabs closer on a narrow phone', () => {
    // Given a small and a wide phone

    // When their tab distance is worked out
    const steps = [bottomTabStep(360, 4), bottomTabStep(430, 4)];

    // Then the small one is tighter and the wide one stops growing
    expect(steps).toEqual([88, 101]);
  });
});

describe('railTabStep', () => {
  it('fits all tabs on a short window', () => {
    // Given a short window

    // When its tab distance is worked out
    const step = railTabStep(500);

    // Then four tabs take less than its height
    expect(step * 4).toBeLessThan(500);
  });
});

describe('tabRimPoint', () => {
  it('mirrors the first and last tab around the middle of the rim', () => {
    // Given four tabs on a phone
    const rim = { tabCount: 4, step: 100, radius: rimRadius(411) };

    // When the outer two are placed
    const first = tabRimPoint({ ...rim, index: 0 });
    const last = tabRimPoint({ ...rim, index: 3 });

    // Then they are equally far out and equally low
    expect(first.offset).toBeCloseTo(-last.offset);
    expect(first.drop).toBeCloseTo(last.drop);
    expect(first.drop).toBeGreaterThan(0);
  });
});
