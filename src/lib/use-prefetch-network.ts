import { NetworkStateType, useNetworkState } from 'expo-network';

export function usePrefetchNetwork(): boolean {
  const network = useNetworkState();
  return (
    network.isConnected === true &&
    (network.type === NetworkStateType.WIFI || network.type === NetworkStateType.ETHERNET)
  );
}
