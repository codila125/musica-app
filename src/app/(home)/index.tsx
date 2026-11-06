import { useIsFocused } from 'expo-router';

import { HomeScreen } from '@/features/home/HomeScreen';

export default function HomeRoute() {
  return <HomeScreen isFocused={useIsFocused()} />;
}
