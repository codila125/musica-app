import type { ComponentType, ReactElement } from 'react';
import { AppShell } from '@/app-shell/AppShell';
import { CrashBoundary } from '@/features/crash-report/components/CrashBoundary';
import { startUsageMonitoring, withUsageMonitoring } from '@/lib/usage-monitoring';

startUsageMonitoring();

function RootLayout(): ReactElement {
  return (
    <CrashBoundary>
      <AppShell />
    </CrashBoundary>
  );
}

const MonitoredRootLayout: ComponentType = withUsageMonitoring(RootLayout);
export default MonitoredRootLayout;
