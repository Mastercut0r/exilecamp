import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallback: (error: unknown) => ReactNode;
  /** After an error, a new value shows the children again. */
  readonly resetKey?: string;
}

interface ErrorBoundaryState {
  /** Wrapped, because any value can be thrown, even `undefined`. */
  readonly failure: { readonly error: unknown } | null;
}

/** Replaces its children when rendering them fails. React itself logs the error to the console. */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { failure: { error } };
  }

  override componentDidUpdate(
    prevProps: ErrorBoundaryProps,
    prevState: ErrorBoundaryState,
  ) {
    // Without the check of `prevState`, a tab that fails right after the change would loop.
    if (
      this.state.failure !== null &&
      prevState.failure !== null &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ failure: null });
    }
  }

  override render() {
    const { failure } = this.state;
    return failure === null
      ? this.props.children
      : this.props.fallback(failure.error);
  }
}
