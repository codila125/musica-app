import { type Mock, spyOn } from 'bun:test';
import type {
  AudioPlaylist,
  AudioPlaylistEvents,
  AudioPlaylistLoopMode,
  AudioPlaylistStatus,
  AudioSource,
} from 'expo-audio';
import * as audio from 'expo-audio';

export type { AudioPlaylistStatus } from 'expo-audio';

type FakeAudioPlaylistCall = {
  readonly method: string;
  readonly arguments: readonly unknown[];
};

/** The media session state a media3 controller caches when the session is (re)created. */
type FakeLockScreenSession = {
  readonly metadata: unknown;
  readonly timelineCount: number;
  readonly currentIndex: number;
};

export type FakeAudioPlaylist = {
  readonly playlist: AudioPlaylist;
  readonly calls: FakeAudioPlaylistCall[];
  readonly sources: string[];
  /** Simulates a native index change (remote control or auto-advance) and fires `trackChanged`. */
  readonly moveNatively: (index: number) => void;
  /** Reports a playback error the way Android does; the native player then stays stopped for good. */
  readonly failNatively: (code: number, status?: Partial<AudioPlaylistStatus>) => void;
  /** The controller's frozen view of the session, or null while the lock screen is inactive. */
  readonly lockScreenSession: () => FakeLockScreenSession | null;
  /** How many media sessions were built. Each rebuild drops the shade/lock-screen card. */
  readonly sessionBuildCount: () => number;
};

type StatusListener = (status: AudioPlaylistStatus) => void;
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
  const statusListeners = new Set<StatusListener>();
  let currentIndex = 0;
  let lockScreenSession: FakeLockScreenSession | null = null;
  let sessionBuildCount = 0;
  let isPlaying = false;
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
    // Mirrors expo-audio 58.0.10 on Android: the loop getter reads ExoPlayer off the main thread.
    get loop(): AudioPlaylistLoopMode {
      throw new Error('Player is accessed on the wrong thread.');
    },
    set loop(mode: AudioPlaylistLoopMode) {
      record('loop', mode);
    },
    set volume(volume: number) {
      record('volume', volume);
    },
    currentStatus: makeAudioPlaylistStatus(),
    get playing(): boolean {
      return isPlaying;
    },
    play: (): void => {
      record('play');
      isPlaying = true;
    },
    pause: (): void => {
      record('pause');
      isPlaying = false;
    },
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
    setActiveForLockScreen: (...callArguments: readonly unknown[]): void => {
      record('setActiveForLockScreen', ...callArguments);
      // Mirrors expo-audio: activating (or re-activating) rebuilds the session, so a connected
      // media3 controller is handed the live timeline once and never hears about changes again.
      lockScreenSession = callArguments[0]
        ? { metadata: callArguments[1], timelineCount: sources.length, currentIndex }
        : null;
      if (lockScreenSession) sessionBuildCount += 1;
    },
    updateLockScreenMetadata: (metadata: unknown): void => {
      record('updateLockScreenMetadata', metadata);
      if (lockScreenSession) lockScreenSession = { ...lockScreenSession, metadata, currentIndex };
    },
    addListener: <EventName extends keyof AudioPlaylistEvents>(
      eventName: EventName,
      listener: AudioPlaylistEvents[EventName],
    ): { remove: () => boolean } => {
      if (eventName === 'playlistStatusUpdate') {
        const statusListener = listener as StatusListener;
        statusListeners.add(statusListener);
        return { remove: () => statusListeners.delete(statusListener) };
      }
      const trackListener = listener as TrackChangedListener;
      if (eventName === 'trackChanged') listeners.add(trackListener);
      return { remove: () => listeners.delete(trackListener) };
    },
  } satisfies Partial<AudioPlaylist>;

  const moveNatively = (index: number): void => {
    // MediaControllerImplBase.mergePlayerInfo rejects an index-only update that lands outside
    // the timeline it cached at connect (media3 1.9.1, b/464438593). An index past the native
    // items is a deliberate test of the unexpected-index path, not a real native move.
    if (
      lockScreenSession !== null &&
      index < sources.length &&
      index >= lockScreenSession.timelineCount
    ) {
      throw new Error(
        `Invalid PlayerInfo update, old index: ${lockScreenSession.currentIndex} ` +
          `(count=${lockScreenSession.timelineCount}), new index = ${index}`,
      );
    }

    const previousIndex = currentIndex;
    currentIndex = index;
    for (const listener of listeners) listener({ previousIndex, currentIndex: index });
  };

  const failNatively = (code: number, status: Partial<AudioPlaylistStatus> = {}): void => {
    // expo-audio 58.0.12 sends `error` on Android but leaves it out of AudioPlaylistStatus.
    const failed = {
      ...makeAudioPlaylistStatus({ isLoaded: false, ...status }),
      error: { message: 'Source error', code },
    };
    for (const listener of [...statusListeners]) listener(failed);
  };

  // The fake implements only the surface the wrapper uses; the native class has many more members.
  return {
    playlist: fake as unknown as AudioPlaylist,
    calls,
    sources,
    moveNatively,
    failNatively,
    lockScreenSession: () => lockScreenSession,
    sessionBuildCount: () => sessionBuildCount,
  };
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

export type AudioPlaylistSpies = {
  readonly useAudioPlaylist: Mock<typeof audio.useAudioPlaylist>;
  readonly useAudioPlaylistStatus: Mock<typeof audio.useAudioPlaylistStatus>;
  readonly setAudioModeAsync: Mock<typeof audio.setAudioModeAsync>;
  readonly restore: () => void;
};

/** Spies on the expo-audio hooks the wrapper uses, so feature tests never import expo-audio. */
export function spyOnAudioPlaylist(): AudioPlaylistSpies {
  const useAudioPlaylist = spyOn(audio, 'useAudioPlaylist');
  const useAudioPlaylistStatus = spyOn(audio, 'useAudioPlaylistStatus');
  const setAudioModeAsync = spyOn(audio, 'setAudioModeAsync');
  return {
    useAudioPlaylist,
    useAudioPlaylistStatus,
    setAudioModeAsync,
    restore: () => {
      useAudioPlaylist.mockRestore();
      useAudioPlaylistStatus.mockRestore();
      setAudioModeAsync.mockRestore();
    },
  };
}
