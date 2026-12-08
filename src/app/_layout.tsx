import { AppShell } from '@/app-shell/AppShell';
import { CrashBoundary } from '@/features/crash-report/components/CrashBoundary';

export default function RootLayout() {
  return (
    <CrashBoundary>
      <AppShell />
    </CrashBoundary>
  );
}
