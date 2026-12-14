import { Button } from '@expo/ui';
import type { ReactElement } from 'react';
import { ActivityIndicator } from 'react-native';
import { useMusicLibrary } from '@/features/library/hooks/use-music-library';
import { SourceRadio, type SourceRadioSelection } from '@/shared/components/SourceRadio';
import { ThemedHost } from '@/shared/components/ThemedHost';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { SETTINGS_STYLES } from '@/shared/settings-styles';

type MusicSourceSettingProps = {
  readonly selection?: SourceRadioSelection;
};

export function MusicSourceSetting({ selection }: MusicSourceSettingProps): ReactElement {
  const { state, requestAccess } = useMusicLibrary();
  const theme = useTheme();

  return (
    <ThemedView type="backgroundElement" style={SETTINGS_STYLES.card}>
      {selection ? (
        <SourceRadio label="Local music" {...selection} />
      ) : (
        <ThemedText type="smallBold">Local music</ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Musica reads the audio already on this device.
      </ThemedText>

      {state.status === 'idle' && (
        <ThemedHost matchContents style={SETTINGS_STYLES.action}>
          <Button variant="filled" onPress={requestAccess} label="Grant access" />
        </ThemedHost>
      )}

      {state.status === 'checking' && <ActivityIndicator color={theme.text} />}

      {state.status === 'denied' && (
        <ThemedText type="small" themeColor="textSecondary">
          Access denied. Enable audio permission in system settings to continue.
        </ThemedText>
      )}

      {state.status === 'error' && (
        <ThemedText type="small" themeColor="textSecondary">
          {state.message}
        </ThemedText>
      )}

      {(state.status === 'denied' || state.status === 'error') && (
        <ThemedHost matchContents style={SETTINGS_STYLES.action}>
          <Button variant="filled" onPress={requestAccess} label="Try again" />
        </ThemedHost>
      )}

      {state.status === 'ready' && (
        <ThemedText type="small" themeColor="textSecondary">
          Access granted. Choose Local music as your source to browse tracks.
        </ThemedText>
      )}
    </ThemedView>
  );
}
