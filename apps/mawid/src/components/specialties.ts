import type { SpecialtyId } from '../api/types';
import type { IconName } from './Icon';

export const SPECIALTY_ICON: Record<SpecialtyId, IconName> = {
  family: 'home',
  dental: 'tooth',
  pediatrics: 'child',
  dermatology: 'sparkle',
  cardiology: 'heart',
  ophthalmology: 'eye',
  obgyn: 'women',
  orthopedics: 'bolt',
};
