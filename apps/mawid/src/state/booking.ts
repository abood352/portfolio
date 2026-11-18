import type { SpecialtyId, VisitType } from '../api/types';
import { persisted } from './store';

/**
 * The 4-step booking draft (specialty → doctor → date & time → who & how) follows the patient
 * across the steps and survives a reload.
 */
export interface BookingDraft {
  specialty: SpecialtyId | null;
  doctorId: string | null;
  date: string | null;
  time: string | null;
  type: VisitType;
  memberId: string | null;
}

const EMPTY: BookingDraft = { specialty: null, doctorId: null, date: null, time: null, type: 'clinic', memberId: null };
const store = persisted<BookingDraft>('mawid-booking', EMPTY);

export const booking = {
  get: store.get,
  set: (p: Partial<BookingDraft>) => store.set(p),
  clear: () => store.set(EMPTY),
};
export const useBooking = store.use;
