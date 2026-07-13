import { Host, Picker } from '@expo/ui';
import { StyleSheet } from 'react-native';

import { TabBarHeight } from '@/constants/theme';

import type { MusicSource } from '../library.types';
import { SOURCE_LABEL } from '../source.service';

type SourceDropdownProps = {
  readonly activeSource: MusicSource;
  readonly available: readonly MusicSource[];
  readonly onSelect: (source: MusicSource) => void;
};

/**
 * Native source selector: SwiftUI menu Picker on iOS (liquid glass on iOS 26),
 * Material 3 exposed dropdown on Android — same native toolkits as the tab bar.
 */
export function SourceDropdown({ activeSource, available, onSelect }: SourceDropdownProps) {
  return (
    <Host style={styles.host}>
      <Picker
        appearance="menu"
        selectedValue={activeSource}
        onValueChange={(value) => onSelect(value as MusicSource)}
      >
        {available.map((source) => (
          <Picker.Item key={source} label={SOURCE_LABEL[source]} value={source} />
        ))}
      </Picker>
    </Host>
  );
}

const styles = StyleSheet.create({
  // ponytail: bar height matched to the tab bar; a native menu button is
  // content-sized, so the frame is what we control, not the button chrome.
  host: {
    alignSelf: 'stretch',
    height: TabBarHeight,
  },
});
