import { DEFAULT_GEN, type GenSettings } from '../api/types';
import { persisted } from './store';

/**
 * Writing preferences of this browser (tone, length, dialect). Guests use them as they are; signed-in users
 * also have them stored on the account (GET/PUT /settings), and the settings page keeps the two in step.
 */
export const prefs = persisted<GenSettings>('midad-prefs', { ...DEFAULT_GEN });
