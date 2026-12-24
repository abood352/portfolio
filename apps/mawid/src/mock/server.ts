import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import {
  addDays,

  canCancel,
  CITIES,
  clinicRef,
  DAYS_AHEAD,
  doctorRef,
  INSURERS,
  isDate,
  isTime,
  normalize,
  priceFor,
  slotsFor,
  SPECIALTIES,
  today,
  toMin,
  weekday,
} from '../api/clinic';
import type { Appointment, Block, ClinicDay, ClinicStats, Doctor, DoctorDetail, DoctorSummary, FamilyMember, PayMethod, QueueInfo, Quote, ReceptionAction, Relation, SlotsResponse, User, VisitType } from '../api/types';
import { demoAccounts, seed, SEED_VERSION, type Db, type DbAppointment, type DbMember } from './seed';

/**
 * Mawid's simulated backend — same conventions as the other apps: `fail(status, CODE, message, details)`
 * for errors, phone + one-time code for sign-in, `auth` role arrays per route.
 * Availability is computed (schedule − prayer breaks − booked slots − reception blocks), never stored.
 */
let db: MockDb<Db>;

export async function createMawidServer() {
  db = createDb<Db>('mawid', SEED_VERSION, seed);
  if (db.data.seedDate !== today()) db.reset();
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}

export function resetMawidDb() {
  db?.reset();
}

export { demoAccounts };

const AUTH = { auth: true as const };
const PATIENT = { auth: ['patient'] as string[] };
const RECEPTION = { auth: ['reception'] as string[] };
const LIVE: Appointment['status'][] = ['booked', 'checked_in', 'in_progress'];
const PAY_METHODS: PayMethod[] = ['insurance', 'mada', 'applepay', 'cash'];
const MAX_DAYS_AHEAD = 60;

const nowIso = () => new Date().toISOString();
const publicAppt = ({ userId: _u, ...a }: DbAppointment): Appointment => a;
const publicMember = ({ userId: _u, ...m }: DbMember): FamilyMember => m;
const userOf = (req: MockRequest) => db.data.users.find((u) => u.id === req.user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone');
const doctorById = (id: string) => db.data.doctors.find((d) => d.id === id || d.slug === id) ?? fail(404, 'DOCTOR_NOT_FOUND', 'No such doctor');
const clinicById = (id: string) => db.data.clinics.find((c) => c.id === id)!;
const apptById = (id: string) => db.data.appointments.find((a) => a.id === id || a.code === id) ?? fail(404, 'APPOINTMENT_NOT_FOUND', 'No such appointment');
const sortAppts = (a: Appointment, b: Appointment) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

/* ───────── availability ───────── */

function takenTimes(doctorId: string, date: string, exceptAppt?: string) {
  const times = new Set(db.data.busy[doctorId]?.[date] ?? []);
  for (const a of db.data.appointments) if (a.doctor.id === doctorId && a.date === date && a.status !== 'cancelled' && a.id !== exceptAppt) times.add(a.time);
  return [...times];
}
const blocksOn = (doctorId: string, date: string) => db.data.blocks.filter((b) => b.doctorId === doctorId && b.date === date);
const slotsOf = (d: Doctor, date: string, exceptAppt?: string) => slotsFor(d, date, takenTimes(d.id, date, exceptAppt), Date.now(), blocksOn(d.id, date));

function nextAvailable(d: Doctor): string | null {
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today(), i);
    const s = slotsOf(d, date).find((x) => x.available);
    if (s) return `${date}T${s.time}`;
  }
  return null;
}

function summary(d: Doctor): DoctorSummary {
  const { about: _a, schedule: _s, clinicId, ...rest } = d;
  return { ...rest, clinic: clinicRef(clinicById(clinicId)), nextAvailable: nextAvailable(d) };
}
function detail(d: Doctor): DoctorDetail {
  const s = summary(d);
  return { ...s, about: d.about, schedule: d.schedule, clinic: clinicById(d.clinicId) };
}

