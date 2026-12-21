import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '../../ds';
import { KeyBand } from './Handbook';
import Ornament from './Ornament';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Catches render/lifecycle errors anywhere below it so a bug shows a recovery
 *  screen instead of a blank white page (the app has a history of exactly this —
 *  see DAILY_STOIC.md's "Bugfix - Blank Page on Load" entries). */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Daily Stoic crashed:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background-primary p-4">
        <div className="hb-page w-full max-w-md text-center">
          <KeyBand />
          <h1 className="mt-10 font-display text-2xl text-text-primary" style={{ fontWeight: 500 }}>
            Something Interrupted the Reflection
          </h1>
          <Ornament className="my-6" />
          <p className="hb-lede">
            The app hit an error and couldn’t go on. Nothing you had saved is lost, and reloading
            should bring the page back.
          </p>
          <Button className="w-full" onClick={this.handleReload}>
            Reload the App
          </Button>
          <details className="mt-6 text-left">
            <summary className="hb-meta cursor-pointer">Technical details</summary>
            <pre className="hb-meta mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono">
              {error.message}
              {error.stack ? `\n\n${error.stack}` : ''}
            </pre>
          </details>
        </div>
      </div>
    );
  }
}
