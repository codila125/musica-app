import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { describeUpdate, useAppUpdate } from '@/features/app-update/hooks/use-app-update';
import { Button } from '@/shared/components/Button';
import { SettingsCard, SettingsRow } from '@/shared/components/SettingsCard';

function UpdateButton({ state, check, restart, download }: ReturnType<typeof useAppUpdate>) {
  switch (state.status) {
    case 'ready':
      return <Button variant="primary" label="Restart" onPress={restart} />;
    case 'available':
      return <Button variant="primary" label="Download" onPress={download} />;
    default: {
      const isBusy = state.status === 'checking';
      return (
        <Button
          label={isBusy ? 'Checking…' : 'Check for updates'}
          isBusy={isBusy}
          onPress={check}
        />
      );
    }
  }
}

export function AboutCard(): ReactElement {
  const update = useAppUpdate();
  return (
    <SettingsCard label="About">
      <View style={styles.version}>
        <SettingsRow
          title={`Version ${update.installedVersion ?? 'unknown'}`}
          detail={describeUpdate(update.state)}
        />
        <UpdateButton {...update} />
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  // The button has a line of its own, so large text leaves room for the words.
  version: {
    paddingBottom: 12,
  },
});
