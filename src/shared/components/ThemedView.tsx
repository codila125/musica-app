import { View, type ViewProps } from 'react-native';

import type { ThemeColor } from '@/shared/theme';
import { useTheme } from '@/shared/hooks/use-theme';

type ThemedViewProps = ViewProps & {
  type?: ThemeColor;
};

export function ThemedView({ style, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();

  return <View style={[{ backgroundColor: theme[type ?? 'background'] }, style]} {...otherProps} />;
}
