/**
 * Clinic maths shared by the UI and the mock server (production: the API is the source of truth,
 * the UI uses these only to preview). Dates are local `YYYY-MM-DD`, times local `HH:MM`.
 *
 * - The Saudi working week is Sunday–Thursday (some doctors also Saturday); Friday is closed.
 * - Slots are 20 minutes long.
 * - Prayer breaks: no slots overlap the Dhuhr, Asr or Maghrib windows below. These are FIXED,
 *   APPROXIMATE windows (real prayer times shift through the year and by city).
 * - Fees: insurance patients pay a copay of 20% of the fee capped at 100 SAR (no VAT);
 *   cash / mada / Apple Pay patients pay the fee plus 15% VAT.
 * - Cancelling or rescheduling is free until 2 hours before the appointment, not allowed after.
 */
import type { Appointment, City, Clinic, ClinicRef, Doctor, DoctorRef, Insurer, L, PayMethod, Schedule, Slot, SpecialtyId, VisitType } from './types';

export const SLOT_MINUTES = 20;
export const VAT = 0.15;
export const COPAY_RATE = 0.2;
export const COPAY_CAP = 100;
export const CANCEL_HOURS = 2;
export const DAYS_AHEAD = 14;

export const CITIES: { id: City; name: L }[] = [
  { id: 'riyadh', name: { ar: 'الرياض', en: 'Riyadh' } },
  { id: 'jeddah', name: { ar: 'جدة', en: 'Jeddah' } },
  { id: 'dammam', name: { ar: 'الدمام', en: 'Dammam' } },
];

export const INSURERS: { id: Insurer; name: L }[] = [
  { id: 'bupa', name: { ar: 'بوبا العربية', en: 'Bupa Arabia' } },
  { id: 'tawuniya', name: { ar: 'التعاونية', en: 'Tawuniya' } },
  { id: 'medgulf', name: { ar: 'ميدغلف', en: 'MedGulf' } },
  { id: 'alrajhi_takaful', name: { ar: 'الراجحي تكافل', en: 'Al Rajhi Takaful' } },
  { id: 'none', name: { ar: 'بدون تأمين', en: 'No insurance' } },
];

export const SPECIALTIES: { id: SpecialtyId; name: L; icon: string }[] = [
  { id: 'family', name: { ar: 'طب الأسرة', en: 'Family medicine' }, icon: 'home' },
  { id: 'dental', name: { ar: 'الأسنان', en: 'Dental' }, icon: 'sparkle' },
  { id: 'pediatrics', name: { ar: 'الأطفال', en: 'Pediatrics' }, icon: 'child' },
  { id: 'dermatology', name: { ar: 'الجلدية', en: 'Dermatology' }, icon: 'shield' },
  { id: 'cardiology', name: { ar: 'القلب', en: 'Cardiology' }, icon: 'heart' },
  { id: 'ophthalmology', name: { ar: 'العيون', en: 'Ophthalmology' }, icon: 'eye' },
  { id: 'obgyn', name: { ar: 'النساء والولادة', en: 'Obstetrics & gynecology' }, icon: 'women' },
  { id: 'orthopedics', name: { ar: 'العظام', en: 'Orthopedics' }, icon: 'bolt' },
];

