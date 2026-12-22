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
    // @expo/ui's keyboard interop deep-imports Flow-typed RN internals on native;
    // the test DOM is react-native-web, so use its web variant instead.
    build.onLoad({ filter: /@expo\/ui\/(src|build)\/keyboard\/textInputState\.(ts|js)$/ }, () => ({
      contents: "export { TextInputState } from './textInputState.web';",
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
    // expo-media-library is a native module with no meaning in the test DOM.
    // Stub the surface our lib/media-library wrapper uses: permission checks
    // resolve to not-granted and queries return no assets.
    build.onLoad({ filter: /expo-media-library\/(src|build)\/index\.(ts|js)$/ }, () => ({
      contents: `
          export class Asset {
            constructor(id) { this.id = id; }
            async getInfo() { return { uri: '', filename: '', duration: null, mediaType: 'audio' }; }
          }
          export const AssetField = { MEDIA_TYPE: 'mediaType' };
          export const MediaType = { AUDIO: 'audio' };
          export class Query {
            eq() { return this; }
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
    // expo-symbols renders native SF Symbols; no meaning in the test DOM.
    // Stub SymbolView as a passthrough view so screens using it render.
    build.onLoad({ filter: /expo-symbols\/build\/.*\.js$/ }, () => ({
      contents: `
          import React from 'react';
          import { View } from 'react-native-web';
          export const SymbolView = (props) => React.createElement(View, props);
          export default { name: 'MaterialSymbols_700Bold', font: 700 };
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
        `,
      loader: 'js',
    }));
    // @expo/ui's SwiftUI entry pulls in expo internals that expect a native
    // runtime. Stub the home screen's native controls as passthrough views.
    build.onLoad({ filter: /@expo\/ui\/(src|build)\/swift-ui\/index\.(tsx|js)$/ }, () => ({
      contents: `
          import React from 'react';
          import { View, Pressable, Text as NativeText, TextInput } from 'react-native-web';
          const modifierValue = (modifiers = [], key) =>
            modifiers.find((modifier) => modifier?.[key])?.[key];
          export const Host = (props) => React.createElement(View, props);
          export const Slider = ({ value, min = 0, max = 1, onValueChange, onEditingChanged, ...props }) =>
            React.createElement('input', {
              ...props,
              type: 'range',
              value,
              min,
              max,
              onChange: (event) => onValueChange?.(event.target.valueAsNumber),
              onBlur: () => onEditingChanged?.(false),
            });
          export const Button = ({ onPress, label, children, modifiers, ...props }) =>
            React.createElement(
              Pressable,
              {
                onPress,
                accessibilityLabel: modifierValue(modifiers, 'accessibilityLabel'),
                ...props,
              },
              label ?? children,
            );
          export const Menu = ({ label, children, ...props }) =>
            React.createElement(View, { accessibilityLabel: label, ...props }, children);
          export const HStack = ({ children, ...props }) =>
            React.createElement(View, props, children);
          export const Section = ({ title, children }) =>
            React.createElement(View, { accessibilityLabel: title }, children);
          export const Spacer = (props) => React.createElement(View, props);
          export const Text = ({ children, ...props }) =>
            React.createElement(NativeText, props, children);
          export const Image = (props) => React.createElement(View, props);
          export const TextField = React.forwardRef(({ onTextChange, onFocusChange, placeholder, autoFocus, testID, modifiers }, ref) => {
            const inputRef = React.useRef(null);
            React.useImperativeHandle(ref, () => ({
              clear: () => inputRef.current?.clear(),
            }));
            return React.createElement(TextInput, {
              ref: inputRef,
              autoFocus,
              onChangeText: onTextChange,
              onFocus: () => onFocusChange?.(true),
              onBlur: () => onFocusChange?.(false),
              onSubmitEditing: () => modifierValue(modifiers, 'onSubmit')?.(),
              placeholder,
              returnKeyType: 'search',
              testID,
            });
          });
        `,
      loader: 'js',
    }));
    // @expo/ui's native menu has no test-DOM meaning. Render its trigger and
    // actions as ordinary pressables so menu behavior remains testable.
    build.onLoad({ filter: /@expo\/ui\/(src|build)\/community\/menu\/index\.(tsx|js)$/ }, () => ({
      contents: `
          import React from 'react';
          import { View, Pressable, Text as NativeText } from 'react-native-web';
          export const MenuView = ({ actions = [], onPressAction, children, ...props }) =>
            React.createElement(
              View,
              props,
              children,
              actions.map((action) =>
                React.createElement(
                  Pressable,
                  {
                    key: action.id ?? action.title,
                    disabled: action.attributes?.disabled,
                    onPress: () => onPressAction?.({ nativeEvent: { event: action.id ?? action.title } }),
                  },
                  React.createElement(NativeText, null, action.title),
                ),
              ),
            );
          export default MenuView;
        `,
      loader: 'js',
    }));
    // Modifier factories only describe native styling, so they are inert here.
    build.onLoad(
      { filter: /@expo\/ui\/(src|build)\/swift-ui\/modifiers\/index\.(ts|js)$/ },
      () => ({
        contents: `
          const noop = () => ({});
          const named = (key) => (value) => ({ [key]: value });
          export const buttonStyle = noop;
          export const buttonBorderShape = noop;
          export const frame = noop;
          export const accessibilityLabel = named('accessibilityLabel');
          export const accessibilityValue = noop;
          export const controlSize = noop;
          export const labelStyle = noop;
          export const disabled = noop;
          export const tint = noop;
          export const background = noop;
          export const padding = noop;
          export const glassEffect = noop;
          export const onSubmit = named('onSubmit');
          export const autocorrectionDisabled = noop;
          export const submitLabel = noop;
          export const textFieldStyle = noop;
          export const textInputAutocapitalization = noop;
          export const shapes = { capsule: noop };
        `,
        loader: 'js',
      }),
    );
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
