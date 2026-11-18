/** Leaf module (no imports): view-mode ids shared by the store and the registry. */
export type ViewMode = '3d' | 'simple' | 'desktop' | 'cinematic' | 'particles' | 'hud';

export const VIEW_MODES: readonly ViewMode[] = ['3d', 'simple', 'desktop', 'cinematic', 'particles', 'hud'];

/** Modes that are implemented; others fall back to 3d. */
export const READY_MODES: readonly ViewMode[] = ['3d', 'simple', 'desktop', 'cinematic', 'particles', 'hud'];
