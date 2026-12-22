import { describe, expect, it } from 'bun:test';

import { SPLASH_THEME, setSplashStatusBar } from './with-splash-status-bar';

const PARENT = 'Theme.SplashScreen';

describe('setSplashStatusBar', () => {
  it('lets the splash pick dark icons for a light background', () => {
    // Given the styles Expo generates
    const styles = {
      resources: { style: [{ $: { name: SPLASH_THEME, parent: PARENT }, item: [] }] },
    };

    // When the status bar is set
    const { resources } = setSplashStatusBar(styles);

    // Then the splash asks the phone's light or dark mode
    expect(resources.style?.[0]?.item).toEqual([
      { $: { name: 'android:windowLightStatusBar' }, _: '@bool/is_splash_light' },
    ]);
  });
});
