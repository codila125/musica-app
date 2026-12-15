import { MenuView } from '@expo/ui/community/menu';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { SETTINGS_STYLES } from '@/shared/settings-styles';
import { Spacing } from '@/shared/theme';

type PlaylistCollectionRowProps = {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly onDelete?: () => void;
};

export function PlaylistCollectionRow({
  id,
  title,
  subtitle,
  onPress,
  disabled = false,
  onDelete,
}: PlaylistCollectionRowProps): ReactElement {
  const theme = useTheme();
  return (
    <View
      style={[
        SETTINGS_STYLES.card,
        styles.collectionRow,
        { backgroundColor: theme.backgroundElement },
      ]}
    >
      {onDelete ? (
        <MenuView
          actions={[{ id: 'delete-playlist', title: 'Delete', attributes: { destructive: true } }]}
          onPressAction={(event) => {
            if (event.nativeEvent.event === 'delete-playlist') onDelete();
          }}
          style={styles.menuTrigger}
          testID={`playlist-actions-${id}`}
        >
          <View
            accessibilityLabel={`Actions for playlist ${title}`}
            accessibilityRole="button"
            style={styles.menuTriggerContent}
          >
            <ThemedText type="subtitle" themeColor="textSecondary" style={styles.menuDots}>
              ⋮
            </ThemedText>
          </View>
        </MenuView>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.collectionMain,
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}
        testID={`playlist-collection-${id}`}
      >
        <View style={styles.collectionCopy}>
          <ThemedText type="default" numberOfLines={1} style={styles.collectionTitle}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        </View>
        <ThemedText type="subtitle" themeColor="textSecondary" style={styles.chevron}>
          ›
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collectionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuTrigger: {
    marginRight: Spacing.two,
  },
  menuTriggerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  menuDots: {
    fontSize: 24,
    lineHeight: 24,
  },
  collectionCopy: {
    flex: 1,
    gap: Spacing.two,
  },
  collectionTitle: {
    fontWeight: '700',
  },
  chevron: {
    marginLeft: Spacing.two,
  },
  pressed: {
    opacity: 0.65,
  },
  disabled: {
    opacity: 0.5,
  },
});
