import { Component, type ErrorInfo, type ReactNode } from "react";

/* Keeps one broken page from blanking the whole site: the header, footer and other pages keep working.

   After a new version is deployed, a phone with the old page open asks for page code files that no
   longer exist ("Failed to fetch dynamically imported module"). That is fixed by loading the site
   again, so it happens automatically, once per session; any other error shows a friendly message. */

const RELOADED = "mana-ooru-chunk-reload";

function isStaleChunk(error: unknown): boolean {
  const msg = String((error as Error)?.message ?? error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|ChunkLoadError/i.test(msg);
}

interface Props { children: ReactNode; resetKey: string; fallback: (retry: () => void) => ReactNode }
interface State { error: unknown }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isStaleChunk(error)) {
      try {
        if (!sessionStorage.getItem(RELOADED)) {
          sessionStorage.setItem(RELOADED, "1");
          window.location.reload();
          return;
        }
      } catch { /* storage blocked: fall through to the message */ }
    }
    // Same report path as main.tsx's global handler (the server keeps at most a few per page load).
    if (import.meta.env.PROD) {
      const body = JSON.stringify({ message: String((error as Error)?.message ?? error).slice(0, 500), path: location.pathname.slice(0, 200),
        stack: `${(error as Error)?.stack ?? ""}\n${info.componentStack ?? ""}`.slice(0, 2000) });
      try { navigator.sendBeacon?.("/api/client-errors", new Blob([body], { type: "application/json" })); } catch { /* ignore */ }
    }
  }

  componentDidUpdate(prev: Props) {
    // Moving to another page clears the error, so the visitor isn't stuck.
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    return this.state.error ? this.props.fallback(() => this.setState({ error: null })) : this.props.children;
  }
}
