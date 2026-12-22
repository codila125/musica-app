import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { type ReactElement, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Picture } from '@/shared/components/Picture';

import { RecordHorizon } from '@/shared/components/RecordHorizon';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { useDock } from '@/shared/layout/dock';
import { type RimPoint, rimPointAt, rimRadius } from '@/shared/layout/horizon';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { RAIL_PEAK } from '@/shared/layout/window-layout';
import { useMaterials } from '@/shared/materials/use-materials';
import { OVERSHOOT, REDUCED_FADE_MS } from '@/shared/motion/motion';
import { PressScale } from '@/shared/motion/PressScale';

import { NavIcon } from './NavIcon';
import { bottomTabStep, railTabStep, tabRimPoint } from './nav-placement';
import { NAV_TABS } from './nav-tabs';
import { useTabRequest } from './use-tab-request';

const SUN_RADIUS = 15;
const RAIL_SUN_RADIUS = 17;
/** The sun stands this far proud of the rim, so slightly more than half shows. */
const SUN_LIFT = 2;
const TAB_WIDTH = 90;
/** From the rim down to the top of a tab's icon. */
const TAB_INSET = 15;
/** The side picture is 1920 long, 620 deep, and its rim peaks 46 from its edge. */
const RAIL_PICTURE = { length: 1920, depth: 620, rim: 46 } as const;

type HorizonNavProps = Pick<BottomTabBarProps, 'state' | 'emitter' | 'navigateToTab'>;

type RimNavProps = {
  readonly currentIndex: number;
  readonly onSelect: (index: number) => void;
};

/** The tabs, on the rim of the record: along the bottom of phones, down the left of wide screens. */
export function HorizonNav({ state, emitter, navigateToTab }: HorizonNavProps): ReactElement {
  const isPhone = useWindowLayout().windowClass === 'phone';
  const currentRoute = state.routes[state.index]?.name;
  const currentIndex = NAV_TABS.findIndex(({ route }) => route === currentRoute);
  const { shownIndex, request } = useTabRequest(currentIndex);

  const handleSelect = (index: number): void => {
    const route = state.routes.find(({ name }) => name === NAV_TABS[index]?.route);
    if (!route) return;
    const event = emitter.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });
    if (index !== shownIndex && !event.defaultPrevented) {
      request(index, () => navigateToTab(route.key));
    }
  };

  const Nav = isPhone ? BottomNav : RailNav;
  return <Nav currentIndex={shownIndex} onSelect={handleSelect} />;
}

