import { type ReactElement, useEffect } from 'react';
import { StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CaughtError } from '@/features/crash-report/crash-report.types';
import { useErrorReportSharing } from '@/features/crash-report/hooks/use-error-report-sharing';
import { hideNativeSplash } from '@/lib/splash-screen';
import { Button } from '@/shared/components/Button';
import { Eclipse } from '@/shared/components/Eclipse';
import { GrainedText } from '@/shared/components/GrainedText';
import { Page } from '@/shared/components/Page';
import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { ThemedText } from '@/shared/components/ThemedText';
import { usePalette } from '@/shared/hooks/use-theme';
import { useWindowLayout } from '@/shared/layout/use-window-layout';

type ErrorScreenProps = {
  readonly caught: CaughtError;
  readonly onPressTryAgain: () => void;
};

const TITLE = 'Something went wrong';
const RECORD = { mostHeight: 200, share: 0.25 } as const;
const SHORT_WINDOW_HEIGHT = 800;
/** How big the eclipse is, and how much of it the record hides. */
const ECLIPSE = { size: 190, hidden: 45 } as const;
const SHORT_ECLIPSE = { size: 128, hidden: 62 } as const;
const WIDE_ECLIPSE_SIZE = 260;

/** Shown in place of the whole app, so it can count on nothing the shell provides. */
export function ErrorScreen({ caught, onPressTryAgain }: ErrorScreenProps): ReactElement {
  const { top } = useSafeAreaInsets();
  const { scheme } = usePalette();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const { state, share } = useErrorReportSharing(caught);

  // An error while starting would otherwise leave the splash up for good.
  useEffect(() => hideNativeSplash({ fadeMs: 0 }), []);

  const align = isPhone ? styles.centredText : undefined;
  const words = (
    <View style={isPhone ? { paddingTop: top + 76, paddingHorizontal: 24 } : styles.beside}>
      <GrainedText
        type="headline"
        accessibilityRole="header"
        style={[styles.title, align]}
        containerStyle={isPhone ? styles.centredTitle : styles.titleBox}
      >
        {TITLE}
      </GrainedText>
      <ThemedText type="lead" themeColor="textSecondary" style={[styles.message, align]}>
        Musica hit an unexpected error. Try again, or share a report so it can be fixed.
      </ThemedText>
      <View style={styles.actions}>
        <Button label="Try again" variant="primary" size="large" onPress={onPressTryAgain} />
        <Button
          label="Share error report"
          size="large"
          glyph="share"
          isBusy={state.status === 'sharing'}
          onPress={share}
        />
      </View>
      {state.status === 'failed' ? (
        <ThemedText themeColor="danger" accessibilityRole="alert" style={[styles.problem, align]}>
          Couldn't open an app to share the report.
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <Page backdrop={isPhone ? <CrashPicture /> : undefined}>
        {isPhone ? (
          words
        ) : (
          <View style={styles.sideBySide}>
            {words}
            <Eclipse size={WIDE_ECLIPSE_SIZE} />
          </View>
        )}
      </Page>
    </>
  );
}

function CrashPicture(): ReactElement {
  const { width, height } = useWindowDimensions();
  const rimHeight = Math.min(RECORD.mostHeight, height * RECORD.share);
  const { size, hidden } = height < SHORT_WINDOW_HEIGHT ? SHORT_ECLIPSE : ECLIPSE;
  return (
    <>
      <View style={[styles.eclipse, { bottom: rimHeight - hidden }]}>
        <Eclipse size={size} />
      </View>
      <View style={[styles.record, { height: rimHeight }]}>
        <RecordHorizon width={width} top={0} height={rimHeight} isFaded />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.6,
  },
  /** Narrow enough that the last word never stands alone. */
  titleBox: {
    maxWidth: 280,
  },
  centredTitle: {
    maxWidth: 280,
    alignSelf: 'center',
  },
  centredText: {
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
  },
  actions: {
    alignSelf: 'stretch',
    marginTop: 24,
    gap: 10,
  },
  problem: {
    marginTop: 12,
  },
  sideBySide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 48,
  },
  beside: {
    width: 340,
    flexShrink: 1,
  },
  eclipse: {
    position: 'absolute',
    alignSelf: 'center',
  },
  record: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
