import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HintRow } from '@/components/hint-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { SourceDropdown } from '@/features/library/components/SourceDropdown';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import type { SourceTracksState } from '@/features/library/library.types';
import { SOURCE_LABEL } from '@/features/library/source.service';

function SourceTracks({
  state,
  sourceName,
}: {
  readonly state: SourceTracksState;
  readonly sourceName: string;
}) {
  if (state.status === 'loading' || state.status === 'idle') {
    return <ActivityIndicator />;
  }
  if (state.status === 'unsupported') {
    return <ThemedText type="small">Track browsing for {sourceName} is coming soon</ThemedText>;
  }
  if (state.tracks.length === 0) {
    return <ThemedText type="small">No tracks found</ThemedText>;
  }
  return (
    <FlatList
      style={styles.list}
      data={state.tracks}
      keyExtractor={(track) => track.id}
      renderItem={({ item }) => (
        <ThemedView type="backgroundElement" style={styles.row}>
          <ThemedText type="smallBold">{item.title}</ThemedText>
        </ThemedView>
      )}
    />
  );
}

export default function HomeScreen() {
  const { available, activeSource, tracks, selectSource } = useMusicSource();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {activeSource === null ? (
          <ThemedView type="backgroundElement" style={styles.hintBox}>
            <HintRow
              title="No music source"
              hint={<ThemedText type="small">Set one up in Settings</ThemedText>}
            />
          </ThemedView>
        ) : (
          <>
            <SourceDropdown
              activeSource={activeSource}
              available={available}
              onSelect={selectSource}
            />
            <SourceTracks state={tracks} sourceName={SOURCE_LABEL[activeSource]} />
          </>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  hintBox: {
    marginTop: Spacing.four,
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
  list: {
    alignSelf: 'stretch',
  },
  row: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    marginBottom: Spacing.two,
  },
});
