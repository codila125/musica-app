import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { Pressable } from 'react-native';
import type { TrackDownloadAction } from '@/features/offline/offline.types';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

type DownloadButtonProps = TrackDownloadAction;

export function DownloadButton({
  isDownloaded,
  isDownloading,
  onDownload,
}: DownloadButtonProps): ReactElement {
  const theme = useTheme();
  const isDisabled = isDownloaded || isDownloading;
  const accessibilityLabel = isDownloading
    ? 'Downloading track'
    : isDownloaded
      ? 'Downloaded'
      : 'Download track';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={Spacing.two}
      onPress={onDownload}
    >
      <SymbolView
        name={{
          ios: isDownloaded ? 'checkmark.circle.fill' : 'arrow.down.circle',
          android: isDownloaded ? 'check_circle' : 'download',
          web: isDownloaded ? 'check_circle' : 'download',
        }}
        size={28}
        tintColor={isDisabled ? theme.textSecondary : theme.text}
      />
    </Pressable>
  );
}
