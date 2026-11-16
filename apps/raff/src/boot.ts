import { configureTokenKey } from '@pf/core/auth';

/**
 * Imported first by main.tsx: ES modules evaluate in import order, so the token key is set
 * before any module (e.g. state/session) reads the saved session at load time.
 */
configureTokenKey('raff-token');
