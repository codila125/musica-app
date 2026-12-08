import { Component, type ReactNode } from 'react';

import { ErrorScreen } from '@/features/crash-report/components/ErrorScreen';

type RenderErrorBoundaryProps = {
  readonly children: ReactNode;
};

type BoundaryState = { readonly status: 'rendering' } | { readonly status: 'failed' };

export class RenderErrorBoundary extends Component<RenderErrorBoundaryProps, BoundaryState> {
  state: BoundaryState = { status: 'rendering' };

  static getDerivedStateFromError(): BoundaryState {
    return { status: 'failed' };
  }

  private readonly handlePressTryAgain = (): void => {
    this.setState({ status: 'rendering' });
  };

  render(): ReactNode {
    if (this.state.status === 'failed') {
      return <ErrorScreen onPressTryAgain={this.handlePressTryAgain} />;
    }
    return this.props.children;
  }
}
