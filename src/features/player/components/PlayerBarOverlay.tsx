import { SafeAreaView } from 'react-native-screens/experimental';
import { StyleSheet } from 'react-native';

import { PlayerBar, type PlayerBarProps } from './PlayerBar';

export function PlayerBarOverlay(props: PlayerBarProps) {
  return (
    <SafeAreaView
      testID="player-bar-overlay"
      edges={{ bottom: true }}
      pointerEvents="box-none"
      style={styles.overlay}
    >
      <PlayerBar {...props} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    right: 0,
    left: 0,
    bottom: 0,
    flex: 0,
  },
});
