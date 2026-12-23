import { useSyncExternalStore } from 'react';

import { getConnectionRevision, subscribeToConnections } from '@/lib/secure-credentials';

/** Changes when a server is connected or disconnected; part of what identifies a server's list. */
export function useConnectionRevision(): number {
  return useSyncExternalStore(subscribeToConnections, getConnectionRevision, getConnectionRevision);
}
