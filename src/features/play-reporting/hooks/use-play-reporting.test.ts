import { describe, expect, it, mock } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';

import type { Track } from '@/shared/types/track';
import { type PlayReportingOptions, usePlayReporting } from './use-play-reporting';

type ProgressProps = Omit<PlayReportingOptions, 'reportPlay'>;

const FORTY_SECOND_TRACK: Track = {
  id: 'song-1',
  uri: 'https://music.example.com/rest/stream.view?id=song-1',
  title: 'Song',
  durationMs: 40_000,
};

function at(currentTime: number): ProgressProps {
  return { currentTrack: FORTY_SECOND_TRACK, currentTime, duration: 40 };
}

function renderReporting(initialProps: ProgressProps) {
  const reportPlay = mock(async (_track: Track, _playedAtMs: number): Promise<void> => {});
  const view = renderHook((props: ProgressProps) => usePlayReporting({ ...props, reportPlay }), {
    initialProps,
  });
  return { ...view, reportPlay };
}

describe('usePlayReporting', () => {
  it('reports a track once half of it has been heard', async () => {
    // Given a forty-second track that starts playing
    const { rerender, reportPlay } = renderReporting(at(0));

    // When playback carries on through twenty seconds
    rerender(at(5));
    rerender(at(10));
    rerender(at(15));
    rerender(at(20));

    // Then the play is reported once for that track
    await waitFor(() => expect(reportPlay).toHaveBeenCalledTimes(1));
    expect(reportPlay.mock.calls[0]?.[0]).toBe(FORTY_SECOND_TRACK);
  });

  it('does not report a track the listener skipped through', async () => {
    // Given a forty-second track that starts playing
    const { rerender, reportPlay } = renderReporting(at(0));

    // When the listener seeks straight to near its end
    rerender(at(38));
    rerender(at(39));

    // Then no play is reported
    expect(reportPlay).not.toHaveBeenCalled();
  });

  it('does nothing while no track is loaded', () => {
    // Given an empty player

    // When progress updates arrive without a track
    const { rerender, reportPlay } = renderReporting({ ...at(0), currentTrack: null });
    rerender({ ...at(30), currentTrack: null });

    // Then no play is reported
    expect(reportPlay).not.toHaveBeenCalled();
  });
});
