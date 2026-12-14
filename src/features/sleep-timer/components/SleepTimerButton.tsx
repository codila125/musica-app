import { type MenuAction, MenuView } from '@expo/ui/community/menu';
import { SymbolView } from 'expo-symbols';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { SHUFFLE_BUTTON_SIZE } from '@/features/player/components/shuffle-button.types';
import { useSleepTimer } from '@/features/sleep-timer/hooks/use-sleep-timer';
import {
  describeSleepTimer,
  END_OF_TRACK_CHOICE,
  SLEEP_TIMER_MINUTES,
  sleepTimerFromChoice,
} from '@/features/sleep-timer/sleep-timer.service';
import { setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing } from '@/shared/theme';

const OFF_CHOICE = 'off';

const START_ACTIONS: readonly MenuAction[] = [
  ...SLEEP_TIMER_MINUTES.map((minutes) => ({ id: String(minutes), title: `${minutes} minutes` })),
  { id: END_OF_TRACK_CHOICE, title: 'End of track' },
];

const ACTIVE_ACTIONS: readonly MenuAction[] = [
  ...START_ACTIONS,
  { id: OFF_CHOICE, title: 'Turn off sleep timer', attributes: { destructive: true } },
];

export function SleepTimerButton(): ReactElement {
  const theme = useTheme();
  const { timer, nowMs } = useSleepTimer();
  const { countdown, label } = describeSleepTimer(timer, nowMs);
  const isActive = timer.kind !== 'off';

  function handlePressAction(event: { readonly nativeEvent: { readonly event: string } }): void {
    setSleepTimer(sleepTimerFromChoice(event.nativeEvent.event, Date.now()));
  }

  return (
    <MenuView
      actions={[...(isActive ? ACTIVE_ACTIONS : START_ACTIONS)]}
      onPressAction={handlePressAction}
      testID="sleep-timer-button"
    >
      <View accessibilityRole="button" accessibilityLabel={label} style={styles.trigger}>
        {countdown ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.countdown}>
            {countdown}
          </ThemedText>
        ) : null}
        <SymbolView
          name={{
            ios: isActive ? 'moon.zzz.fill' : 'moon.zzz',
            android: 'bedtime',
            web: 'bedtime',
          }}
          size={SHUFFLE_BUTTON_SIZE}
          style={styles.icon}
          tintColor={isActive ? theme.text : theme.textSecondary}
        />
      </View>
    </MenuView>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
    minHeight: SHUFFLE_BUTTON_SIZE,
  },
  countdown: {
    fontVariant: ['tabular-nums'],
  },
  icon: {
    width: SHUFFLE_BUTTON_SIZE,
    height: SHUFFLE_BUTTON_SIZE,
  },
});
