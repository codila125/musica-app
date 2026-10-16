import type { AudioStatus } from 'expo-audio';

import type { Track } from '@/shared/types/track';

export function makeQueue(ids: readonly string[], uriPrefix = 'file:///'): readonly Track[] {
  return ids.map((id) => ({ id, uri: `${uriPrefix}${id}.mp3`, title: id, durationMs: 1000 }));
}

export function makeAudioStatus(overrides: Partial<AudioStatus> = {}): AudioStatus {
  return {
    id: 'test-player',
    currentTime: 0,
    playbackState: 'idle',
    timeControlStatus: 'paused',
    reasonForWaitingToPlay: '',
    mute: false,
    duration: 0,
    playing: false,
    loop: false,
    didJustFinish: false,
    isBuffering: false,
    isLoaded: true,
    playbackRate: 1,
    shouldCorrectPitch: true,
    isLive: false,
    currentOffsetFromLive: null,
    error: null,
    ...overrides,
  };
}
