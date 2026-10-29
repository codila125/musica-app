import type {
  AudioPlaylist,
  AudioPlaylistLoopMode,
  AudioPlaylistStatus,
  AudioSource,
} from 'expo-audio';

export type FakeAudioPlaylistCall = {
  readonly method: string;
  readonly arguments: readonly unknown[];
};

export type FakeAudioPlaylist = {
  readonly playlist: AudioPlaylist;
  readonly calls: FakeAudioPlaylistCall[];
  readonly sources: string[];
  /** Simulates a native index change (remote control or auto-advance) and fires `trackChanged`. */
  readonly moveNatively: (index: number) => void;
};

type TrackChangedListener = (data: { previousIndex: number; currentIndex: number }) => void;

function sourceUri(source: AudioSource): string {
  if (typeof source === 'object' && source !== null && typeof source.uri === 'string') {
    return source.uri;
  }
  return String(source);
}

export function makeFakeAudioPlaylist(): FakeAudioPlaylist {
  const calls: FakeAudioPlaylistCall[] = [];
  const sources: string[] = [];
  const listeners = new Set<TrackChangedListener>();
  let currentIndex = 0;
  let loop: AudioPlaylistLoopMode = 'none';
  const record = (method: string, ...callArguments: readonly unknown[]): void => {
    calls.push({ method, arguments: callArguments });
  };

  const fake = {
    id: 'fake-playlist',
    get currentIndex(): number {
      return currentIndex;
    },
    get trackCount(): number {
      return sources.length;
    },
    get loop(): AudioPlaylistLoopMode {
      return loop;
    },
    set loop(mode: AudioPlaylistLoopMode) {
      record('loop', mode);
      loop = mode;
    },
    currentStatus: makeAudioPlaylistStatus(),
    play: () => record('play'),
    pause: () => record('pause'),
    seekTo: async (seconds: number): Promise<void> => record('seekTo', seconds),
    skipTo: (index: number): void => {
      record('skipTo', index);
      currentIndex = index;
    },
    add: (source: AudioSource): void => {
      record('add', source);
      sources.push(sourceUri(source));
    },
    remove: (index: number): void => {
      record('remove', index);
      sources.splice(index, 1);
    },
    clear: (): void => {
      record('clear');
      sources.length = 0;
      currentIndex = 0;
    },
    setActiveForLockScreen: (...callArguments: readonly unknown[]): void =>
      record('setActiveForLockScreen', ...callArguments),
    updateLockScreenMetadata: (...callArguments: readonly unknown[]): void =>
      record('updateLockScreenMetadata', ...callArguments),
    addListener: (eventName: string, listener: TrackChangedListener) => {
      if (eventName === 'trackChanged') listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };

  const moveNatively = (index: number): void => {
    const previousIndex = currentIndex;
    currentIndex = index;
    for (const listener of listeners) listener({ previousIndex, currentIndex: index });
  };

  // The fake implements only the surface the wrapper uses; the native class has many more members.
  return { playlist: fake as unknown as AudioPlaylist, calls, sources, moveNatively };
}

export function makeAudioPlaylistStatus(
  overrides: Partial<AudioPlaylistStatus> = {},
): AudioPlaylistStatus {
  return {
    id: 'fake-playlist',
    currentIndex: 0,
    trackCount: 0,
    currentTime: 0,
    duration: 0,
    playing: false,
    isBuffering: false,
    isLoaded: true,
    playbackRate: 1,
    muted: false,
    volume: 1,
    loop: 'none',
    didJustFinish: false,
    ...overrides,
  };
}
