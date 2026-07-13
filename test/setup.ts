/**
 * Test harness setup, preloaded by bun test (see bunfig.toml).
 *
 * bun's transpiler cannot parse react-native's Flow-typed entrypoint, so we
 * alias `react-native` to `react-native-web` (plain JS) at load time. Runtime
 * `onResolve` plugins do not fire under `bun test`, but `onLoad` does — so we
 * intercept the resolved react-native/index.js and re-export its web twin.
 * happy-dom gives react-native-web a DOM to render into.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { plugin } from "bun";

GlobalRegistrator.register();

plugin({
  name: "react-native-web-alias",
  setup(build) {
    build.onLoad({ filter: /react-native\/index\.js$/ }, () => ({
      contents:
        "export * from 'react-native-web';\nexport { default } from 'react-native-web';",
      loader: "js",
    }));
    // Global CSS side-effect imports have no meaning in the test DOM.
    build.onLoad({ filter: /\.css$/ }, () => ({ contents: "", loader: "js" }));
    // safe-area-context pulls in Flow-typed RN internals bun can't parse.
    // Stub it with passthrough views + zero insets (its usual test mock).
    build.onLoad(
      { filter: /react-native-safe-area-context\/lib\/.*index\.js$/ },
      () => ({
        contents: `
          import React from 'react';
          import { View } from 'react-native-web';
          const insets = { top: 0, bottom: 0, left: 0, right: 0 };
          const frame = { x: 0, y: 0, width: 0, height: 0 };
          const passthrough = (props) => React.createElement(View, props);
          export const SafeAreaView = passthrough;
          export const SafeAreaProvider = passthrough;
          export const SafeAreaInsetsContext = React.createContext(insets);
          export const SafeAreaFrameContext = React.createContext(frame);
          export const useSafeAreaInsets = () => insets;
          export const useSafeAreaFrame = () => frame;
          export const initialWindowMetrics = { insets, frame };
        `,
        loader: "js",
      }),
    );
  },
});
