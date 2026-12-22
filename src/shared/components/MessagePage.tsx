import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { Rise } from '@/shared/motion/Rise';

import { Button } from './Button';
import { Eclipse } from './Eclipse';
import { GrainedText } from './GrainedText';
import { Page } from './Page';
import { Surface } from './Surface';
import { ThemedText } from './ThemedText';

type MessagePageProps = {
  readonly title: string;
  readonly message: string;
  /** `beginning` shows a rising sun; `failure` shows it eclipsed. */
  readonly mood: 'beginning' | 'failure';
  readonly action?: { readonly label: string; readonly onPress: () => void };
  /** Sits over the top of the page, such as a back arrow. */
  readonly header?: ReactNode;
};

const SUN_RISE_MS = 1300;
const SHORT_WINDOW_HEIGHT = 800;
/** How much of the rising sun shows above the nav, as a share of its size. */
const SUN_SHOWN_RATIO = 0.62;

/** A whole page with one short message, such as nothing saved yet or a library that can't load. */
export function MessagePage({
  title,
  message,
  mood,
  action,
  header,
}: MessagePageProps): ReactElement {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const dock = useDock();
  const isPhone = useWindowLayout().windowClass === 'phone';
  const isShort = height < SHORT_WINDOW_HEIGHT;
  const dockHeight = dock.nav + dock.player;

  const words = (
    <View style={isPhone ? [styles.centred, { paddingTop: insets.top + 60 }] : styles.beside}>
      <GrainedText
        type={isPhone && isShort ? 'message' : 'headline'}
        accessibilityRole="header"
        // Never leaves one word alone on the last line.
        textBreakStrategy="balanced"
        style={isPhone ? styles.centredText : undefined}
      >
        {title}
      </GrainedText>
      <ThemedText
        type="lead"
        themeColor="textSecondary"
        textBreakStrategy="balanced"
        style={[styles.message, isPhone && styles.centredText]}
      >
        {message}
      </ThemedText>
      {action ? (
        <Button
          label={action.label}
          variant="primary"
          onPress={action.onPress}
          style={styles.action}
        />
      ) : null}
    </View>
  );

  if (!isPhone) {
    return (
      <Page>
        <View style={styles.sideBySide}>
          {words}
          {mood === 'failure' ? <Eclipse size={260} /> : <RisingSun size={320} />}
        </View>
        <View style={styles.header}>{header}</View>
      </Page>
    );
  }
  const sunSize = Math.min(width * (dock.player > 0 ? 1.2 : 0.82), height * 0.56);
  return (
    <Page
      backdrop={
        mood === 'failure' ? (
          <View style={[styles.eclipse, { bottom: dockHeight + (isShort ? 24 : 56) }]}>
            <Eclipse size={isShort ? 190 : 250} />
          </View>
        ) : (
          <View
            style={[
              styles.sun,
              {
                left: (width - sunSize) / 2,
                bottom: dock.nav - sunSize * (1 - SUN_SHOWN_RATIO),
              },
            ]}
          >
            <RisingSun size={sunSize} />
          </View>
        )
      }
    >
      {words}
      <View style={styles.header}>{header}</View>
    </Page>
  );
}

function RisingSun({ size }: { readonly size: number }): ReactElement {
  return (
    <Rise duration={SUN_RISE_MS} distance={size / 2}>
      <Surface material="sun" style={{ width: size, height: size, borderRadius: size / 2 }} />
    </Rise>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  centred: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  centredText: {
    textAlign: 'center',
  },
  sideBySide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 48,
    paddingHorizontal: 32,
  },
  beside: {
    flexShrink: 1,
    maxWidth: 380,
    alignItems: 'flex-start',
  },
  message: {
    marginTop: 14,
    maxWidth: 330,
  },
  action: {
    marginTop: 24,
  },
  eclipse: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  sun: {
    position: 'absolute',
  },
});
