import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { arrive, REDUCED_FADE_MS, travel } from '@/shared/motion/motion';
import { PAGE_MARGIN } from '@/shared/theme';

import { type SheetAnchor, sheetCardPosition } from './sheet-position';

const OPEN_MS = 520;
const CLOSE_MS = 300;
/** Dragging the handle further than this lets go of the sheet. */
const DISMISS_DISTANCE = 90;

type SheetProps = {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
  /** Said by screen readers when the sheet opens. */
  readonly label: string;
  /** Where it was opened from; on wide screens it appears beside this point. */
  readonly anchor?: SheetAnchor;
  /** False for a question that has to be answered. */
  readonly isDismissible?: boolean;
};

/**
 * Menus, choices and questions. Slides up from the bottom of a phone; on wide
 * screens it is a card beside what opened it, or centred without an anchor.
 */
export function Sheet({
  isOpen,
  onClose,
  children,
  label,
  anchor,
  isDismissible = true,
}: SheetProps): ReactElement | null {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCard = useWindowLayout().windowClass !== 'phone';
  const isMotionReduced = useReducedMotion();
  const [isMounted, setIsMounted] = useState(isOpen);
  const [cardHeight, setCardHeight] = useState(0);
  const openness = useSharedValue(0);
  const drag = useSharedValue(0);

  if (isOpen && !isMounted) setIsMounted(true);

  useEffect(() => {
    if (isOpen) {
      drag.set(0);
      openness.set(
        withTiming(1, isMotionReduced ? { duration: REDUCED_FADE_MS } : arrive(OPEN_MS)),
      );
      return;
    }
    openness.set(
      withTiming(0, travel(isMotionReduced ? REDUCED_FADE_MS : CLOSE_MS), (isFinished) => {
        'worklet';
        if (isFinished) scheduleOnRN(setIsMounted, false);
      }),
    );
  }, [drag, isMotionReduced, isOpen, openness]);

  const [handle] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 4,
      onPanResponderMove: (_event, gesture) => drag.set(Math.max(0, gesture.dy)),
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy > DISMISS_DISTANCE || gesture.vy > 1) onCloseLatest.current();
        else drag.set(withTiming(0, arrive(CLOSE_MS)));
      },
    }),
  );
  const [onCloseLatest] = useState(() => ({ current: onClose }));
  useEffect(() => {
    onCloseLatest.current = onClose;
  }, [onClose, onCloseLatest]);

  const shade = useAnimatedStyle(() => ({ opacity: openness.get() }));
  const slide = useAnimatedStyle(() => ({
    opacity: isMotionReduced || isCard ? openness.get() : 1,
    transform: [
      {
        translateY: isMotionReduced
          ? drag.get()
          : (1 - openness.get()) * (isCard ? CARD_RISE : height) + drag.get(),
      },
    ],
  }));

  if (!isMounted) return null;
  const dismiss = isDismissible ? onClose : undefined;
  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <Animated.View style={[styles.fill, shade]}>
        <Pressable
          accessibilityLabel="Close"
          accessible={isDismissible}
          onPress={dismiss}
          style={[styles.fill, { backgroundColor: theme.backdrop }]}
        />
      </Animated.View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        pointerEvents="box-none"
        style={isCard ? styles.cardArea : styles.sheetArea}
      >
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={label}
          onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}
          style={[
            isCard ? styles.card : styles.sheet,
            { maxHeight: height - insets.top - PAGE_MARGIN * 2 },
            isCard && anchor
              ? sheetCardPosition({ anchor, window: { width, height }, cardHeight })
              : null,
            slide,
          ]}
        >
          <Surface
            material="surface"
            style={[
              isCard ? styles.cardSurface : styles.sheetSurface,
              { paddingBottom: isCard ? PAGE_MARGIN : insets.bottom + PAGE_MARGIN },
            ]}
          >
            {isCard ? null : (
              <View style={styles.handleArea} {...(isDismissible ? handle.panHandlers : {})}>
                <Surface material="muted" style={styles.handle} />
              </View>
            )}
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              {children}
            </ScrollView>
          </Surface>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const CARD_RISE = 16;

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
  sheetArea: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  cardArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    alignSelf: 'stretch',
  },
  card: {
    width: '90%',
    maxWidth: 440,
  },
  sheetSurface: {
    flexShrink: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  cardSurface: {
    flexShrink: 1,
    paddingTop: PAGE_MARGIN,
    borderRadius: 26,
  },
  handleArea: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 18,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
  },
  content: {
    paddingHorizontal: PAGE_MARGIN,
  },
});
