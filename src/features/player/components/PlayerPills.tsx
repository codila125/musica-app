import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TrackDownloadAction } from '@/features/offline/offline.types';
import type { DockedPlayer } from '@/features/player/player-dock.store';
import { Glyph } from '@/shared/components/Glyph';
import { Spinner } from '@/shared/components/Spinner';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import type { GlyphName } from '@/shared/materials/glyph-names';
import { PressScale } from '@/shared/motion/PressScale';

import type { PlayerPanel } from './player-layout';

type PlayerPillsProps = {
  readonly player: DockedPlayer;
  readonly panel: PlayerPanel;
  readonly onChangePanel: (panel: PlayerPanel) => void;
  /** Uses shorter words where three pills are tight. */
  readonly isTight: boolean;
};

/** Lyrics, Queue and Download, side by side in equal widths. */
export function PlayerPills({
  player,
  panel,
  onChangePanel,
  isTight,
}: PlayerPillsProps): ReactElement {
  const { queueTracks, onSelectQueueTrack, downloadAction } = player;
  const isLyricsOpen = panel === 'lyrics';
  const isQueueOpen = panel === 'queue';
  return (
    <View style={[styles.row, isTight && styles.tightRow]}>
      <PlayerPill
        testID="lyrics-toggle"
        glyph="lyrics"
        text="Lyrics"
        label={isLyricsOpen ? 'Hide lyrics' : 'Show lyrics'}
        isActive={isLyricsOpen}
        onPress={() => onChangePanel(isLyricsOpen ? null : 'lyrics')}
      />
      {queueTracks && onSelectQueueTrack ? (
        <PlayerPill
          testID="up-next-toggle"
          glyph="queue-music"
          text="Queue"
          label={isQueueOpen ? 'Hide Up Next' : 'Open Up Next'}
          isActive={isQueueOpen}
          onPress={() => onChangePanel(isQueueOpen ? null : 'queue')}
        />
      ) : null}
      {downloadAction ? <DownloadPill action={downloadAction} isTight={isTight} /> : null}
    </View>
  );
}

type DownloadPillProps = {
  readonly action: TrackDownloadAction;
  readonly isTight: boolean;
};

function DownloadPill({ action, isTight }: DownloadPillProps): ReactElement {
  const { isDownloaded, isDownloading, onDownload } = action;
  if (isDownloaded) {
    return <PlayerPill glyph="download-done" text="Saved" label="Downloaded" />;
  }
  const text = isTight ? 'Save' : 'Download';
  return isDownloading ? (
    <PlayerPill glyph="download" text={text} label="Downloading track" isBusy />
  ) : (
    <PlayerPill glyph="download" text={text} label="Download track" onPress={onDownload} />
  );
}

type PlayerPillProps = {
  readonly glyph: GlyphName;
  readonly text: string;
  readonly label: string;
  /** Without one the pill only says how things are. */
  readonly onPress?: () => void;
  /** Whether what it opens is open. */
  readonly isActive?: boolean;
  readonly isBusy?: boolean;
  readonly testID?: string;
};

function PlayerPill({
  glyph,
  text,
  label,
  onPress,
  isActive,
  isBusy = false,
  testID,
}: PlayerPillProps): ReactElement {
  const color = isActive ? 'onAccent' : 'text';
  const pill = (
    <Surface material={isActive ? 'primary' : 'raised'} style={styles.pill}>
      {isBusy ? (
        <Spinner size={18} color={color} />
      ) : (
        <Glyph name={glyph} size={20} color={color} />
      )}
      <ThemedText type="smallBold" themeColor={color} numberOfLines={1}>
        {text}
      </ThemedText>
    </Surface>
  );
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={label}
        accessibilityState={{ busy: isBusy }}
        style={styles.share}
      >
        {pill}
      </View>
    );
  }
  return (
    <PressScale
      testID={testID}
      accessibilityLabel={label}
      aria-expanded={isActive}
      onPress={onPress}
      style={styles.share}
    >
      {pill}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tightRow: {
    gap: 8,
  },
  share: {
    flex: 1,
  },
  pill: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 22,
  },
});
