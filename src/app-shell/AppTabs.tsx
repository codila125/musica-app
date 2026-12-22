import { type BottomTabNavigationOptions, Tabs } from 'expo-router/js-tabs';
import type { ReactElement } from 'react';
import { HorizonNav } from './HorizonNav';
import { NAV_TABS } from './nav-tabs';
import { SeenScreen } from './SeenScreen';

const PAGE_FADE_MS = 240;
const PAGE_LIFT = 14;

/** The page fades in while rising into place. */
const liftIn: NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']> = ({
  current,
}) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [
      {
        translateY: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [PAGE_LIFT, 0, PAGE_LIFT],
        }),
      },
    ],
  },
});

export function AppTabs(): ReactElement {
  return (
    <Tabs
      tabBar={({ state, emitter, navigateToTab }) => (
        <HorizonNav state={state} emitter={emitter} navigateToTab={navigateToTab} />
      )}
      screenLayout={SeenScreen}
      screenOptions={{
        headerShown: false,
        sceneStyleInterpolator: liftIn,
        transitionSpec: { animation: 'timing', config: { duration: PAGE_FADE_MS } },
      }}
    >
      {NAV_TABS.map(({ route, label }) => (
        <Tabs.Screen key={route} name={route} options={{ title: label }} />
      ))}
    </Tabs>
  );
}
