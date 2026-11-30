import { Component, type ErrorInfo, type ReactNode } from 'react';
import { m } from './i18n';

// The panel is hidden rather than closed, so without this a render error would blank it for the whole session.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown, info: ErrorInfo) { console.error('MeterLuma could not render the panel.', error, info.componentStack); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="error-boundary" role="alert" aria-labelledby="error-boundary-title">
      <h1 id="error-boundary-title">{m.connections.renderError.title}</h1>
      <p>{m.connections.renderError.body}</p>
      <button className="button primary" onClick={() => window.location.reload()}>{m.connections.renderError.reload}</button>
    </main>;
  }
}
