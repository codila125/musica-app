import { type ReactElement, useState } from 'react';
import { StyleSheet } from 'react-native';

import { useSleepTimer } from '@/features/sleep-timer/hooks/use-sleep-timer';
import { describeSleepTimer } from '@/features/sleep-timer/sleep-timer.service';
import { IconButton, TAP_SIZE } from '@/shared/components/IconButton';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { PressScale } from '@/shared/motion/PressScale';
import type { ThemeColor } from '@/shared/theme';

import { SleepTimerSheet } from './SleepTimerSheet';

type SleepTimerButtonProps = {
  /** Colour of the moon while no timer is set. */
  readonly color: ThemeColor;
  readonly glyphSize: number;
};

/** A moon that opens the timer; filled with the sun, and the minutes left, while one runs. */
export function SleepTimerButton({ color, glyphSize }: SleepTimerButtonProps): ReactElement {
  const { timer, nowMs } = useSleepTimer();
  const [isOpen, setIsOpen] = useState(false);
  const { countdown, label } = describeSleepTimer(timer, nowMs);
  const isActive = timer.kind !== 'off';
  const handleOpen = (): void => setIsOpen(true);
  return (
    <>
      {countdown === null ? (
        <IconButton
          testID="sleep-timer-button"
          glyph="bedtime"
          label={label}
          glyphSize={glyphSize}
          color={isActive ? 'onSun' : color}
          material={isActive ? 'play' : undefined}
          onPress={handleOpen}
        />
      ) : (
        <PressScale testID="sleep-timer-button" accessibilityLabel={label} onPress={handleOpen}>
          <Surface material="play" style={styles.countdown}>
            <ThemedText type="smallBold" themeColor="onSun" style={styles.minutes}>
              {countdown}
            </ThemedText>
          </Surface>
        </PressScale>
      )}
      <SleepTimerSheet timer={timer} isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  countdown: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TAP_SIZE / 2,
  },
  minutes: {
    fontWeight: 700,
    fontVariant: ['tabular-nums'],
  },
});
