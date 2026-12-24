/**
 * Wire types — the JSON shapes the API returns (mock and real).
 * Dates are local Saudi dates `YYYY-MM-DD`, times are local `HH:MM` (Riyadh, UTC+3, no DST).
 */
import type { Localized } from '@pf/core/react/i18n';
export type { Page } from '@pf/core/http';

export type L = Localized;
export type City = 'riyadh' | 'jeddah' | 'dammam';
export type SpecialtyId = 'family' | 'dental' | 'pediatrics' | 'dermatology' | 'cardiology' | 'ophthalmology' | 'obgyn' | 'orthopedics';
export type Insurer = 'bupa' | 'tawuniya' | 'medgulf' | 'alrajhi_takaful' | 'none';
export type Language = 'ar' | 'en' | 'ur' | 'tl';
export type VisitType = 'clinic' | 'video';
export type PayMethod = 'insurance' | 'mada' | 'applepay' | 'cash';
export type Relation = 'self' | 'child' | 'parent' | 'spouse';
export type Gender = 'female' | 'male';
export type AppointmentStatus = 'booked' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
export type ReceptionAction = 'check_in' | 'start' | 'complete' | 'no_show';

export interface Specialty {
  id: SpecialtyId;
  name: L;
  /** icon name for the UI to map (not guaranteed to exist in components/Icon yet) */
  icon: string;
}

export interface Clinic {
  id: string;
  name: L;
  city: City;
  district: L;
  rating: number;
  /** accepted insurers; `none` (self-pay) is always accepted and is not listed here */
  insurers: Insurer[];
  palette: [string, string];
}
export type ClinicRef = Pick<Clinic, 'id' | 'name' | 'city' | 'district' | 'palette'>;

/** weekday (0 = Sunday … 6 = Saturday) → [start, end] as HH:MM; a missing weekday is a day off */
export type Schedule = Partial<Record<number, [string, string]>>;

/** The stored doctor record. */
export interface Doctor {
  id: string;
  slug: string;
  name: L;
  gender: Gender;
  title: L;
  specialty: SpecialtyId;
  clinicId: string;
  years: number;
  rating: number;
  reviews: number;
  /** SAR */
  fee: number;
  /** SAR; null when the doctor has no video visits */
  videoFee: number | null;
  languages: Language[];
  about: L;
  /** clinic-local ISO `YYYY-MM-DDTHH:MM`, null when nothing is free in the next 14 days (computed by the API) */
  nextAvailable: string | null;
  schedule: Schedule;
}

export type DoctorRef = Pick<Doctor, 'id' | 'slug' | 'name' | 'title' | 'specialty' | 'gender'>;
export type DoctorSummary = Omit<Doctor, 'about' | 'schedule' | 'clinicId'> & { clinic: ClinicRef };
export type DoctorDetail = Omit<DoctorSummary, 'clinic'> & { about: L; schedule: Schedule; clinic: Clinic };

export interface Review {
  id: string;
  doctorId: string;
  name: string;
  rating: number;
  text: L;
  at: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: Relation;
  /** unknown for new accounts and desk bookings */
  birthYear?: number;
  gender?: Gender;
}

export type SlotReason = 'past' | 'taken' | 'prayer' | 'closed';
export interface Slot {
  time: string;
  available: boolean;
  reason?: SlotReason;
}
export interface SlotsResponse {
  date: string;
  /** false when the doctor does not work that weekday (slots is then empty) */
  open: boolean;
  slots: Slot[];
}

export interface Quote {
  doctorId: string;
  type: VisitType;
  payment: PayMethod;
  insurer?: Insurer;
  fee: number;
  vat: number;
  copay: number;
  total: number;
}

export interface AppointmentPayment {
  method: PayMethod;
  insurer?: Insurer;
  /** insurance approval number */
  approval?: string;
  fee: number;
  vat: number;
  copay: number;
  total: number;
}

export interface Appointment {
  id: string;
  /** MW-xxxxx */
  code: string;
  doctor: DoctorRef;
  clinic: ClinicRef;
  patient: FamilyMember;
  contactPhone: string;
  date: string;
  time: string;
  type: VisitType;
  reason: string;
  payment: AppointmentPayment;
  status: AppointmentStatus;
  /** assigned at check-in, per clinic per day */
  queueNumber: number | null;
  cancelReason: string | null;
  createdAt: string;
  rescheduledFrom?: { date: string; time: string };
  review: { rating: number; text: string; at: string } | null;
  checkedInAt: string | null;
  startedAt: string | null;
}

export interface QueueInfo {
  position: number;
  waitMinutes: number;
  nowServing: number | null;
}

export interface Block {
  id: string;
  clinicId: string;
  doctorId: string;
  date: string;
  from: string;
  to: string;
}

export interface ClinicDay {
  date: string;
  clinic: Clinic;
  doctors: DoctorSummary[];
  appointments: Appointment[];
  blocks: Block[];
}

export interface ClinicStats {
  today: Partial<Record<AppointmentStatus, number>> & { total: number };
  week: { date: string; booked: number; noShow: number }[];
  noShowRate: number;
  avgWaitMinutes: number;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  role: 'patient' | 'reception';
  clinicId: string | null;
  createdAt: string;
}

export interface DoctorQuery {
  city?: City;
  specialty?: SpecialtyId;
  gender?: Gender;
  type?: 'video';
  insurer?: Insurer;
  language?: Language;
  q?: string;
  sort?: 'recommended' | 'rating' | 'fee_asc' | 'soonest';
  page?: number;
  limit?: number;
}

export interface BookingBody {
  doctorId: string;
  memberId: string;
  date: string;
  time: string;
  type: VisitType;
  reason: string;
  payment: PayMethod;
  insurer?: Insurer;
}
