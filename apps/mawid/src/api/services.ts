import { http, type Page, type Query } from '@pf/core/http';
import type {
  Appointment,
  Block,
  BookingBody,
  Clinic,
  ClinicDay,
  ClinicStats,
  DoctorDetail,
  DoctorQuery,
  DoctorSummary,
  FamilyMember,
  Gender,
  Insurer,
  PayMethod,
  QueueInfo,
  Quote,
  ReceptionAction,
  Relation,
  Review,
  SlotsResponse,
  Specialty,
  User,
  VisitType,
} from './types';

/** The service layer — the only file that knows endpoint paths. */
export const toQuery = (q: DoctorQuery): Query => ({
  city: q.city,
  specialty: q.specialty,
  gender: q.gender,
  type: q.type,
  insurer: q.insurer && q.insurer !== 'none' ? q.insurer : undefined,
  language: q.language,
  q: q.q?.trim() || undefined,
  sort: q.sort,
  page: q.page,
  limit: q.limit,
});

export const api = {
  auth: {
    requestOtp: (phone: string) => http.post<{ requestId: string; expiresIn: number; devCode?: string; isNew: boolean }>('/auth/otp', { phone }),
    verify: (requestId: string, code: string, name?: string) => http.post<{ token: string; user: User }>('/auth/verify', { requestId, code, name }),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
  },
  directory: {
    specialties: () => http.get<(Specialty & { doctors: number })[]>('/specialties'),
    clinics: () => http.get<Clinic[]>('/clinics'),
    doctors: (q: DoctorQuery) => http.get<Page<DoctorSummary>>('/doctors', toQuery(q)),
    doctor: (id: string) => http.get<DoctorDetail>(`/doctors/${encodeURIComponent(id)}`),
    slots: (id: string, date: string, exceptAppt?: string) => http.get<SlotsResponse>(`/doctors/${encodeURIComponent(id)}/slots`, exceptAppt ? { date, exceptAppt } : { date }),
    reviews: (id: string, page = 1) => http.get<Page<Review>>(`/doctors/${encodeURIComponent(id)}/reviews`, { page }),
    quote: (body: { doctorId: string; type: VisitType; payment: PayMethod; insurer?: Insurer }) => http.post<Quote>('/quote', body),
  },
  me: {
    members: () => http.get<FamilyMember[]>('/me/members'),
    addMember: (body: { name: string; relation: Exclude<Relation, 'self'>; birthYear: number; gender: Gender }) => http.post<FamilyMember>('/me/members', body),
    removeMember: (id: string) => http.del<null>(`/me/members/${id}`),
  },
  appointments: {
    create: (body: BookingBody) => http.post<Appointment>('/appointments', body),
    mine: () => http.get<Appointment[]>('/appointments'),
    get: (id: string) => http.get<Appointment>(`/appointments/${encodeURIComponent(id)}`),
    reschedule: (id: string, body: { date: string; time: string }) => http.post<Appointment>(`/appointments/${id}/reschedule`, body),
    cancel: (id: string, reason: string) => http.post<Appointment>(`/appointments/${id}/cancel`, { reason }),
    review: (id: string, body: { rating: number; text: string }) => http.post<Appointment>(`/appointments/${id}/review`, body),
    queue: (id: string) => http.get<QueueInfo>(`/appointments/${id}/queue`),
  },
  clinic: {
    today: (date?: string) => http.get<ClinicDay>('/clinic/today', { date }),
    act: (id: string, action: ReceptionAction) => http.post<Appointment>(`/clinic/appointments/${id}/${action}`),
    stats: () => http.get<ClinicStats>('/clinic/stats'),
    blocks: () => http.get<Block[]>('/clinic/blocks'),
    addBlock: (body: { doctorId: string; date: string; from: string; to: string }) => http.post<Block & { conflicts: number }>('/clinic/blocks', body),
    removeBlock: (id: string) => http.del<null>(`/clinic/blocks/${id}`),
  },
};
