import { Component, lazy, Suspense, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { setMode } from '../store/useStore';
import type { ViewMode } from './ids';

/**
 * Lazy host for the extra view modes. Each mode lives in src/modes/<id>/index.tsx
 * and default-exports a full-screen component with no props, so its code (and any
 * Three.js it pulls in) is only downloaded when a visitor picks it.
 *
 * Contract every mode must honour:
 * - read content from src/data (profile, projects, skills) — never duplicate copy;
 * - open a project with useStore.getState().set({ activeProject: id }) (the shared modal is mounted by App);
 * - render an element with id="contact" holding the contact links (the dock's availability badge links to #contact);
 * - honour reduced motion: useStore reducedMotion || reduceEffects, and quality 'low'.
 */
export type ExtraMode = Exclude<ViewMode, '3d' | 'simple'>;

const views: Record<ExtraMode, LazyExoticComponent<ComponentType>> = {
  desktop: lazy(() => import('./desktop')),
  cinematic: lazy(() => import('./cinematic')),
  particles: lazy(() => import('./particles')),
  hud: lazy(() => import('./hud')),
};

export const isExtraMode = (mode: ViewMode): mode is ExtraMode => mode in views;

/** A mode that crashes (or fails to load) sends the visitor to the simple site instead of a blank page. */
class ModeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[mode]', error);
    setMode('simple');
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Fallback() {
  return (
    <div role="status" aria-live="polite" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: 'var(--bg)', color: 'var(--text-muted)' }}>
      جارٍ تجهيز طريقة العرض…
    </div>
  );
}

export function ModeHost({ mode }: { mode: ExtraMode }) {
  const View = views[mode];
  return (
    <ModeBoundary key={mode}>
      <Suspense fallback={<Fallback />}>
        <View />
      </Suspense>
    </ModeBoundary>
  );
}