/* ───────── dates ───────── */

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime()) && iso(parse(s)) === s;
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const weekday = (s: string) => parse(s).getDay();
export const isFriday = (s: string) => weekday(s) === 5;

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
/** local Date of a clinic date + time */
export const at = (date: string, time: string) => {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

/* ───────── prayer breaks (approximate, fixed) ───────── */

export type Prayer = 'dhuhr' | 'asr' | 'maghrib';
export const PRAYER_BREAKS: { id: Prayer; from: string; to: string }[] = [
  { id: 'dhuhr', from: '12:00', to: '12:40' },
  { id: 'asr', from: '15:20', to: '15:50' },
  { id: 'maghrib', from: '17:50', to: '18:20' },
];

/** the prayer break a slot starting at `time` overlaps, if any */
export function prayerBreak(time: string): Prayer | null {
  const s = toMin(time);
  const hit = PRAYER_BREAKS.find((p) => s < toMin(p.to) && s + SLOT_MINUTES > toMin(p.from));
  return hit ? hit.id : null;
}

/* ───────── slots ───────── */

export interface TimeRange {
  from: string;
  to: string;
}

/**
 * Every slot of a doctor's day with whether it can be booked. `takenTimes` are slots booked by
 * others, `blocked` are time-off ranges set by reception (reported as `closed`).
 * A day the doctor doesn't work returns no slots.
 */
export function slotsFor(doctor: { schedule: Schedule }, date: string, takenTimes: readonly string[], now: Date | number = Date.now(), blocked: readonly TimeRange[] = []): Slot[] {
  const hours = doctor.schedule[weekday(date)];
  if (!hours) return [];
  const taken = new Set(takenTimes);
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const out: Slot[] = [];
  for (let m = toMin(hours[0]); m + SLOT_MINUTES <= toMin(hours[1]); m += SLOT_MINUTES) {
    const time = fromMin(m);
    let reason: Slot['reason'];
    if (at(date, time).getTime() <= nowMs) reason = 'past';
    else if (prayerBreak(time)) reason = 'prayer';
    else if (blocked.some((b) => m < toMin(b.to) && m + SLOT_MINUTES > toMin(b.from))) reason = 'closed';
    else if (taken.has(time)) reason = 'taken';
    out.push(reason ? { time, available: false, reason } : { time, available: true });
  }
  return out;
}

/* ───────── prices ───────── */

export interface PriceBreakdown {
  fee: number;
  vat: number;
  copay: number;
  /** what the patient pays */
  total: number;
}

export function priceFor(doctor: { fee: number; videoFee: number | null }, type: VisitType, payment: PayMethod): PriceBreakdown {
  const fee = type === 'video' ? (doctor.videoFee ?? 0) : doctor.fee;
  if (payment === 'insurance') {
    const copay = Math.min(COPAY_CAP, Math.round(fee * COPAY_RATE));
    return { fee, vat: 0, copay, total: copay };
  }
  const vat = Math.round(fee * VAT * 100) / 100;
  return { fee, vat, copay: 0, total: Math.round((fee + vat) * 100) / 100 };
}

/* ───────── cancellation ───────── */

/** Booked appointments can be cancelled or rescheduled until 2 hours before they start. */
export function canCancel(appt: Pick<Appointment, 'date' | 'time' | 'status'>, now: Date | number = Date.now()) {
  if (appt.status !== 'booked') return false;
  const nowMs = typeof now === 'number' ? now : now.getTime();
  return at(appt.date, appt.time).getTime() - nowMs >= CANCEL_HOURS * 36e5;
}

/* ───────── add to calendar ───────── */

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsLocal = (dt: Date) => `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
/** Fold a content line to 75 octets per RFC 5545 (CRLF + one space), never splitting a character. */
function icsFold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let len = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > limit) {
      out.push(cur);
      cur = '';
      len = 0;
      limit = 74;
    }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** An iCalendar (.ics) event for an appointment. Times are floating local times, matching what the UI showed. */
export function icsFor(appt: Appointment): string {
  const start = at(appt.date, appt.time);
  const end = new Date(start.getTime() + SLOT_MINUTES * 60_000);
  const where = `${appt.clinic.name.ar} — ${appt.clinic.district.ar}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mawid//Appointments//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${appt.code}@mawid.demo`,
    `DTSTAMP:${icsStamp(Date.now())}`,
    `DTSTART:${icsLocal(start)}`,
    `DTEND:${icsLocal(end)}`,
    `SUMMARY:${icsText(`موعد مع ${appt.doctor.name.ar}`)}`,
    `LOCATION:${icsText(appt.type === 'video' ? 'زيارة عبر الفيديو' : where)}`,
    `DESCRIPTION:${icsText(`رقم الحجز ${appt.code} — المريض: ${appt.patient.name}`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    'DESCRIPTION:موعدك بعد ساعة',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map(icsFold)
    .join('\r\n');
}

/* ───────── search ───────── */

/** Arabic-friendly text for matching: no diacritics / tatweel, unified alef, ta marbuta and ya. */
export function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ───────── summaries ───────── */

export const doctorRef = (d: Pick<Doctor, 'id' | 'slug' | 'name' | 'title' | 'specialty' | 'gender'>): DoctorRef => ({ id: d.id, slug: d.slug, name: d.name, title: d.title, specialty: d.specialty, gender: d.gender });
export const clinicRef = (c: Pick<Clinic, 'id' | 'name' | 'city' | 'district' | 'palette'>): ClinicRef => ({ id: c.id, name: c.name, city: c.city, district: c.district, palette: c.palette });
