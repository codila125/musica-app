import { afterEach, describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { PlayerProvider } from '@/features/player/player-provider';
import { SLEEP_TIMER_OFF } from '@/features/sleep-timer/sleep-timer.service';
import { setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import type { Track } from '@/shared/types/track';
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

afterEach(() => {
  act(() => setSleepTimer(SLEEP_TIMER_OFF));
});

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

  it('pauses playback when the sleep timer reaches the end of the track', async () => {
    // Given a track playing with an end-of-track sleep timer
    const tracks = [LOUD_TRACK];
    const { result } = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });
    act(() => result.current.toggleTrack(LOUD_TRACK));
    act(() => setSleepTimer({ kind: 'end-of-track' }));

    // When native reports the track's last moment
    harness.publishStatus({ playing: true, currentTime: 0.5, duration: 1 });

    // Then native is paused
    await waitFor(() => expect(harness.callMethods()).toContain('pause'));
  });
});
