import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import { AmbientMotionScope, inSteps, useIsAmbientMotionSeen } from './ambient-motion';

function Probe(): ReactElement {
  return <span>{useIsAmbientMotionSeen() ? 'moving' : 'still'}</span>;
}

describe('inSteps', () => {
  it('moves a third as often as the screen could, so fewer frames are drawn', () => {
    // Given a second of steady movement

    // When it is looked at before and after three frames have passed
    const move = inSteps(1000);
    const places = [500, 540, 551].map((elapsedMs) => move(elapsedMs / 1000));

    // Then the first two are the same picture and the third has moved on
    expect(places[0]).toBe(places[1]);
    expect(places[2]).toBeGreaterThan(places[1] ?? 1);
  });

  it('starts at the start and ends at the end', () => {
    // Given a second of steady movement

    // When its first and last moments are looked at
    const move = inSteps(1000);

    // Then nothing is left out
    expect([move(0), move(1)]).toEqual([0, 1]);
  });
});

describe('AmbientMotionScope', () => {
  it('stills everything inside a part of the app nobody can see', async () => {
    // Given a visible page inside a hidden part of the app

    // When it is shown
    render(
      <AmbientMotionScope isSeen={false}>
        <AmbientMotionScope isSeen>
          <Probe />
        </AmbientMotionScope>
      </AmbientMotionScope>,
    );

    // Then nothing in it moves
    expect(screen.getByText('still')).toBeTruthy();
  });
});
