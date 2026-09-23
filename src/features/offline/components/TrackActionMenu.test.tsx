import { describe, expect, it, mock } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import { Children, isValidElement, type ReactElement, type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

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

mock.module('@expo/ui/community/menu', () => ({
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
    render(
      <TrackActionMenu
        track={TRACK}
        downloadActions={{
          allowRemoveDownload: false,
          isDownloaded: () => false,
          isDownloading: () => false,
          onDownload: () => {},
          onRemoveDownload: () => {},
        }}
      />,
    );

    // When the action trigger is pressed
    fireEvent.click(screen.getByLabelText('Actions for Track One'));

    // Then the download action is visible
    expect(screen.getByText('Download')).toBeTruthy();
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
});
