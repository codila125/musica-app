import { type MenuAction, MenuView } from '@expo/ui/community/menu';
import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Platform, View } from 'react-native';
import type { TrackDownloadActions } from '@/features/offline/offline.types';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';

type TrackActionMenuProps = {
  readonly track: Track;
  readonly downloadActions?: TrackDownloadActions;
  readonly onPlayNext?: (track: Track) => void;
  readonly additionalActions?: readonly TrackMenuAction[];
};

export type TrackMenuAction = {
  readonly id: string;
  readonly title: string;
  readonly onPress: (track: Track) => void;
  readonly isDestructive?: boolean;
};

function getMenuAction(track: Track, actions: TrackDownloadActions): MenuAction {
  if (actions.isDownloading(track)) {
    return {
      id: 'download',
      title: 'Downloading…',
      attributes: { disabled: true },
    };
  }

  if (actions.isDownloaded(track)) {
    return actions.allowRemoveDownload
      ? {
          id: 'remove-download',
          title: 'Remove from downloads',
          attributes: { destructive: true },
        }
      : {
          id: 'downloaded',
          title: 'Downloaded',
          attributes: { disabled: true },
        };
  }

  return { id: 'download', title: 'Download' };
}

export function TrackActionMenu({
  track,
  downloadActions,
  onPlayNext,
  additionalActions,
}: TrackActionMenuProps): ReactElement {
  const theme = useTheme();
  const menuActions: MenuAction[] = [
    ...(onPlayNext ? [{ id: 'play-next', title: 'Play next' }] : []),
    ...(downloadActions ? [getMenuAction(track, downloadActions)] : []),
    ...(additionalActions?.map(({ id, title, isDestructive }) => ({
      id,
      title,
      ...(isDestructive ? { attributes: { destructive: true } } : {}),
    })) ?? []),
  ];

  function handlePressAction(event: { readonly nativeEvent: { readonly event: string } }): void {
    if (event.nativeEvent.event === 'play-next') onPlayNext?.(track);
    if (event.nativeEvent.event === 'download') downloadActions?.onDownload(track);
    if (event.nativeEvent.event === 'remove-download') downloadActions?.onRemoveDownload(track);
    additionalActions?.find((action) => action.id === event.nativeEvent.event)?.onPress(track);
  }

  return (
    <MenuView
      actions={menuActions}
      onPressAction={handlePressAction}
      style={{ marginLeft: Spacing.two }}
      testID={`track-actions-${track.id}`}
    >
      <View
        accessibilityRole="button"
        accessibilityLabel={`Actions for ${track.title}`}
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 44,
          minWidth: 44,
          padding: Spacing.one,
        }}
      >
        {Platform.OS === 'ios' ? (
          <ThemedText
            themeColor="textSecondary"
            style={{ fontSize: 24, fontWeight: '700', lineHeight: 24 }}
          >
            ⋮
          </ThemedText>
        ) : (
          <SymbolView
            name={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
            size={20}
            tintColor={theme.textSecondary}
            weight="bold"
          />
        )}
      </View>
    </MenuView>
  );
}
