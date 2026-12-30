import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

import { AboutCard } from '@/features/app-update/components/AboutCard';
import { Page } from '@/shared/components/Page';
import { TitleHeader } from '@/shared/components/PageHeader';
import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

import { AppearanceCard } from './components/AppearanceCard';
import { MusicSourceCard } from './components/MusicSourceCard';
import { PlaybackCard } from './components/PlaybackCard';
import { PrivacyCard } from './components/PrivacyCard';
import { ScrolledTitle } from './components/ScrolledTitle';
import { StorageCard } from './components/StorageCard';

const TITLE = 'Settings';
const SECTION_GAP = 24;

export function SettingsPage({ isFocused }: { readonly isFocused: boolean }): ReactElement {
  const dock = useDock();
  const hasTwoColumns = useWindowLayout().windowClass === 'large';
  const scrollOffset = useSharedValue(0);
  const handleScroll = useAnimatedScrollHandler((event) => {
    scrollOffset.set(event.contentOffset.y);
  });

  return (
    <Page>
      <Animated.ScrollView
        testID="settings-scroll-view"
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: dock.nav + dock.player + 16 }}
      >
        <TitleHeader title={TITLE} />
        <View style={[styles.sections, hasTwoColumns && styles.sideBySide]}>
          <View style={[styles.column, hasTwoColumns && styles.half]}>
            <AppearanceCard />
            <MusicSourceCard isFocused={isFocused} />
          </View>
          <View style={[styles.column, hasTwoColumns && styles.half]}>
            <PlaybackCard />
            <StorageCard />
            <PrivacyCard />
            <AboutCard />
          </View>
        </View>
      </Animated.ScrollView>
      <ScrolledTitle title={TITLE} scrollOffset={scrollOffset} />
    </Page>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: SECTION_GAP,
    paddingHorizontal: PAGE_MARGIN,
  },
  sideBySide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: PAGE_MARGIN * 2,
    maxWidth: 1060,
  },
  column: {
    gap: SECTION_GAP,
  },
  half: {
    flex: 1,
  },
});