/** validates a requested slot; throws the API error that matches why it can't be booked */
function checkSlot(d: Doctor, rawDate: unknown, rawTime: unknown, exceptAppt?: string) {
  if (!isDate(rawDate)) fail(422, 'VALIDATION', 'Valid date required', { date: 'INVALID' });
  if (!isTime(rawTime)) fail(422, 'VALIDATION', 'Valid time required', { time: 'INVALID' });
  const date = rawDate as string;
  const time = rawTime as string;
  if (date < today()) fail(422, 'VALIDATION', 'Date is in the past', { date: 'PAST' });
  if (date > addDays(today(), MAX_DAYS_AHEAD)) fail(422, 'VALIDATION', 'Too far ahead', { date: 'TOO_FAR' });
  if (!d.schedule[weekday(date)]) fail(422, 'VALIDATION', 'The clinic is closed that day', { date: 'CLOSED' });
  const slot = slotsOf(d, date, exceptAppt).find((s) => s.time === time);
  if (!slot) fail(422, 'VALIDATION', 'Not a valid slot for this doctor', { time: 'INVALID' });
  if (!slot!.available) {
    if (slot!.reason === 'taken') fail(409, 'SLOT_TAKEN', 'This slot was just booked');
    fail(422, 'VALIDATION', `Slot unavailable (${slot!.reason})`, { time: slot!.reason!.toUpperCase() });
  }
}

function checkMemberFree(memberId: string, date: string, time: string, exceptAppt?: string) {
  const busy = db.data.appointments.some((a) => a.patient.id === memberId && a.date === date && a.time === time && LIVE.includes(a.status) && a.id !== exceptAppt);
  if (busy) fail(409, 'MEMBER_BUSY', 'This family member already has an appointment at that time');
}

function checkInsurer(d: Doctor, payment: unknown, insurer: unknown) {
  if (!PAY_METHODS.includes(payment as PayMethod)) fail(422, 'VALIDATION', 'Payment method required', { payment: 'INVALID' });
  if (payment !== 'insurance') return undefined;
  if (!INSURERS.some((i) => i.id === insurer && i.id !== 'none')) fail(422, 'VALIDATION', 'Choose an insurer', { insurer: 'REQUIRED' });
  if (!clinicById(d.clinicId).insurers.includes(insurer as never)) fail(422, 'INSURER_NOT_ACCEPTED', 'This clinic does not accept that insurer', { insurer: 'NOT_ACCEPTED' });
  return insurer as NonNullable<Appointment['payment']['insurer']>;
}

function checkType(d: Doctor, type: unknown): VisitType {
  if (type !== 'clinic' && type !== 'video') fail(422, 'VALIDATION', 'Visit type required', { type: 'INVALID' });
  if (type === 'video' && d.videoFee == null) fail(422, 'VALIDATION', 'This doctor has no video visits', { type: 'NO_VIDEO' });
  return type as VisitType;
}

const nextCode = () => {
  let code = '';
  db.commit((d) => void (code = `MW-${++d.seq}`));
  return code;
};

/* ───────── routes ───────── */

