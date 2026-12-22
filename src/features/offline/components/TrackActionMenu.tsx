import { type ReactElement, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddToPlaylist } from '@/features/playlists/components/AddToPlaylist';
import { NewPlaylistForm } from '@/features/playlists/components/NewPlaylistForm';
import { Divider } from '@/shared/components/Divider';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { Sheet } from '@/shared/overlays/Sheet';
import { SheetAction } from '@/shared/overlays/SheetAction';
import type { SheetAnchor } from '@/shared/overlays/sheet-position';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';

import { type TrackMenuSources, trackMenuEntries } from './track-menu-entries';

type MenuStep = 'actions' | 'playlists' | 'new-playlist';

type TrackActionMenuProps = {
  readonly track: Track;
  readonly sources: TrackMenuSources;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Where the three-dot button was pressed; the menu opens beside it on wide screens. */
  readonly anchor?: SheetAnchor;
};

const LABELS: Readonly<Record<Exclude<MenuStep, 'actions'>, string>> = {
  playlists: 'Add to playlist',
  'new-playlist': 'New playlist',
};

/** A song's menu. Choosing a playlist happens in the same sheet, one step further. */
function TrackActionMenu({
  track,
  sources,
  isOpen,
  onClose,
  anchor,
}: TrackActionMenuProps): ReactElement {
  const [step, setStep] = useState<MenuStep>('actions');
  const { playlistActions } = sources;
  const onCreatePlaylist = playlistActions?.onCreatePlaylist;
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      label={step === 'actions' ? `Actions for ${track.title}` : LABELS[step]}
      anchor={anchor}
    >
      {step === 'actions' ? (
        <>
          <SongHeading track={track} />
          {trackMenuEntries(track, sources).map(({ id, title, press, ...entry }, index) => (
            <SheetAction
              key={id}
              {...entry}
              label={title}
              order={index}
              onPress={() => {
                if (press.kind === 'playlists') {
                  setStep('playlists');
                  return;
                }
                onClose();
                press.run();
              }}
            />
          ))}
        </>
      ) : null}
      {step === 'playlists' && playlistActions ? (
        <AddToPlaylist
          playlists={playlistActions.playlists}
          isLoading={playlistActions.isLoading}
          onSelect={(playlist) => {
            onClose();
            playlistActions.onAddToPlaylist(playlist.id, track);
          }}
          onPressNew={onCreatePlaylist ? () => setStep('new-playlist') : undefined}
        />
      ) : null}
      {step === 'new-playlist' && onCreatePlaylist ? (
        <NewPlaylistForm
          onCreate={onCreatePlaylist}
          onCreated={() => setStep('playlists')}
          onCancel={() => setStep('playlists')}
        />
      ) : null}
    </Sheet>
  );
}

function SongHeading({ track }: { readonly track: Track }): ReactElement {
  const details = [track.artist, track.format, formatDuration(track.durationMs)];
  return (
    <View style={styles.heading}>
      <View style={styles.song}>
        <TrackArtwork track={track} size={56} />
        <View style={styles.words}>
          <ThemedText type="name" numberOfLines={1} style={styles.title}>
            {track.title}
          </ThemedText>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={1}
            style={styles.details}
          >
            {details.filter(Boolean).join(' · ')}
          </ThemedText>
        </View>
      </View>
      <Divider />
    </View>
  );
}

type OpenTrackMenu = (track: Track, anchor: SheetAnchor) => void;

type MenuTarget = {
  readonly track: Track;
  readonly anchor: SheetAnchor;
  /** Grows with each opening, so the menu always starts at its first step. */
  readonly opening: number;
};

/** One menu for a whole list: rows call `openMenu`, the list renders `menu` once. */
export function useTrackActionMenu(sources: TrackMenuSources): {
  readonly openMenu: OpenTrackMenu;
  readonly menu: ReactElement | null;
} {
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const openMenu = useCallback<OpenTrackMenu>((track, anchor) => {
    setTarget((previous) => ({ track, anchor, opening: (previous?.opening ?? 0) + 1 }));
    setIsOpen(true);
  }, []);
  const menu = target ? (
    <TrackActionMenu
      key={`opening-${target.opening}`}
      track={target.track}
      anchor={target.anchor}
      sources={sources}
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
    />
  ) : null;
  return { openMenu, menu };
}

const styles = StyleSheet.create({
  heading: {
    gap: 14,
    marginBottom: 6,
  },
  song: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  words: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 23,
  },
  details: {
    fontSize: 14,
    lineHeight: 19,
  },
});
