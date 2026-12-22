/**
 * Test harness setup, preloaded by bun test (see bunfig.toml).
 *
 * bun's transpiler cannot parse react-native's Flow-typed entrypoint, so we
 * alias `react-native` to `react-native-web` (plain JS) at load time. Runtime
 * `onResolve` plugins do not fire under `bun test`, but `onLoad` does — so we
 * intercept the resolved react-native/index.js and re-export its web twin.
 * happy-dom gives react-native-web a DOM to render into.
 */

import { afterEach } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { plugin } from 'bun';

GlobalRegistrator.register();

// Metro defines __DEV__ and Expo SDK 58 reads it at import time. False keeps
// Expo's Metro dev client (fast refresh, HMR socket) out of the test DOM.
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

// RTL's auto-cleanup only fires when it detects the test runner's afterEach;
// it doesn't under bun test, so unmount trees ourselves to keep the shared
// happy-dom body pristine between tests (and across files). Import RTL here at
// preload (after register() so it binds to the document) rather than inside a
// hook — importing it mid-test throws, since RTL registers its own hooks.
const { cleanup } = await import('@testing-library/react');
afterEach(cleanup);

plugin({
  name: 'react-native-web-alias',
  setup(build) {
    build.onLoad({ filter: /react-native\/index\.js$/ }, () => ({
      contents: "export * from 'react-native-web';\nexport { default } from 'react-native-web';",
      loader: 'js',
    }));
    // Global CSS side-effect imports have no meaning in the test DOM.
    build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
    build.onLoad({ filter: /expo-network\/build\/Network\.js$/ }, () => ({
      contents: `export const NetworkStateType = { WIFI: 'WIFI', ETHERNET: 'ETHERNET' }; export function useNetworkState() { return { type: 'WIFI', isConnected: true }; }`,
      loader: 'js',
    }));
    // expo-observe reports to EAS from native code. Stub the surface our
    // lib/usage-monitoring wrapper uses so tests can spy on what it is told.
    build.onLoad({ filter: /expo-observe\/build\/index\.js$/ }, () => ({
      contents: `
          export const Observe = {
            configure() {},
            async setConsent() {},
            reportError() {},
          };
          export const ObserveRoot = { wrap: (Component) => Component };
        `,
      loader: 'js',
    }));
    // expo itself loads native code. Stub the one thing we use of it, for our own
    // module in `modules/`, as a phone without that module.
    build.onLoad({ filter: /node_modules\/expo\/(src|build)\/Expo\.(ts|js)$/ }, () => ({
      contents: 'export function requireOptionalNativeModule() { return null; }',
      loader: 'js',
    }));
    // expo-media-library is a native module with no meaning in the test DOM.
    // Stub the surface our lib/media-library wrapper uses: permission checks
    // resolve to not-granted and queries return no assets.
    build.onLoad({ filter: /expo-media-library\/(src|build)\/index\.(ts|js)$/ }, () => ({
      contents: `
          export class Asset {
            constructor(id) { this.id = id; }
            async getInfo() { return { uri: '', filename: '', duration: null, mediaType: 'audio' }; }
          }
          export const AssetField = { MEDIA_TYPE: 'mediaType', DURATION: 'duration' };
          export const MediaType = { AUDIO: 'audio' };
          export class Query {
            eq() { return this; }
            gte() { return this; }
            async exe() { return []; }
            async exeForMetadata() { return []; }
          }
          export async function getPermissionsAsync() { return { granted: false }; }
          export async function requestPermissionsAsync() { return { granted: false }; }
        `,
      loader: 'js',
    }));
    // expo-secure-store is a native keychain module with no test-DOM meaning.
    // Stub it as empty storage so the Jellyfin hook starts disconnected.
    build.onLoad({ filter: /expo-secure-store\/build\/SecureStore\.js$/ }, () => ({
      contents: `
          export function getItem() { return null; }
          export function setItem() {}
          export async function getItemAsync() { return null; }
          export async function setItemAsync() {}
          export async function deleteItemAsync() {}
        `,
      loader: 'js',
    }));
    // expo-crypto is a native module. Stub the MD5 + random surface the
    // Subsonic adapter uses so the Settings screen renders in the test DOM.
    build.onLoad({ filter: /expo-crypto\/build\/Crypto\.js$/ }, () => ({
      contents: `
          export const CryptoDigestAlgorithm = { MD5: 'MD5' };
          export function randomUUID() { return '00000000-0000-0000-0000-000000000000'; }
          export function getRandomBytes(count) { return new Uint8Array(count); }
          export async function digestStringAsync() { return '0'.repeat(32); }
        `,
      loader: 'js',
    }));
    // expo-linear-gradient falls back to a shim view that warns on web; render a plain view.
    build.onLoad(
      { filter: /expo-linear-gradient\/(src|build)\/LinearGradient\.(tsx|js)$/ },
      () => ({
        contents: `
          import React from 'react';
          import { View } from 'react-native-web';
          export const LinearGradient = (props) => React.createElement(View, props);
        `,
        loader: 'js',
      }),
    );
    // Metro turns a required picture into an asset number.
    build.onLoad({ filter: /assets\/images\/.*\.(png|webp)$/ }, () => ({
      contents: 'module.exports = 1;',
      loader: 'js',
    }));
    // Reanimated's worklets need its Babel plugin, which bun doesn't run. Animations
    // jump straight to their end here, so tests see the settled screen.
    build.onLoad({ filter: /react-native-reanimated\/(src|lib)\/.*index\.(ts|js)$/ }, () => ({
      contents: `
          import React from 'react';
          import { View, Text, ScrollView, FlatList, Image } from 'react-native-web';
          const settle = (toValue, config, callback) => {
            const done = typeof config === 'function' ? config : callback;
            done?.(true);
            return toValue;
          };
          export const withTiming = settle;
          export const withSpring = settle;
          export const withDelay = (_delay, value) => value;
          export const withSequence = (...values) => values.at(-1);
          export const withRepeat = (value) => value;
          export const cancelAnimation = () => {};
          export const makeMutable = (initial) => {
            const mutable = {
              value: initial,
              get: () => mutable.value,
              set: (next) => {
                mutable.value = typeof next === 'function' ? next(mutable.value) : next;
              },
            };
            return mutable;
          };
          export const useSharedValue = (initial) => React.useState(() => makeMutable(initial))[0];
          export const useDerivedValue = (compute) => {
            const derived = { get: compute };
            Object.defineProperty(derived, 'value', { get: compute });
            return derived;
          };
          export const useAnimatedStyle = (compute) => compute();
          export const useAnimatedProps = (compute) => compute();
          export const useAnimatedReaction = () => {};
          export const useAnimatedRef = () => React.useRef(null);
          export const scrollTo = () => {};
          export const useAnimatedScrollHandler = () => () => {};
          export const useFrameCallback = () => ({ setActive() {}, isActive: false });
          export const useReducedMotion = () => false;
          export const interpolate = (value, input, output) => {
            const last = input.length - 1;
            if (value <= input[0]) return output[0];
            if (value >= input[last]) return output[last];
            const index = input.findIndex((stop) => stop >= value);
            const share = (value - input[index - 1]) / (input[index] - input[index - 1]);
            return output[index - 1] + share * (output[index] - output[index - 1]);
          };
          export const interpolateColor = (value, input, output) =>
            value >= input.at(-1) ? output.at(-1) : output[0];
          export const Extrapolation = { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' };
          const curve = (value) => value;
          export const Easing = {
            linear: curve, ease: curve, quad: curve, cubic: curve,
            bezier: () => curve, in: () => curve, out: () => curve, inOut: () => curve,
          };
          export const createAnimatedComponent = (Component) => Component;
          export default { View, Text, ScrollView, FlatList, Image, createAnimatedComponent };
        `,
      loader: 'js',
    }));
    build.onLoad({ filter: /react-native-worklets\/(src|lib)\/.*index\.(ts|js)$/ }, () => ({
      contents: `
          export const scheduleOnRN = (callback, ...values) => callback(...values);
          export const scheduleOnUI = (callback, ...values) => callback(...values);
        `,
      loader: 'js',
    }));
    // expo-image pulls Flow-typed RN internals bun can't parse. Stub Image as
    // a passthrough view so lists rendering cover art work in the test DOM.
    build.onLoad({ filter: /expo-image\/(src|build)\/index\.(ts|js)$/ }, () => ({
      contents: `
          import React from 'react';
          import { View } from 'react-native-web';
          export const Image = (props) => React.createElement(View, props);
          Image.clearMemoryCache = async () => false;
        `,
      loader: 'js',
    }));
    // expo-file-system is a native module. Stub an always-empty cache so the
    // player falls back to streaming and prefetching is a no-op in tests.
    build.onLoad({ filter: /expo-file-system\/(src|build)\/index\.(ts|js)$/ }, () => ({
      contents: `
          export class Directory {
            exists = true;
            create() {}
            list() { return []; }
          }
          export class File {
            exists = false;
            uri = '';
            name = '';
            delete() {}
            async move() {}
            static async downloadFileAsync() { return new File(); }
          }
          export const Paths = { cache: new Directory() };
        `,
      loader: 'js',
    }));
    // expo-audio is a native playback module with no test-DOM meaning. Stub a
    // silent playlist so screens wired to playback render and stay idle.
    build.onLoad({ filter: /expo-audio\/build\/index\.js$/ }, () => ({
      contents: `
          const playlistStatus = {
            playing: false, currentTime: 0, duration: 0, didJustFinish: false,
          };
          const playlist = {
            play() {}, pause() {}, async seekTo() {}, next() {}, previous() {},
            skipTo() {}, add() {}, insert() {}, remove() {}, clear() {},
            setActiveForLockScreen() {}, updateLockScreenMetadata() {},
            clearLockScreenControls() {},
            addListener() { return { remove() {} }; },
            currentIndex: 0, trackCount: 0, loop: 'none',
            currentStatus: playlistStatus,
          };
          export const useAudioPlaylist = () => playlist;
          export const useAudioPlaylistStatus = () => playlistStatus;
          export async function setAudioModeAsync() {}
        `,
      loader: 'js',
    }));
    // safe-area-context pulls in Flow-typed RN internals bun can't parse.
    // Stub it with passthrough views + zero insets (its usual test mock).
    build.onLoad({ filter: /react-native-safe-area-context\/lib\/.*index\.js$/ }, () => ({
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
      loader: 'js',
    }));
    // react-native-screens experimental safe-area views are native-only. Stub
    // the layout surface so the player overlay can render in the test DOM.
    build.onLoad(
      { filter: /react-native-screens\/lib\/commonjs\/experimental\/index\.js$/ },
      () => ({
        contents: `
          import React from 'react';
          import { View } from 'react-native-web';
          export const SafeAreaView = ({ children, edges, ...props }) =>
            React.createElement(
              View,
              {
                ...props,
                accessibilityLabel: edges?.bottom ? 'bottom-safe-area' : 'no-bottom-safe-area',
              },
              children,
            );
        `,
        loader: 'js',
      }),
    );
  },
});