const routes = {
  /* auth: phone + one-time code */
  'POST /auth/otp': ({ body }: MockRequest<{ phone: string }>) => {
    const phone = String(body?.phone ?? '').replace(/[\s-]/g, '').replace(/^(00966|966|\+966)/, '0');
    if (!/^05\d{8}$/.test(phone)) fail(422, 'VALIDATION', 'Saudi mobile required', { phone: 'INVALID' });
    const e164 = '+966' + phone.slice(1);
    const recent = db.data.otps.filter((o) => o.phone === e164 && o.expiresAt - 240_000 > Date.now());
    if (recent.length >= 3) fail(429, 'RATE_LIMITED', 'Too many codes requested, try again in a minute');
    const otp = { requestId: newId('otp_'), phone: e164, code: '1234', expiresAt: Date.now() + 300_000, attempts: 0 };
    db.commit((d) => {
      d.otps = d.otps.filter((o) => o.expiresAt > Date.now());
      d.otps.push(otp);
    });
    return { requestId: otp.requestId, expiresIn: 300, devCode: otp.code, isNew: !db.data.users.some((u) => u.phone === e164) };
  },
  'POST /auth/verify': ({ body }: MockRequest<{ requestId: string; code: string; name?: string }>) => {
    const otp = db.data.otps.find((o) => o.requestId === body?.requestId) ?? fail(404, 'OTP_NOT_FOUND', 'Request a new code');
    if (otp.expiresAt < Date.now()) fail(410, 'OTP_EXPIRED', 'Code expired');
    if (otp.attempts >= 5) fail(429, 'OTP_LOCKED', 'Too many attempts');
    if (otp.code !== String(body.code)) {
      db.commit(() => void otp.attempts++);
      fail(401, 'OTP_INVALID', 'Wrong code', { code: 'INVALID' });
    }
    let user = db.data.users.find((u) => u.phone === otp.phone);
    if (!user) {
      if (!body.name?.trim()) fail(422, 'VALIDATION', 'Name required for new accounts', { name: 'REQUIRED' });
      const u: User = { id: newId('u-'), name: body.name!.trim(), phone: otp.phone, role: 'patient', clinicId: null, createdAt: nowIso() };
      const self: DbMember = { id: newId('m-'), userId: u.id, name: u.name, relation: 'self' };
      db.commit((d) => {
        d.users.push(u);
        d.members.push(self);
      });
      user = u;
    }
    db.commit((d) => void (d.otps = d.otps.filter((o) => o.requestId !== otp.requestId)));
    return { token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user };
  },
  'GET /auth/me': [(req: MockRequest) => userOf(req), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* discovery */
  'GET /specialties': () => SPECIALTIES.map((s) => ({ ...s, doctors: db.data.doctors.filter((d) => d.specialty === s.id).length })),
  'GET /clinics': () => db.data.clinics,
  'GET /doctors': ({ query }: MockRequest) => {
    const city = q1(query.city);
    const specialty = q1(query.specialty);
    const gender = q1(query.gender);
    const insurer = q1(query.insurer);
    const language = q1(query.language);
    const tokens = normalize(q1(query.q) ?? '').split(' ').filter(Boolean);
    const list = db.data.doctors.filter((d) => {
      const c = clinicById(d.clinicId);
      if (city && c.city !== city) return false;
      if (specialty && d.specialty !== specialty) return false;
      if (gender && d.gender !== gender) return false;
      if (q1(query.type) === 'video' && d.videoFee == null) return false;
      if (insurer && insurer !== 'none' && !c.insurers.includes(insurer as never)) return false;
      if (language && !d.languages.includes(language as never)) return false;
      if (tokens.length) {
        const spec = SPECIALTIES.find((s) => s.id === d.specialty)!;
        const hay = normalize([d.name.ar, d.name.en, spec.name.ar, spec.name.en, c.name.ar, c.name.en, c.district.ar, c.district.en, CITIES.find((x) => x.id === c.city)!.name.ar].join(' '));
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const items = list.map(summary);
    const sort = q1(query.sort) ?? 'recommended';
    if (sort === 'rating') items.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    else if (sort === 'fee_asc') items.sort((a, b) => a.fee - b.fee);
    else if (sort === 'soonest') items.sort((a, b) => (a.nextAvailable ?? '9').localeCompare(b.nextAvailable ?? '9'));
    else items.sort((a, b) => b.rating * Math.log10(b.reviews + 10) - a.rating * Math.log10(a.reviews + 10));
    return paginate(items, query, 12);
  },
  'GET /doctors/:id': ({ params }: MockRequest) => detail(doctorById(params.id)),
  'GET /doctors/:id/slots': ({ params, query }: MockRequest): SlotsResponse => {
    const d = doctorById(params.id);
    const date = q1(query.date) ?? today();
    if (!isDate(date)) fail(422, 'VALIDATION', 'Valid date required', { date: 'INVALID' });
    return { date, open: !!d.schedule[weekday(date)], slots: slotsOf(d, date, q1(query.exceptAppt)) };
  },
  'GET /doctors/:id/reviews': ({ params, query }: MockRequest) => {
    const d = doctorById(params.id);
    return paginate(
      db.data.reviews.filter((r) => r.doctorId === d.id),
      query,
      6,
    );
  },
  'POST /quote': ({ body }: MockRequest<{ doctorId: string; type: VisitType; payment: PayMethod; insurer?: string }>): Quote => {
    const d = doctorById(String(body?.doctorId));
    const type = checkType(d, body.type);
    const insurer = checkInsurer(d, body.payment, body.insurer);
    return { doctorId: d.id, type, payment: body.payment, ...(insurer ? { insurer } : {}), ...priceFor(d, type, body.payment) };
  },

  /* family members */
  'GET /me/members': [(req: MockRequest) => db.data.members.filter((m) => m.userId === req.user!.sub).map(publicMember), PATIENT],
  'POST /me/members': [
    ({ body, user }: MockRequest<{ name: string; relation: Relation; birthYear: number; gender: 'female' | 'male' }>) => {
      const name = String(body?.name ?? '').trim();
      const errors: Record<string, string> = {};
      if (name.length < 2 || name.length > 60) errors.name = 'INVALID';
      if (!['child', 'parent', 'spouse'].includes(body?.relation)) errors.relation = 'INVALID';
      if (!Number.isInteger(body?.birthYear) || body.birthYear < 1920 || body.birthYear > new Date().getFullYear()) errors.birthYear = 'INVALID';
      if (body?.gender !== 'female' && body?.gender !== 'male') errors.gender = 'INVALID';
      if (Object.keys(errors).length) fail(422, 'VALIDATION', 'Check the member details', errors);
      if (db.data.members.filter((m) => m.userId === user!.sub).length >= 10) fail(409, 'MEMBER_LIMIT', 'At most 10 family members');
      const m: DbMember = { id: newId('m-'), userId: user!.sub, name, relation: body.relation, birthYear: body.birthYear, gender: body.gender };
      db.commit((d) => void d.members.push(m));
      return publicMember(m);
    },
    PATIENT,
  ],
  'DELETE /me/members/:id': [
    ({ params, user }: MockRequest) => {
      const m = db.data.members.find((x) => x.id === params.id && x.userId === user!.sub) ?? fail(404, 'MEMBER_NOT_FOUND', 'No such family member');
      if (m.relation === 'self') fail(409, 'CANNOT_DELETE_SELF', 'Your own profile cannot be removed');
      if (db.data.appointments.some((a) => a.patient.id === m.id && LIVE.includes(a.status))) fail(409, 'MEMBER_HAS_APPOINTMENTS', 'Cancel their upcoming appointments first');
      db.commit((d) => void (d.members = d.members.filter((x) => x.id !== m.id)));
      return null;
    },
    PATIENT,
  ],

  /* appointments (patient) */
  'POST /appointments': [
    ({ body, user }: MockRequest<{ doctorId: string; memberId: string; date: string; time: string; type: VisitType; reason?: string; payment: PayMethod; insurer?: string }>) => {
      const d = doctorById(String(body?.doctorId));
      const m = db.data.members.find((x) => x.id === body.memberId && x.userId === user!.sub) ?? fail(422, 'VALIDATION', 'Choose who the appointment is for', { memberId: 'REQUIRED' });
      const type = checkType(d, body.type);
      const reason = String(body.reason ?? '').trim();
      if (reason.length > 300) fail(422, 'VALIDATION', 'Reason is too long', { reason: 'TOO_LONG' });
      const insurer = checkInsurer(d, body.payment, body.insurer);
      checkSlot(d, body.date, body.time);
      checkMemberFree(m.id, body.date, body.time);
      const u = db.data.users.find((x) => x.id === user!.sub)!;
      const a: DbAppointment = {
        id: newId('a-'),
        userId: u.id,
        code: nextCode(),
        doctor: doctorRef(d),
        clinic: clinicRef(clinicById(d.clinicId)),
        patient: publicMember(m),
        contactPhone: '0' + u.phone.slice(4),
        date: body.date,
        time: body.time,
        type,
        reason,
        payment: {
          method: body.payment,
          ...(insurer ? { insurer, approval: `AP-${1000000 + Math.floor(Math.random() * 8999999)}` } : {}),
          ...priceFor(d, type, body.payment),
        },
        status: 'booked',
        queueNumber: null,
        cancelReason: null,
        createdAt: nowIso(),
        review: null,
        checkedInAt: null,
        startedAt: null,
      };
      db.commit((s) => void s.appointments.push(a));
      return publicAppt(a);
    },
    PATIENT,
  ],
  'GET /appointments': [(req: MockRequest) => db.data.appointments.filter((a) => a.userId === req.user!.sub).map(publicAppt).sort((a, b) => sortAppts(b, a)), PATIENT],
  'GET /appointments/:id': [
    (req: MockRequest) => {
      const a = apptById(req.params.id);
      const u = userOf(req);
      if (u.role === 'patient' ? a.userId !== u.id : a.clinic.id !== u.clinicId) fail(404, 'APPOINTMENT_NOT_FOUND', 'No such appointment');
      return publicAppt(a);
    },
    AUTH,
  ],
  'POST /appointments/:id/reschedule': [
    ({ params, body, user }: MockRequest<{ date: string; time: string }>) => {
      const a = ownAppt(params.id, user!.sub);
      if (a.status !== 'booked') fail(409, 'INVALID_STATE', 'Only booked appointments can be rescheduled');
      if (!canCancel(a)) fail(409, 'TOO_LATE', 'Appointments can only be changed up to 2 hours before');
      const d = doctorById(a.doctor.id);
      checkSlot(d, body?.date, body?.time, a.id);
      checkMemberFree(a.patient.id, body.date, body.time, a.id);
      db.commit(() => {
        a.rescheduledFrom = { date: a.date, time: a.time };
        a.date = body.date;
        a.time = body.time;
      });
      return publicAppt(a);
    },
    PATIENT,
  ],
  'POST /appointments/:id/cancel': [
    ({ params, body, user }: MockRequest<{ reason?: string }>) => {
      const a = ownAppt(params.id, user!.sub);
      if (a.status !== 'booked') fail(409, 'INVALID_STATE', 'Only booked appointments can be cancelled');
      if (!canCancel(a)) fail(409, 'TOO_LATE', 'Appointments can only be cancelled up to 2 hours before');
      const reason = String(body?.reason ?? '').trim();
      if (reason.length > 200) fail(422, 'VALIDATION', 'Reason is too long', { reason: 'TOO_LONG' });
      db.commit(() => {
        a.status = 'cancelled';
        a.cancelReason = reason || null;
      });
      return publicAppt(a);
    },
    PATIENT,
  ],
  'POST /appointments/:id/review': [
    ({ params, body, user }: MockRequest<{ rating: number; text?: string }>) => {
      const a = ownAppt(params.id, user!.sub);
      if (a.status !== 'completed') fail(409, 'NOT_COMPLETED', 'Only completed visits can be reviewed');
      if (a.review) fail(409, 'ALREADY_REVIEWED', 'This visit was already reviewed');
      const text = String(body?.text ?? '').trim();
      if (!Number.isInteger(body?.rating) || body.rating < 1 || body.rating > 5) fail(422, 'VALIDATION', 'Rating from 1 to 5', { rating: 'RANGE' });
      if (text.length > 500) fail(422, 'VALIDATION', 'Review is too long', { text: 'TOO_LONG' });
      const d = doctorById(a.doctor.id);
      const u = db.data.users.find((x) => x.id === user!.sub)!;
      db.commit((s) => {
        a.review = { rating: body.rating, text, at: nowIso() };
        s.reviews.unshift({ id: newId('r-'), doctorId: d.id, name: u.name.split(' ')[0], rating: body.rating, text: { ar: text, en: text }, at: today() });
        d.rating = Math.round(((d.rating * d.reviews + body.rating) / (d.reviews + 1)) * 10) / 10;
        d.reviews += 1;
      });
      return publicAppt(a);
    },
    PATIENT,
  ],
  'GET /appointments/:id/queue': [
    (req: MockRequest): QueueInfo => {
      const a = apptById(req.params.id);
      const u = userOf(req);
      if (u.role === 'patient' ? a.userId !== u.id : a.clinic.id !== u.clinicId) fail(404, 'APPOINTMENT_NOT_FOUND', 'No such appointment');
      if (a.status !== 'checked_in' || a.date !== today()) fail(409, 'NOT_IN_QUEUE', 'Only checked-in appointments today have a queue position');
      const day = db.data.appointments.filter((x) => x.clinic.id === a.clinic.id && x.date === a.date);
      const mine = day.filter((x) => x.doctor.id === a.doctor.id);
      const ahead = mine.filter((x) => x.status === 'checked_in' && (x.queueNumber ?? 0) <= (a.queueNumber ?? 0)).length;
      const serving = mine.filter((x) => x.status === 'in_progress').map((x) => x.queueNumber ?? 0);
      return { position: ahead, waitMinutes: ahead * 12, nowServing: serving.length ? Math.max(...serving) : null };
    },
    AUTH,
  ],

  /* reception */
  'GET /clinic/today': [
    (req: MockRequest): ClinicDay => {
      const u = receptionist(req);
      const date = q1(req.query.date) ?? today();
      if (!isDate(date)) fail(422, 'VALIDATION', 'Valid date required', { date: 'INVALID' });
      return {
        date,
        clinic: clinicById(u.clinicId!),
        doctors: db.data.doctors.filter((d) => d.clinicId === u.clinicId).map(summary),
        appointments: db.data.appointments.filter((a) => a.clinic.id === u.clinicId && a.date === date).map(publicAppt).sort(sortAppts),
        blocks: db.data.blocks.filter((b) => b.clinicId === u.clinicId && b.date === date),
      };
    },
    RECEPTION,
  ],
  /** phone booking or walk-in entered at the desk */
  'POST /clinic/appointments': [
    (req: MockRequest<{ doctorId: string; name: string; phone?: string; date: string; time: string; reason?: string; checkIn?: boolean }>) => {
      const u = receptionist(req);
      const { body } = req;
      const d = db.data.doctors.find((x) => x.id === body?.doctorId && x.clinicId === u.clinicId) ?? fail(404, 'DOCTOR_NOT_FOUND', 'Not a doctor of your clinic');
      const name = String(body.name ?? '').trim();
      const phone = String(body.phone ?? '').replace(/[\s-]/g, '');
      const reason = String(body.reason ?? '').trim();
      if (name.length < 2 || name.length > 60) fail(422, 'VALIDATION', 'Patient name required', { name: 'INVALID' });
      if (phone && !/^05\d{8}$/.test(phone)) fail(422, 'VALIDATION', 'Saudi mobile required', { phone: 'INVALID' });
      if (reason.length > 300) fail(422, 'VALIDATION', 'Reason is too long', { reason: 'TOO_LONG' });
      checkSlot(d, body.date, body.time);
      const arrived = !!body.checkIn && body.date === today();
      const last = Math.max(0, ...db.data.appointments.filter((x) => x.clinic.id === u.clinicId && x.date === body.date).map((x) => x.queueNumber ?? 0));
      const a: DbAppointment = {
        id: newId('a-'),
        userId: 'u-ext',
        code: nextCode(),
        doctor: doctorRef(d),
        clinic: clinicRef(clinicById(d.clinicId)),
        patient: { id: newId('m-'), name, relation: 'self' },
        contactPhone: phone,
        date: body.date,
        time: body.time,
        type: 'clinic',
        reason,
        payment: { method: 'cash', ...priceFor(d, 'clinic', 'cash') },
        status: arrived ? 'checked_in' : 'booked',
        queueNumber: arrived ? last + 1 : null,
        cancelReason: null,
        createdAt: nowIso(),
        review: null,
        checkedInAt: arrived ? nowIso() : null,
        startedAt: null,
      };
      db.commit((s) => void s.appointments.push(a));
      return publicAppt(a);
    },
    RECEPTION,
  ],
  'POST /clinic/appointments/:id/:action': [
    (req: MockRequest) => {
      const u = receptionist(req);
      const action = req.params.action as ReceptionAction;
      const a = db.data.appointments.find((x) => x.id === req.params.id && x.clinic.id === u.clinicId) ?? fail(404, 'APPOINTMENT_NOT_FOUND', 'No such appointment');
      const bad = (details?: Record<string, string>) => fail(409, 'INVALID_TRANSITION', `Cannot ${action} an appointment that is ${a.status}`, { status: a.status, ...details });
      switch (action) {
        case 'check_in': {
          if (a.status !== 'booked') bad();
          if (a.date !== today()) bad({ date: 'NOT_TODAY' });
          if (a.type === 'video') bad({ type: 'VIDEO' });
          const last = Math.max(0, ...db.data.appointments.filter((x) => x.clinic.id === a.clinic.id && x.date === a.date).map((x) => x.queueNumber ?? 0));
          db.commit(() => {
            a.status = 'checked_in';
            a.queueNumber = last + 1;
            a.checkedInAt = nowIso();
          });
          break;
        }
        case 'start':
          if (a.status !== 'checked_in') bad();
          db.commit(() => {
            a.status = 'in_progress';
            a.startedAt = nowIso();
          });
          break;
        case 'complete':
          if (a.status !== 'in_progress') bad();
          db.commit(() => void (a.status = 'completed'));
          break;
        case 'no_show':
          if (a.status !== 'booked' && a.status !== 'checked_in') bad();
          if (a.date > today()) bad({ date: 'FUTURE' });
          db.commit(() => void (a.status = 'no_show'));
          break;
        default:
          fail(404, 'ROUTE_NOT_FOUND', 'Unknown action');
      }
      return publicAppt(a);
    },
    RECEPTION,
  ],
  'GET /clinic/stats': [
    (req: MockRequest): ClinicStats => {
      const u = receptionist(req);
      const t = today();
      const mine = db.data.appointments.filter((a) => a.clinic.id === u.clinicId);
      const todays = mine.filter((a) => a.date === t);
      const counts: ClinicStats['today'] = { total: todays.length };
      for (const a of todays) counts[a.status] = (counts[a.status] ?? 0) + 1;
      const week = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(t, i - 6);
        const day = mine.filter((a) => a.date === date);
        return { date, booked: day.filter((a) => a.status !== 'cancelled').length, noShow: day.filter((a) => a.status === 'no_show').length };
      });
      const inWeek = mine.filter((a) => a.date >= week[0].date && a.date <= t);
      const noShows = inWeek.filter((a) => a.status === 'no_show').length;
      const seen = inWeek.filter((a) => a.status === 'completed').length + noShows;
      const waits = inWeek.filter((a) => a.checkedInAt && a.startedAt).map((a) => (Date.parse(a.startedAt!) - Date.parse(a.checkedInAt!)) / 60_000);
      return {
        today: counts,
        week,
        noShowRate: seen ? Math.round((noShows / seen) * 100) / 100 : 0,
        avgWaitMinutes: waits.length ? Math.round(waits.reduce((s, x) => s + x, 0) / waits.length) : 0,
      };
    },
    RECEPTION,
  ],
  'GET /clinic/blocks': [(req: MockRequest) => db.data.blocks.filter((b) => b.clinicId === receptionist(req).clinicId && b.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from)), RECEPTION],
  'POST /clinic/blocks': [
    (req: MockRequest<{ doctorId: string; date: string; from: string; to: string }>) => {
      const u = receptionist(req);
      const { body } = req;
      const d = db.data.doctors.find((x) => x.id === body?.doctorId && x.clinicId === u.clinicId) ?? fail(404, 'DOCTOR_NOT_FOUND', 'Not a doctor of your clinic');
      if (!isDate(body.date) || body.date < today()) fail(422, 'VALIDATION', 'A date from today on is required', { date: 'INVALID' });
      if (!isTime(body.from) || !isTime(body.to) || toMin(body.from) >= toMin(body.to)) fail(422, 'VALIDATION', 'A valid time range is required', { from: 'INVALID' });
      const block: Block = { id: newId('b-'), clinicId: u.clinicId!, doctorId: d.id, date: body.date, from: body.from, to: body.to };
      const conflicts = db.data.appointments.filter((a) => a.doctor.id === d.id && a.date === body.date && a.status === 'booked' && toMin(a.time) < toMin(body.to) && toMin(a.time) + 20 > toMin(body.from)).length;
      db.commit((s) => void s.blocks.push(block));
      return { ...block, conflicts };
    },
    RECEPTION,
  ],
  'DELETE /clinic/blocks/:id': [
    (req: MockRequest) => {
      const u = receptionist(req);
      const b = db.data.blocks.find((x) => x.id === req.params.id && x.clinicId === u.clinicId) ?? fail(404, 'BLOCK_NOT_FOUND', 'No such block');
      db.commit((s) => void (s.blocks = s.blocks.filter((x) => x.id !== b.id)));
      return null;
    },
    RECEPTION,
  ],
} as const;

function ownAppt(id: string, userId: string) {
  const a = apptById(id);
  if (a.userId !== userId) fail(404, 'APPOINTMENT_NOT_FOUND', 'No such appointment');
  return a;
}

function receptionist(req: MockRequest) {
  const u = userOf(req);
  if (u.role !== 'reception' || !u.clinicId) fail(403, 'FORBIDDEN', 'Reception only');
  return u;
}

