import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act } from '@testing-library/react';
import { useState } from 'react';
import { PlayerProvider } from '@/features/player/player-provider';
import * as queueService from '@/features/player/queue.service';
import { makeQueue } from '@/features/player/test-helpers';
import {
  type AudioPlaylistStatus,
  makeAudioPlaylistStatus,
  spyOnAudioPlaylist,
} from '@/lib/audio-playlist.test-support';
import { renderHookAct } from '@/lib/react.test-support';
import type { Track } from '@/shared/types/track';
import { usePlayer } from './use-player';

const stepQueueSpy = spyOn(queueService, 'stepQueue');
const audioSpies = spyOnAudioPlaylist();

afterEach(() => {
  stepQueueSpy.mockRestore();
  audioSpies.restore();
});

describe('player progress updates', () => {
  it('does not rescan the queue when only the playback position changes', async () => {
    // Given a playing track and a status source that publishes progress
    let publishStatus: (status: AudioPlaylistStatus) => void = () => {};
    const initialStatus = makeAudioPlaylistStatus({ playing: true });
    audioSpies.useAudioPlaylistStatus.mockImplementation(
      function StatusSource(): AudioPlaylistStatus {
        const [status, setStatus] = useState(initialStatus);
        publishStatus = setStatus;
        return status;
      },
    );
    const tracks = makeQueue(['current', 'next', 'last'], 'file:///');
    const { result } = await renderHookAct(() => usePlayer(tracks, 'local'), {
      wrapper: PlayerProvider,
    });
    act(() => result.current.toggleTrack(tracks[0] as Track));
    const scansBeforeProgress = stepQueueSpy.mock.calls.length;

    // When the playback position advances
    act(() => publishStatus({ ...initialStatus, currentTime: 1 }));

    // Then the queue is not scanned again
    expect(result.current.currentTime).toBe(1);
    expect(stepQueueSpy.mock.calls.length).toBe(scansBeforeProgress);
  });
});
