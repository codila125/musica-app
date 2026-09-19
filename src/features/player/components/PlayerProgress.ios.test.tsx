import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { PlayerProgress } from './PlayerProgress.ios';

describe('PlayerProgress on iOS', () => {
  it('waits until the drag finishes before committing the seek', () => {
    // Given a loaded progress slider
    const changedValues: number[] = [];
    let finishedChanges = 0;

    render(
      <PlayerProgress
        value={12}
        maximumValue={120}
        disabled={false}
        minimumTrackTintColor="#000000"
        maximumTrackTintColor="#60646C"
        thumbTintColor="#000000"
        onValueChange={(value) => changedValues.push(value)}
        onValueChangeFinished={() => {
          finishedChanges += 1;
        }}
      />,
    );

    // When the user drags the thumb but has not released it
    fireEvent.change(screen.getByRole('slider'), { target: { value: '42' } });

    // Then preview updates do not commit the seek
    expect(changedValues).toEqual([42]);
    expect(finishedChanges).toBe(0);

    // When the user releases the thumb
    fireEvent.blur(screen.getByRole('slider'));

    // Then the final seek is committed once
    expect(finishedChanges).toBe(1);
  });
});
