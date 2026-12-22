import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  END_OF_TRACK_CHOICE,
  SLEEP_TIMER_MINUTES,
  SLEEP_TIMER_OFF,
  type SleepTimer,
} from '@/features/sleep-timer/sleep-timer.service';
import { setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';
import { Button } from '@/shared/components/Button';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { PressScale } from '@/shared/motion/PressScale';
import { Sheet } from '@/shared/overlays/Sheet';

import { choiceBehind, startSleepTimer } from './sleep-timer-choice';

type SleepTimerSheetProps = {
  readonly timer: SleepTimer;
  readonly isOpen: boolean;
  readonly onClose: () => void;
};

export function SleepTimerSheet({ timer, isOpen, onClose }: SleepTimerSheetProps): ReactElement {
  const selected = choiceBehind(timer);
  const handleChoose = (choice: string): void => {
    startSleepTimer(choice);
    onClose();
  };
  const handleTurnOff = (): void => {
    setSleepTimer(SLEEP_TIMER_OFF);
    onClose();
  };
  return (
    <Sheet isOpen={isOpen} onClose={onClose} label="Sleep timer">
      <ThemedText type="sheetTitle" accessibilityRole="header">
        Sleep timer
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.message}>
        Music stops when the timer ends.
      </ThemedText>
      <View style={styles.tiles}>
        {SLEEP_TIMER_MINUTES.map((minutes) => (
          <MinutesTile
            key={minutes}
            minutes={minutes}
            isSelected={selected === String(minutes)}
            onPress={() => handleChoose(String(minutes))}
          />
        ))}
      </View>
      <Button
        label="End of track"
        glyph="music-note"
        size="large"
        variant={selected === END_OF_TRACK_CHOICE ? 'primary' : 'quiet'}
        onPress={() => handleChoose(END_OF_TRACK_CHOICE)}
        style={styles.endOfTrack}
      />
      {timer.kind === 'off' ? null : (
        <Button
          label="Turn off timer"
          size="large"
          variant="dangerQuiet"
          onPress={handleTurnOff}
          style={styles.turnOff}
        />
      )}
    </Sheet>
  );
}

type MinutesTileProps = {
  readonly minutes: number;
  readonly isSelected: boolean;
  readonly onPress: () => void;
};

function MinutesTile({ minutes, isSelected, onPress }: MinutesTileProps): ReactElement {
  const color = isSelected ? 'onAccent' : 'text';
  return (
    <PressScale
      accessibilityLabel={`${minutes} minutes`}
      aria-selected={isSelected}
      onPress={onPress}
      style={styles.share}
    >
      <Surface material={isSelected ? 'primary' : 'raised'} style={styles.tile}>
        <ThemedText type="songTitle" themeColor={color}>
          {minutes}
        </ThemedText>
        <ThemedText type="small" themeColor={color}>
          min
        </ThemedText>
      </Surface>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  message: {
    marginTop: 2,
    marginBottom: 16,
    fontSize: 14,
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
  },
  share: {
    flex: 1,
  },
  tile: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 11,
    borderRadius: 18,
  },
  endOfTrack: {
    marginTop: 12,
  },
  turnOff: {
    marginTop: 6,
  },
});
