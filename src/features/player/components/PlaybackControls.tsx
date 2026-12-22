import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import type { DockedPlayer } from '@/features/player/player-dock.store';
import { SleepTimerButton } from '@/features/sleep-timer/components/SleepTimerButton';
import { IconButton, TAP_SIZE } from '@/shared/components/IconButton';
import type { ThemeColor } from '@/shared/theme';

import { PlaybackModeButton } from './PlaybackModeButton';
import { PlayDisc } from './PlayDisc';

type PlaybackControlsProps = {
  readonly player: DockedPlayer;
  readonly discSize: number;
  readonly skipGlyphSize: number;
  readonly sideGlyphSize: number;
  readonly color: ThemeColor;
};

export function PlaybackControls({
  player,
  discSize,
  skipGlyphSize,
  sideGlyphSize,
  color,
}: PlaybackControlsProps): ReactElement {
  const { playbackMode, onPressPlaybackMode } = player;
  return (
    <View style={styles.row}>
      {playbackMode !== undefined && onPressPlaybackMode ? (
        <PlaybackModeButton
          playbackMode={playbackMode}
          onPress={onPressPlaybackMode}
          color={color}
          glyphSize={sideGlyphSize}
        />
      ) : (
        <View style={styles.space} />
      )}
      <View style={styles.mirrored}>
        <IconButton
          glyph="next"
          label="Previous track"
          glyphSize={skipGlyphSize}
          color={color}
          isDisabled={!player.hasPrevious}
          onPress={player.onPressPrevious}
        />
      </View>
      <PlayDisc
        size={discSize}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering ?? false}
        onPress={player.onPressPlayPause}
      />
      <IconButton
        glyph="next"
        label="Next track"
        glyphSize={skipGlyphSize}
        color={color}
        isDisabled={!player.hasNext}
        onPress={player.onPressNext}
      />
      <SleepTimerButton color={color} glyphSize={sideGlyphSize} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  /** Keeps the play button in the middle when there is no mode to change. */
  space: {
    width: TAP_SIZE,
  },
  /** Previous is the next icon, turned around. */
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
});
