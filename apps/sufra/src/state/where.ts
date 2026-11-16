import type { Address, Point } from '../api/types';
import type { Where } from '../api/services';
import { persisted } from './store';

/**
 * Where the food goes. Signed-in users pick a saved address; guests drop a pin
 * (prices and ETAs everywhere are computed for this point).
 */
interface State {
  addressId: string | null;
  label: string;
  district: string;
  at: Point;
}
const DEFAULT: State = { addressId: null, label: '', district: 'الصحافة', at: { x: 540, y: 470 } };
const store = persisted<State>('sufra-where', DEFAULT);

export const where = {
  useAddress: (a: Address) => store.set({ addressId: a.id, label: a.label, district: a.district, at: a.location }),
  usePoint: (at: Point, district: string) => store.set({ addressId: null, label: '', district, at }),
  reset: () => store.set(DEFAULT),
  get: store.get,
};

export const useWhere = store.use;
/** query params for the service layer */
export const toWhere = (s: State): Where => (s.addressId ? { addressId: s.addressId } : { at: s.at });
