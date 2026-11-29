import { Component, createRef, type ReactElement, type ReactNode } from "react";
import { Button } from "./Button.tsx";
import { UI_ALERT_BOX } from "./styles.ts";

/** Props for root ErrorBoundary component. */
export interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Root error boundary rendering a focusable alert with recovery action. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private readonly alertRef = createRef<HTMLDivElement>();

  public constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(): void {
    this.alertRef.current?.focus();
  }

  private readonly handleRecover = (): void => {
    this.setState({ hasError: false });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      const box: ReactElement = (
        <div
          ref={this.alertRef}
          role="alert"
          tabIndex={-1}
          className={`mx-auto my-8 max-w-xl ${UI_ALERT_BOX}`}
        >
          <h2 className="text-base font-semibold">Something went wrong in AirWise</h2>
          <p className="mt-1 text-sm">
            An unexpected display error occurred. Your saved household profile remains intact.
          </p>
          <div className="mt-4">
            <Button variant="secondary" onClick={this.handleRecover}>
              Try again
            </Button>
          </div>
        </div>
      );
      return box;
    }
    return this.props.children;
  }
}
