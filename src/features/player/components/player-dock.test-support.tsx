import { spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { BackHandler, Dimensions } from 'react-native';

import {
  PlayerContext,
  type PlayerControls,
  type PlayerProgress,
  PlayerProgressContext,
} from '@/features/player/player-context';
import { type DockedPlayer, dockPlayer } from '@/features/player/player-dock.store';
import type { WindowSize } from '@/shared/layout/window-layout';
import type { Track } from '@/shared/types/track';

import { PlayerDock } from './PlayerDock';

const PHONE: WindowSize = { width: 411, height: 890 };
const TABLET: WindowSize = { width: 1280, height: 800 };
const BACK_PRESS = {} as Parameters<Parameters<typeof BackHandler.addEventListener>[1]>[0];
const NOTHING = (): void => {};

export const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

export const NEXT_TRACK: Track = {
  ...TRACK,
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
};

function makeDockedPlayer(overrides: Partial<DockedPlayer> = {}): DockedPlayer {
  return {
    track: TRACK,
    isPlaying: false,
    hasNext: false,
    hasPrevious: false,
    onSeek: NOTHING,
    onPressPlayPause: NOTHING,
    onPressNext: NOTHING,
    onPressPrevious: NOTHING,
    ...overrides,
  };
}

/** Playback with nothing loaded, so the player shows exactly what was handed to it. */
const IDLE_PLAYBACK: PlayerControls = {
  currentTrack: null,
  isPlaying: false,
  isBuffering: false,
  playbackFailure: null,
  queueTracks: [],
  hasNext: false,
  hasPrevious: false,
  registerQueue: NOTHING,
  releaseQueue: NOTHING,
  supplyQueue: NOTHING,
  playbackModes: { online: 'normal', offline: 'normal' },
  playbackMode: 'normal',
  cyclePlaybackMode: NOTHING,
  selectQueueTrack: NOTHING,
  activateQueue: NOTHING,
  changeSource: NOTHING,
  seekTo: NOTHING,
  toggleCurrentTrack: NOTHING,
  toggleTrack: NOTHING,
  playTrackNext: NOTHING,
  removeQueueTrack: NOTHING,
  reorderQueueTrack: NOTHING,
  playNext: NOTHING,
  playPrevious: NOTHING,
};

type PlaybackProps = {
  readonly children: ReactNode;
  readonly progress?: PlayerProgress;
  readonly controls?: Partial<PlayerControls>;
};

export function Playback({
  children,
  progress = { currentTime: 0, duration: 1 },
  controls,
}: PlaybackProps): ReactElement {
  return (
    <PlayerContext.Provider value={{ ...IDLE_PLAYBACK, ...controls }}>
      <PlayerProgressContext.Provider value={progress}>{children}</PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}

type PlayerScreen = {
  readonly update: (overrides: Partial<DockedPlayer>) => void;
  /** Presses Android's back button; false when nothing handled it. */
  readonly pressBack: () => boolean;
  readonly restore: () => void;
};

type ScreenOptions = Omit<PlaybackProps, 'children'> & ComponentProps<typeof PlayerDock>;

/** Shows the app's player on a phone, with the back button in the test's hands. */
export function renderPhonePlayer(
  overrides: Partial<DockedPlayer> = {},
  options: ScreenOptions = {},
): PlayerScreen {
  return renderPlayer(PHONE, overrides, options);
}

export function renderTabletPlayer(
  overrides: Partial<DockedPlayer> = {},
  options: ScreenOptions = {},
): PlayerScreen {
  return renderPlayer(TABLET, overrides, options);
}

function renderPlayer(
  window: WindowSize,
  overrides: Partial<DockedPlayer>,
  { isMiniHidden, onOpenChange, ...playback }: ScreenOptions,
): PlayerScreen {
  const dimensions = spyOn(Dimensions, 'get').mockReturnValue({
    ...window,
    scale: 1,
    fontScale: 1,
  });
  const backHandlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  const back = spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
  dockPlayer(makeDockedPlayer(overrides));
  render(
    <Playback {...playback}>
      <PlayerDock isMiniHidden={isMiniHidden} onOpenChange={onOpenChange} />
    </Playback>,
  );
  return {
    update: (next) => act(() => dockPlayer(makeDockedPlayer(next))),
    pressBack: () => {
      let isHandled = false;
      act(() => {
        isHandled = backHandlers.at(-1)?.(BACK_PRESS) ?? false;
      });
      return isHandled;
    },
    restore: () => {
      dimensions.mockRestore();
      back.mockRestore();
      act(() => dockPlayer(null));
    },
  };
}

export function openPlayer(): void {
  fireEvent.click(screen.getByLabelText('Open player'));
}
