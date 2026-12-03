import { Component, type ReactNode } from "react";

/** Keeps the page usable if a 3D scene fails (e.g. lost WebGL context); renders the fallback instead. */
export default class SceneBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
