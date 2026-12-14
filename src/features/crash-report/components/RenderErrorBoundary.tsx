import { Component, type ReactNode } from 'react';
import { ErrorScreen } from '@/features/crash-report/components/ErrorScreen';
import type { CaughtError } from '@/features/crash-report/crash-report.types';
import { reportUsageError } from '@/lib/usage-monitoring';

type RenderErrorBoundaryProps = {
  readonly children: ReactNode;
};

type BoundaryState =
  | { readonly status: 'rendering' }
  | { readonly status: 'failed'; readonly caught: CaughtError };

export class RenderErrorBoundary extends Component<RenderErrorBoundaryProps, BoundaryState> {
  override state: BoundaryState = { status: 'rendering' };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { status: 'failed', caught: { error, occurredAt: new Date() } };
  }

  override componentDidCatch(error: unknown): void {
    reportUsageError(error);
  }

  private readonly handlePressTryAgain = (): void => {
    this.setState({ status: 'rendering' });
  };

  override render(): ReactNode {
    if (this.state.status === 'failed') {
      return <ErrorScreen caught={this.state.caught} onPressTryAgain={this.handlePressTryAgain} />;
    }
    return this.props.children;
  }
}
