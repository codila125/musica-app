import { Button, Host } from '@expo/ui';
import { ActivityIndicator } from 'react-native';
import { SourceRadio, type SourceRadioSelection } from '@/shared/components/SourceRadio';
import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { useTheme } from '@/shared/hooks/use-theme';
import { SETTINGS_STYLES } from '@/shared/settings-styles';

import { useMusicLibrary } from '../hooks/use-music-library';

type MusicSourceSettingProps = {
  readonly selection?: SourceRadioSelection;
};

export function MusicSourceSetting({ selection }: MusicSourceSettingProps) {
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
        <Host matchContents style={SETTINGS_STYLES.action}>
          <Button variant="filled" onPress={requestAccess} label="Grant access" />
        </Host>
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
        <Host matchContents style={SETTINGS_STYLES.action}>
          <Button variant="filled" onPress={requestAccess} label="Try again" />
        </Host>
      )}

      {state.status === 'ready' && (
        <ThemedText type="small" themeColor="textSecondary">
          Access granted. Choose Local music as your source to browse tracks.
        </ThemedText>
      )}
    </ThemedView>
  );
}
