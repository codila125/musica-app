import { describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';

import type { Track } from '@/shared/types/track';
import { PlayerProvider } from '../player-provider';
import { setupPlayerWindowHarness } from './player-window.test-support';
import { usePlayer } from './use-player';

const harness = setupPlayerWindowHarness();

const LOUD_TRACK: Track = {
  id: 'loud',
  uri: 'file:///loud.mp3',
  title: 'Loud',
  durationMs: 1000,
  gainDb: -20,
};

function volumeWrites(): readonly unknown[] {
  return harness.fake.calls
    .filter((call) => call.method === 'volume')
    .map((call) => call.arguments[0]);
}

describe('player volume', () => {
  it('plays a loud track at its normalized volume', async () => {
    // Given a player over a track that needs 20 dB less
    const tracks = [LOUD_TRACK];
    const { result } = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });

    // When the track is played
    act(() => result.current.toggleTrack(LOUD_TRACK));

    // Then native plays it at a tenth of full volume
    await waitFor(() => expect(volumeWrites().at(-1)).toBeCloseTo(0.1));
  });

});
