import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import { Children, isValidElement, type ReactElement, type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import type { Track } from '@/shared/types/track';

type MenuAction = {
  readonly id?: string;
  readonly title: string;
  readonly attributes?: { readonly disabled?: boolean };
};

type MenuViewProps = {
  readonly actions: readonly MenuAction[];
  readonly children?: ReactNode;
  readonly onPressAction?: (event: { readonly nativeEvent: { readonly event: string } }) => void;
};

await mockModuleForFile('@expo/ui/community/menu', () => ({
  MenuView({ actions, children, onPressAction }: MenuViewProps): ReactElement {
    const [isOpen, setIsOpen] = useState(false);
    const trigger = Children.only(children);
    const isInteractiveTrigger = isValidElement(trigger) && trigger.type === Pressable;

    return (
      <View>
        <Pressable onPress={() => !isInteractiveTrigger && setIsOpen(true)}>{trigger}</Pressable>
        {isOpen
          ? actions.map((action) => (
              <Pressable
                key={action.id ?? action.title}
                disabled={action.attributes?.disabled}
                onPress={() =>
                  onPressAction?.({ nativeEvent: { event: action.id ?? action.title } })
                }
              >
                <Text>{action.title}</Text>
              </Pressable>
            ))
          : null}
      </View>
    );
  },
}));

const { TrackActionMenu } = await import('./TrackActionMenu');

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 65_000,
};

describe('TrackActionMenu', () => {
  it('opens the download action when its Android trigger is pressed', () => {
    // Given a track that is not downloaded
    let downloadedTrackId = '';
    render(
      <TrackActionMenu
        track={TRACK}
        downloadActions={{
          allowRemoveDownload: false,
          isDownloaded: () => false,
          isDownloading: () => false,
          onDownload: (track) => {
            downloadedTrackId = track.id;
          },
          onRemoveDownload: () => {},
        }}
      />,
    );

    // When the action trigger is pressed
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then the download action is visible
    expect(screen.getByText('Download')).toBeTruthy();
    fireEvent.click(screen.getByText('Download'));
    expect(downloadedTrackId).toBe(TRACK.id);
  });

  it('shows a disabled action while a track is downloading', () => {
    // Given a track with an active download
    let downloadStarted = false;
    render(
      <TrackActionMenu
        track={TRACK}
        downloadActions={{
          allowRemoveDownload: true,
          isDownloaded: () => false,
          isDownloading: () => true,
          onDownload: () => {
            downloadStarted = true;
          },
          onRemoveDownload: () => {},
        }}
      />,
    );

    // When the action menu is opened
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then the downloading action is disabled
    fireEvent.click(screen.getByText('Downloading…'));
    expect(downloadStarted).toBe(false);
  });

  it('shows a disabled downloaded action when removal is unavailable', () => {
    // Given a saved track whose download cannot be removed from this screen
    let removeStarted = false;
    render(
      <TrackActionMenu
        track={TRACK}
        downloadActions={{
          allowRemoveDownload: false,
          isDownloaded: () => true,
          isDownloading: () => false,
          onDownload: () => {},
          onRemoveDownload: () => {
            removeStarted = true;
          },
        }}
      />,
    );

    // When the action menu is opened
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then the downloaded state is visible and disabled
    fireEvent.click(screen.getByText('Downloaded'));
    expect(removeStarted).toBe(false);
  });

  it('removes a downloaded track when its destructive action is selected', () => {
    // Given a downloaded track that can be removed
    let removedTrackId = '';
    render(
      <TrackActionMenu
        track={TRACK}
        downloadActions={{
          allowRemoveDownload: true,
          isDownloaded: () => true,
          isDownloading: () => false,
          onDownload: () => {},
          onRemoveDownload: (track) => {
            removedTrackId = track.id;
          },
        }}
      />,
    );

    // When the remove action is selected
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Remove from downloads'));

    // Then the selected track is sent to the removal handler
    expect(removedTrackId).toBe(TRACK.id);
  });

  it('plays a track next when that queue action is selected', () => {
    // Given a track with a play-next action
    let selectedTrackId = '';
    render(
      <TrackActionMenu
        track={TRACK}
        onPlayNext={(track) => {
          selectedTrackId = track.id;
        }}
      />,
    );

    // When Play next is selected from the track menu
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Play next'));

    // Then the selected track is sent to the player queue
    expect(selectedTrackId).toBe(TRACK.id);
  });

  it('runs a source collection action for its track', () => {
    // Given a collection action for a track
    let selectedTrackId = '';
    render(
      <TrackActionMenu
        track={TRACK}
        additionalActions={[
          {
            id: 'favorite',
            title: 'Add to Favorites',
            onPress: (track) => {
              selectedTrackId = track.id;
            },
          },
        ]}
      />,
    );

    // When the collection action is selected
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Add to Favorites'));

    // Then the action receives the track from its row
    expect(selectedTrackId).toBe(TRACK.id);
  });
});
