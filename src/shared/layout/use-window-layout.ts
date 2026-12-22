import { useWindowDimensions } from 'react-native';

import { type WindowLayout, windowLayoutFor } from './window-layout';

export function useWindowLayout(): WindowLayout {
  return windowLayoutFor(useWindowDimensions());
}
