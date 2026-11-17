import type { Amenity } from '../api/types';
import type { IconName } from './Icon';

export const AMENITY_ICON: Record<Amenity, IconName> = {
  privatePool: 'pool',
  heatedPool: 'sun',
  kidsPool: 'child',
  football: 'ball',
  volleyball: 'ball',
  trampoline: 'sparkle',
  bbq: 'grill',
  firepit: 'fire',
  outdoorMajlis: 'sofa',
  indoorMajlis: 'sofa',
  womenSection: 'women',
  kitchen: 'chef',
  wifi: 'wifi',
  screen: 'tv',
  parking: 'truck',
  view: 'mountain',
};
