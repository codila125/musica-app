import type { ReactElement } from 'react';
import { AppShell } from '@/app-shell/AppShell';
import { CrashBoundary } from '@/features/crash-report/components/CrashBoundary';

export default function RootLayout(): ReactElement {
  return (
    <CrashBoundary>
      <AppShell />
    </CrashBoundary>
  );
}
