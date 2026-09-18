import { SymbolView } from 'expo-symbols';
import boldSymbolWeight from 'expo-symbols/androidWeights/bold';
import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { Spacing, TabBarHeight } from '@/shared/theme';

import type { MusicSource } from '../library.types';
import { SOURCE_LABEL } from '../source.service';

type SourceDropdownProps = {
  readonly activeSource: MusicSource;
  readonly available: readonly MusicSource[];
  readonly onSelect: (source: MusicSource) => void;
};

type MenuAnchor = { readonly x: number; readonly y: number; readonly width: number };

/**
 * Custom source selector: a trigger row showing the active source; tapping opens
 * a menu anchored beneath it. Anchor measured in-window so the menu tracks the
 * trigger wherever the glass plate sits.
 */
export function SourceDropdown({ activeSource, available, onSelect }: SourceDropdownProps) {
  const theme = useTheme();
  const triggerRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);

  const openMenu = () => {
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y: y + height, width });
    });
  };

  const handleSelect = (source: MusicSource) => {
    setAnchor(null);
    onSelect(source);
  };

  return (
    <View ref={triggerRef} collapsable={false}>
      <Pressable
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        onPress={openMenu}
        accessibilityRole="button"
      >
        <ThemedText type="smallBold" numberOfLines={1} style={styles.triggerLabel}>
          {SOURCE_LABEL[activeSource]}
        </ThemedText>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
          size={14}
          weight={{ ios: 'bold', android: boldSymbolWeight }}
          tintColor={theme.text}
        />
      </Pressable>

      <Modal
        visible={anchor !== null}
        transparent
        animationType="fade"
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => setAnchor(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setAnchor(null)}>
          {anchor !== null && (
            <View
              style={[
                styles.menu,
                {
                  top: anchor.y + Spacing.one,
                  left: anchor.x,
                  minWidth: anchor.width,
                  backgroundColor: theme.backgroundElement,
                },
              ]}
            >
              {available.map((source) => (
                <Pressable
                  key={source}
                  style={({ pressed }) => [
                    styles.option,
                    (pressed || source === activeSource) && {
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}
                  onPress={() => handleSelect(source)}
                  accessibilityRole="button"
                >
                  <ThemedText type="small">{SOURCE_LABEL[source]}</ThemedText>
                </Pressable>
              ))}
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    height: TabBarHeight,
  },
  triggerLabel: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  backdrop: {
    flex: 1,
  },
  menu: {
    position: 'absolute',
    borderRadius: Spacing.three,
    paddingVertical: Spacing.one,
    overflow: 'hidden',
  },
  option: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
});
