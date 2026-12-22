import { Stack } from 'expo-router';
import type { ReactElement } from 'react';

import { SeenScreen } from '@/app-shell/SeenScreen';

export default function PlaylistsLayout(): ReactElement {
  return <Stack screenLayout={SeenScreen} screenOptions={{ headerShown: false }} />;
}
