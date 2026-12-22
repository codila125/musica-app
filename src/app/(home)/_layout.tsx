import { Stack } from 'expo-router';
import type { ReactElement } from 'react';

import { SeenScreen } from '@/app-shell/SeenScreen';

export default function HomeLayout(): ReactElement {
  return <Stack screenLayout={SeenScreen} screenOptions={{ headerShown: false }} />;
}