function BottomNav({ currentIndex, onSelect }: RimNavProps): ReactElement {
  const { width } = useWindowDimensions();
  const dock = useDock();
  const theme = useTheme();
  const radius = rimRadius(width);
  const step = bottomTabStep(width, NAV_TABS.length);
  const pointAt = (index: number): RimPoint =>
    tabRimPoint({ index, tabCount: NAV_TABS.length, step, radius });
  const fadeHeight = dock.nav + dock.player + FADE_REACH;

  return (
    <View pointerEvents="box-none" style={[styles.bottom, { height: fadeHeight }]}>
      <LinearGradient
        pointerEvents="none"
        colors={[`${theme.background}00`, theme.background]}
        locations={[0, 0.5]}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="box-none" style={[styles.bottom, { height: dock.nav }]}>
        <NavSun
          angle={pointAt(currentIndex).angle}
          radius={radius}
          size={SUN_RADIUS}
          place={(point) => {
            'worklet';
            return { translateX: width / 2 + point.offset, translateY: point.drop };
          }}
        />
        <RecordHorizon width={width} top={0} height={dock.nav} />
        {NAV_TABS.map((tab, index) => {
          const point = pointAt(index);
          return (
            <NavButton
              key={tab.route}
              index={index}
              isCurrent={index === currentIndex}
              onSelect={onSelect}
              style={{
                left: width / 2 + point.offset - TAB_WIDTH / 2,
                top: point.drop + TAB_INSET,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

function RailNav({ currentIndex, onSelect }: RimNavProps): ReactElement {
  const { height } = useWindowDimensions();
  const materials = useMaterials();
  const radius = rimRadius(height);
  const step = railTabStep(height);
  const scale = height / RAIL_PICTURE.length;
  const pictureDepth = RAIL_PICTURE.depth * scale;
  /** From the rim to the middle of the picture, which it is turned about. */
  const pictureInset = pictureDepth / 2 - RAIL_PICTURE.rim * scale;
  const pointAt = (index: number): RimPoint =>
    tabRimPoint({ index, tabCount: NAV_TABS.length, step, radius });

  return (
    <View pointerEvents="box-none" style={styles.rail}>
      <NavSun
        angle={pointAt(currentIndex).angle}
        radius={radius}
        size={RAIL_SUN_RADIUS}
        place={(point) => {
          'worklet';
          return { translateX: RAIL_PEAK - point.drop, translateY: height / 2 + point.offset };
        }}
      />
      <View pointerEvents="none" style={[styles.railWindow, { width: RAIL_PEAK }]}>
        <View
          style={{
            position: 'absolute',
            left: RAIL_PEAK - radius * 2,
            top: height / 2 - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            overflow: 'hidden',
          }}
        >
          <Picture
            source={materials.rail}
            contentFit="fill"
            style={{
              position: 'absolute',
              left: radius * 2 - pictureInset - height / 2,
              top: radius - pictureDepth / 2,
              width: height,
              height: pictureDepth,
              transform: [{ rotate: '90deg' }],
            }}
          />
        </View>
      </View>
      {NAV_TABS.map((tab, index) => {
        const point = pointAt(index);
        return (
          <NavButton
            key={tab.route}
            index={index}
            isCurrent={index === currentIndex}
            onSelect={onSelect}
            style={{
              left: RAIL_PEAK - point.drop - TAB_WIDTH,
              top: height / 2 + point.offset - RAIL_TAB_RISE,
            }}
          />
        );
      })}
    </View>
  );
}

type NavSunProps = {
  readonly angle: number;
  readonly radius: number;
  readonly size: number;
  readonly place: (point: RimPoint) => { readonly translateX: number; readonly translateY: number };
};

/** Glides along the rim to the current tab, half hidden behind the record. */
function NavSun({ angle, radius, size, place }: NavSunProps): ReactElement {
  const isMotionReduced = useReducedMotion();
  const position = useSharedValue(angle);

  useEffect(() => {
    position.set(
      isMotionReduced
        ? withTiming(angle, { duration: REDUCED_FADE_MS })
        : withSpring(angle, OVERSHOOT),
    );
  }, [angle, isMotionReduced, position]);

  const gliding = useAnimatedStyle(() => {
    const { translateX, translateY } = place(rimPointAt(position.get(), radius));
    return { transform: [{ translateX }, { translateY }] };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.sun, gliding]}>
      <Surface
        material="sunSmall"
        style={{
          width: size * 2,
          height: size * 2,
          marginLeft: -size,
          marginTop: -size - SUN_LIFT,
          borderRadius: size,
        }}
      />
    </Animated.View>
  );
}

type NavButtonProps = {
  readonly index: number;
  readonly isCurrent: boolean;
  readonly onSelect: (index: number) => void;
  readonly style: ViewStyle;
};

function NavButton({ index, isCurrent, onSelect, style }: NavButtonProps): ReactElement | null {
  const theme = useTheme();
  const tab = NAV_TABS[index];
  if (!tab) return null;
  return (
    <PressScale
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      aria-selected={isCurrent}
      hitSlop={HIT_SLOP}
      onPress={() => onSelect(index)}
      style={[styles.button, style]}
    >
      <NavIcon tab={tab} isCurrent={isCurrent} />
      <ThemedText
        type="caption"
        themeColor={isCurrent ? 'onRecordSelected' : 'onRecord'}
        style={[styles.label, isCurrent && styles.currentLabel, { textShadowColor: theme.halo }]}
      >
        {tab.label}
      </ThemedText>
    </PressScale>
  );
}

const FADE_REACH = 40;
const HIT_SLOP = 6;
/** Centres a rail tab's icon and label on its point of the rim. */
const RAIL_TAB_RISE = 24;

const styles = StyleSheet.create({
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  rail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: RAIL_PEAK + RAIL_SUN_RADIUS + SUN_LIFT,
  },
  railWindow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  sun: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  button: {
    position: 'absolute',
    width: TAB_WIDTH,
    alignItems: 'center',
    gap: 3,
  },
  label: {
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  currentLabel: {
    fontWeight: 700,
  },
});
