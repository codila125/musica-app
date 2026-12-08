import { AppShell } from '@/app-shell/AppShell';
import { RenderErrorBoundary } from '@/features/crash-report/components/RenderErrorBoundary';

export default function RootLayout() {
  return (
    <RenderErrorBoundary>
      <AppShell />
    </RenderErrorBoundary>
  );
}
