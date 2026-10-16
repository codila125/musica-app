import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import type { AudioStatus } from 'expo-audio';
import * as audio from 'expo-audio';
import { useState } from 'react';

import type { Track } from '@/shared/types/track';
import { PlayerProvider } from '../player-provider';
import * as queueService from '../queue.service';
import { makeAudioStatus, makeQueue } from '../test-helpers';
import { usePlayer } from './use-player';

const stepQueueSpy = spyOn(queueService, 'stepQueue');
const useAudioPlayerStatusSpy = spyOn(audio, 'useAudioPlayerStatus');

afterEach(() => {
  stepQueueSpy.mockRestore();
  useAudioPlayerStatusSpy.mockRestore();
});

describe('player progress updates', () => {
  it('does not rescan the queue when only the playback position changes', () => {
    // Given a playing track and a status source that publishes progress
    let publishStatus: (status: AudioStatus) => void = () => {};
    const initialStatus = makeAudioStatus({ playing: true });
    useAudioPlayerStatusSpy.mockImplementation(function StatusSource(): AudioStatus {
      const [status, setStatus] = useState(initialStatus);
      publishStatus = setStatus;
      return status;
    });
    const tracks = makeQueue(['current', 'next', 'last'], 'file:///');
    const { result } = renderHook(() => usePlayer(tracks, 'local'), { wrapper: PlayerProvider });
    act(() => result.current.toggleTrack(tracks[0] as Track));
    const scansBeforeProgress = stepQueueSpy.mock.calls.length;

    // When the playback position advances
    act(() => publishStatus({ ...initialStatus, currentTime: 1 }));

    // Then the queue is not scanned again
    expect(result.current.currentTime).toBe(1);
    expect(stepQueueSpy.mock.calls.length).toBe(scansBeforeProgress);
  });
});
