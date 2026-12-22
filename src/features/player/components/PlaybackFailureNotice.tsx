import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PlaybackFailure } from '@/lib/playback-failure';
import { ThemedText } from '@/shared/components/ThemedText';
import { Spacing } from '@/shared/theme';

type PlaybackFailureNoticeProps = {
  readonly failure: PlaybackFailure;
  readonly onRetry: () => void;
};

const FAILURE_MESSAGE: Record<PlaybackFailure, string> = {
  unreachable: 'Can’t load this song. Check your connection.',
  unplayable: 'This song can’t be played.',
};

export function PlaybackFailureNotice({
  failure,
  onRetry,
}: PlaybackFailureNoticeProps): ReactElement {
  return (
    <View accessibilityLiveRegion="polite" style={styles.notice}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        {FAILURE_MESSAGE[failure]}
      </ThemedText>
      <Pressable accessibilityRole="button" hitSlop={Spacing.two} onPress={onRetry}>
        <ThemedText type="smallBold">Try again</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  message: {
    flex: 1,
  },
});
