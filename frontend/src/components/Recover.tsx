import { Component, type ReactNode } from 'react';

/** A fault on one screen shows a way out instead of a blank page. */
export class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="title">This screen stopped working</h1>
        <p className="mt-3 text-muted">Your bookings are saved. Reload to carry on.</p>
        <button type="button" className="btn-gold mt-5" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
