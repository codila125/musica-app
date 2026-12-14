import { type ReactElement, useState } from 'react';
import { Pressable } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';

import { REMOTE_SOURCE_STYLES } from './remote-source.styles';

type RemoteConnectionDetailsProps = {
  readonly name: string;
  readonly serverUrl: string;
  readonly onDisconnect: () => Promise<void>;
};

export function RemoteConnectionDetails({
  name,
  serverUrl,
  onDisconnect,
}: RemoteConnectionDetailsProps): ReactElement {
  const theme = useTheme();
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    setDisconnectError(null);
    try {
      await onDisconnect();
    } catch (error) {
      console.warn(`Failed to disconnect from ${name}`, error);
      setDisconnectError('Could not disconnect. Try again.');
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        Connected to {serverUrl}
      </ThemedText>
      {disconnectError ? (
        <ThemedText type="small" themeColor="textSecondary">
          {disconnectError}
        </ThemedText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={isDisconnecting}
        onPress={handleDisconnect}
        style={[REMOTE_SOURCE_STYLES.button, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">
          {isDisconnecting ? 'Disconnecting…' : 'Disconnect'}
        </ThemedText>
      </Pressable>
    </>
  );
}
