import { rng } from '@pf/core/db';
import { addDays, at, clinicRef, doctorRef, fromMin, prayerBreak, priceFor, slotsFor, SLOT_MINUTES, SPECIALTIES, today, toMin, weekday } from '../api/clinic';
import type { Appointment, Block, Clinic, Doctor, FamilyMember, Gender, Insurer, Language, PayMethod, Review, Schedule, SpecialtyId, User, VisitType, L } from '../api/types';

/**
 * Seeds Mawid's mock database: 8 clinics in Riyadh, Jeddah and Dammam, 36 doctors, other patients'
 * appointments that fill 30–50% of the next 14 days (stored compactly as busy times), reviews, the demo
 * patient's family and history, and clinic c1's day (and past week) for the reception demo.
 * Dates are relative to today, so the demo always has an appointment today and one coming up.
 *
 * Exception to "closed on Friday": clinic c1 (the reception demo) opens Friday 16:00–22:00 so the
 * reception timeline is never empty.
 */
export const SEED_VERSION = 1;

export const demoAccounts = {
  patient: { phone: '0551234567', name: 'هند الزهراني' },
  reception: { phone: '0500002222', name: 'استقبال عيادة الشفاء' },
} as const;

export type DbUser = User;
export type DbMember = FamilyMember & { userId: string };
export type DbAppointment = Appointment & { userId: string };

export interface Db {
  users: DbUser[];
  members: DbMember[];
  clinics: Clinic[];
  doctors: Doctor[];
  /** other patients' booked times: doctorId → date → HH:MM[] (appointments in `appointments` are added on top) */
  busy: Record<string, Record<string, string[]>>;
  appointments: DbAppointment[];
  reviews: Review[];
  blocks: Block[];
  otps: { requestId: string; phone: string; code: string; expiresAt: number; attempts: number }[];
  seq: number;
}

const clinics: Clinic[] = [
  { id: 'c1', name: { ar: 'عيادات الشفاء التخصصية', en: 'Al-Shifa Specialty Clinics' }, city: 'riyadh', district: { ar: 'حي الملقا', en: 'Al Malqa' }, rating: 4.7, insurers: ['bupa', 'tawuniya', 'medgulf'], palette: ['#5b4fd6', '#8f86ff'] },
  { id: 'c2', name: { ar: 'مجمع نبض الطبي', en: 'Nabd Medical Complex' }, city: 'riyadh', district: { ar: 'حي العليا', en: 'Al Olaya' }, rating: 4.6, insurers: ['bupa', 'tawuniya', 'alrajhi_takaful'], palette: ['#0f9d76', '#5fd4b0'] },
  { id: 'c3', name: { ar: 'مركز الأمل لطب الأسرة', en: 'Al-Amal Family Care Center' }, city: 'riyadh', district: { ar: 'حي النرجس', en: 'Al Narjis' }, rating: 4.5, insurers: ['tawuniya', 'medgulf'], palette: ['#d2453a', '#ff9a8c'] },
  { id: 'c4', name: { ar: 'عيادات سما الطبية', en: 'Sama Medical Clinics' }, city: 'jeddah', district: { ar: 'حي الروضة', en: 'Al Rawdah' }, rating: 4.8, insurers: ['bupa', 'tawuniya', 'medgulf', 'alrajhi_takaful'], palette: ['#3b6fd6', '#8fb2ff'] },
  { id: 'c5', name: { ar: 'مجمع الفيحاء الطبي', en: 'Al-Faihaa Medical Complex' }, city: 'jeddah', district: { ar: 'حي الشاطئ', en: 'Al Shati' }, rating: 4.4, insurers: ['bupa', 'medgulf'], palette: ['#7b4fd6', '#c0a2ff'] },
  { id: 'c6', name: { ar: 'عيادات رعاية الخليج', en: 'Gulf Care Clinics' }, city: 'jeddah', district: { ar: 'حي أبحر الشمالية', en: 'North Obhur' }, rating: 4.6, insurers: ['bupa', 'tawuniya'], palette: ['#0e8aa6', '#7fd6e8'] },
  { id: 'c7', name: { ar: 'مجمع واحة الصحة', en: 'Wahat Al-Sehha Complex' }, city: 'dammam', district: { ar: 'حي الفيصلية', en: 'Al Faisaliyah' }, rating: 4.5, insurers: ['tawuniya', 'alrajhi_takaful'], palette: ['#c2791f', '#f0c070'] },
  { id: 'c8', name: { ar: 'عيادات لمسة الطبية', en: 'Lamsa Medical Clinics' }, city: 'dammam', district: { ar: 'حي الشاطئ', en: 'Al Shati' }, rating: 4.7, insurers: ['bupa', 'tawuniya', 'medgulf'], palette: ['#b23f8c', '#f09ad0'] },
];

type Row = [ar: string, en: string, gender: 'f' | 'm', specialty: SpecialtyId, clinic: number, years: number];
const DOCTORS: Row[] = [
  ['عبدالله الحربي', 'Abdullah Al-Harbi', 'm', 'family', 1, 14],
  ['نورة العتيبي', 'Noura Al-Otaibi', 'f', 'family', 1, 9],
  ['ريم الشهري', 'Reem Al-Shehri', 'f', 'pediatrics', 1, 12],
  ['لمى الغامدي', 'Lama Al-Ghamdi', 'f', 'dermatology', 1, 8],
  ['فهد القحطاني', 'Fahad Al-Qahtani', 'm', 'dental', 1, 11],
  ['سلطان العتيبي', 'Sultan Al-Otaibi', 'm', 'cardiology', 1, 19],
  ['ماجد الدوسري', 'Majed Al-Dosari', 'm', 'family', 2, 6],
  ['هيفاء القحطاني', 'Haifa Al-Qahtani', 'f', 'obgyn', 2, 17],
  ['تركي الشمري', 'Turki Al-Shammari', 'm', 'orthopedics', 2, 15],
  ['أروى الدوسري', 'Arwa Al-Dosari', 'f', 'dental', 2, 7],
  ['خالد الغامدي', 'Khalid Al-Ghamdi', 'm', 'ophthalmology', 2, 13],
  ['منال الحربي', 'Manal Al-Harbi', 'f', 'pediatrics', 3, 10],
  ['بدر المطيري', 'Badr Al-Mutairi', 'm', 'family', 3, 5],
  ['سارة الزهراني', 'Sarah Al-Zahrani', 'f', 'dermatology', 3, 6],
  ['عبدالعزيز السبيعي', 'Abdulaziz Al-Subaie', 'm', 'pediatrics', 3, 21],
  ['دانة السليمان', 'Dana Al-Sulaiman', 'f', 'obgyn', 3, 11],
  ['سعود الزهراني', 'Saud Al-Zahrani', 'm', 'cardiology', 4, 24],
  ['غادة الخالدي', 'Ghada Al-Khalidi', 'f', 'family', 4, 12],
  ['نايف العنزي', 'Naif Al-Anazi', 'm', 'dental', 4, 9],
  ['عبير المطيري', 'Abeer Al-Mutairi', 'f', 'ophthalmology', 4, 14],
  ['ياسر البقمي', 'Yasser Al-Bagami', 'm', 'orthopedics', 5, 18],
  ['جود باناجة', 'Joud Banaja', 'f', 'dermatology', 5, 7],
  ['عمر باجابر', 'Omar Bajaber', 'm', 'family', 5, 8],
  ['لينا الراشد', 'Lina Al-Rashed', 'f', 'obgyn', 5, 16],
  ['ريان الشهري', 'Rayan Al-Shehri', 'm', 'pediatrics', 6, 6],
  ['شهد العمري', 'Shahad Al-Omari', 'f', 'dental', 6, 5],
  ['محمد الجهني', 'Mohammed Al-Juhani', 'm', 'cardiology', 6, 16],
  ['مها الرشيدي', 'Maha Al-Rashidi', 'f', 'family', 6, 13],
  ['أحمد الحازمي', 'Ahmed Al-Hazmi', 'm', 'ophthalmology', 7, 20],
  ['أسيل الفوزان', 'Aseel Al-Fouzan', 'f', 'pediatrics', 7, 9],
  ['وليد الدوسري', 'Waleed Al-Dosari', 'm', 'orthopedics', 7, 22],
  ['هلا الصاعدي', 'Hala Al-Saedi', 'f', 'dermatology', 7, 10],
  ['زياد الأحمدي', 'Ziyad Al-Ahmadi', 'm', 'dental', 8, 12],
  ['وفاء الحربي', 'Wafa Al-Harbi', 'f', 'obgyn', 8, 25],
  ['حمد التميمي', 'Hamad Al-Tamimi', 'm', 'family', 8, 10],
  ['مرام الغامدي', 'Maram Al-Ghamdi', 'f', 'ophthalmology', 8, 8],
];

const FEES: Record<SpecialtyId, [number, number]> = {
  family: [150, 250],
  dental: [200, 350],
  pediatrics: [300, 450],
  dermatology: [300, 500],
  cardiology: [400, 600],
  ophthalmology: [300, 480],
  obgyn: [320, 520],
  orthopedics: [350, 600],
};
const VIDEO_CHANCE: Record<SpecialtyId, number> = { family: 0.9, dental: 0.05, pediatrics: 0.85, dermatology: 0.9, cardiology: 0.7, ophthalmology: 0.15, obgyn: 0.75, orthopedics: 0.2 };

const BLURBS: Record<SpecialtyId, L> = {
  family: { ar: 'تتابع الحالات المزمنة كالسكري والضغط، وتقدّم الفحص الدوري والتطعيمات لكل أفراد الأسرة.', en: 'Follows chronic conditions such as diabetes and blood pressure, with checkups and vaccines for the whole family.' },
  dental: { ar: 'تعالج الحشوات وتنظيف الجير وتجميل الأسنان وعلاج الجذور بتقنيات حديثة وبأقل ألم.', en: 'Fillings, scaling, cosmetic dentistry and root canals with modern techniques and minimal discomfort.' },
  pediatrics: { ar: 'ترعى نمو الأطفال منذ الولادة، وتتابع التطعيمات والحساسية والأمراض الموسمية.', en: 'Cares for children from birth: growth, vaccines, allergies and seasonal illness.' },
  dermatology: { ar: 'تعالج حب الشباب والأكزيما وتساقط الشعر وتقدّم الفحص الدوري للشامات.', en: 'Treats acne, eczema and hair loss, with regular mole checks.' },
  cardiology: { ar: 'تشخّص أمراض القلب والضغط وتجري تخطيط القلب والإيكو وتتابع المرضى بعد القسطرة.', en: 'Diagnoses heart conditions and blood pressure, with ECG, echo and post-catheter follow-up.' },
  ophthalmology: { ar: 'تفحص النظر وتعالج جفاف العين والمياه البيضاء وتتابع مرضى السكري لشبكية العين.', en: 'Eye exams, dry eye, cataracts and retina follow-up for diabetic patients.' },
  obgyn: { ar: 'تتابع الحمل والولادة وتعالج اضطرابات الدورة وتقدّم الفحوصات النسائية الدورية.', en: 'Pregnancy and delivery care, cycle disorders and routine gynecological checkups.' },
  orthopedics: { ar: 'تعالج آلام الركبة والظهر وإصابات الملاعب وكسور العظام بخطط علاج متدرجة.', en: 'Knee and back pain, sports injuries and fractures with step-by-step treatment plans.' },
};

const REVIEW_TEXTS: L[] = [
  { ar: 'دكتور متفهم وشرح لي الحالة بالتفصيل، والموعد بدأ في وقته.', en: 'Understanding doctor who explained everything in detail, and the visit started on time.' },
  { ar: 'تجربة ممتازة، الاستقبال سريع والعيادة نظيفة جداً.', en: 'Excellent experience, fast reception and a very clean clinic.' },
  { ar: 'أنصح فيه، ما استعجل علي وأجاب عن كل أسئلتي.', en: 'Highly recommended, never rushed me and answered all my questions.' },
  { ar: 'الانتظار كان قصير والتشخيص دقيق، الله يعطيه العافية.', en: 'Short wait and an accurate diagnosis. Thank you, doctor.' },
  { ar: 'رحت له بطفلي وكان صبور معه وطمّنّا.', en: 'I took my child and the doctor was patient and reassuring.' },
  { ar: 'خطة العلاج واضحة وتابع معي بعد الزيارة برسالة.', en: 'A clear treatment plan, and a follow-up message after the visit.' },
  { ar: 'الحجز عن طريق التطبيق كان سهل والتأمين اعتمد بسرعة.', en: 'Booking through the app was easy and insurance was approved quickly.' },
  { ar: 'جيد بشكل عام، لكن تأخر الموعد عشر دقائق تقريباً.', en: 'Good overall, but the appointment ran about ten minutes late.' },
  { ar: 'طبيب محترف وصريح، شرح لي الخيارات بدون مبالغة.', en: 'Professional and straightforward, explained the options without exaggeration.' },
  { ar: 'الاستشارة عبر الفيديو وفّرت علي مشوار، والصوت كان واضح.', en: 'The video visit saved me a trip, and the audio was clear.' },
  { ar: 'اهتمام كبير بالتفاصيل، وأعطاني تقرير مكتوب بعد الفحص.', en: 'Great attention to detail, and a written report after the exam.' },
  { ar: 'تعامل راقٍ وعيادة منظمة، أكيد بأرجع له.', en: 'Courteous and an organised clinic. I will definitely return.' },
];
const REVIEWERS = ['أبو سعود', 'هيفاء', 'عبدالرحمن', 'نورة', 'تركي', 'أم ريان', 'سلمان', 'غادة', 'ماجد', 'دانة', 'فيصل', 'لمى', 'سعد', 'أم عبدالله'];

const FIRST_F = ['منيرة', 'العنود', 'ريماس', 'شوق', 'أمل', 'بدور', 'حصة', 'مزنة'];
const FIRST_M = ['عبدالرحمن', 'فيصل', 'سلمان', 'نواف', 'راشد', 'بندر', 'مشعل', 'سالم'];
const LAST = ['العتيبي', 'الحربي', 'القحطاني', 'الدوسري', 'الشمري', 'المطيري', 'السبيعي', 'العنزي'];
const REASONS = ['فحص دوري', 'متابعة نتائج التحاليل', 'صداع متكرر', 'ألم في الظهر', 'استشارة عامة', 'حكة جلدية', 'ألم في الأسنان', 'تطعيم موسمي'];

const RANKS = (years: number, female: boolean): L =>
  years >= 15 ? (female ? { ar: 'استشارية', en: 'Consultant' } : { ar: 'استشاري', en: 'Consultant' }) : years >= 7 ? (female ? { ar: 'أخصائية', en: 'Specialist' } : { ar: 'أخصائي', en: 'Specialist' }) : female ? { ar: 'طبيبة', en: 'Physician' } : { ar: 'طبيب', en: 'Physician' };

/** Hours of the six demo-clinic doctors spread across the day, so the reception timeline is full. */
const C1_HOURS: [string, string][] = [
  ['08:00', '16:00'],
  ['14:00', '22:00'],
  ['09:00', '17:00'],
  ['10:00', '18:00'],
  ['09:00', '20:00'],
  ['12:00', '21:00'],
];
const OTHER_HOURS: [string, string][] = [
  ['09:00', '17:00'],
  ['08:00', '15:00'],
  ['10:00', '20:00'],
  ['16:00', '22:00'],
  ['09:00', '14:00'],
  ['13:00', '21:00'],
];

export function seed(): Db {
  const r = rng(1447);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const round10 = (n: number) => Math.round(n / 10) * 10;
  const now = new Date();
  const t0 = today();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let seq = 10400;
  const code = () => `MW-${++seq}`;
  const stamp = (date: string, time: string, deltaMin = 0) => new Date(at(date, time).getTime() + deltaMin * 60_000).toISOString();

  /* ───── doctors ───── */
  const slugs = new Set<string>();
  const doctors: Doctor[] = DOCTORS.map(([ar, en, g, specialty, c, years], i) => {
    const female = g === 'f';
    const [lo, hi] = FEES[specialty];
    const fee = round10(lo + (hi - lo) * Math.min(1, ((years - 4) / 22) * 0.7 + r() * 0.3));
    const video = r() < VIDEO_CHANCE[specialty];
    const rank = RANKS(years, female);
    const spec = SPECIALTIES.find((s) => s.id === specialty)!;
    const langs: Language[] = r() < 0.15 ? ['ar'] : r() < 0.1 ? ['ar', 'en', 'ur'] : ['ar', 'en'];
    const [from, to] = c === 1 ? C1_HOURS[i] : pick(OTHER_HOURS);
    const schedule: Schedule = { 0: [from, to], 1: [from, to], 2: [from, to], 3: [from, to], 4: [from, to] };
    if (c !== 1 && r() < 0.3) schedule[6] = [from, to];
    if (c === 1) schedule[5] = ['16:00', '22:00'];
    let slug = `dr-${en.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    if (slugs.has(slug)) slug += `-${i + 1}`;
    slugs.add(slug);
    return {
      id: `d${i + 1}`,
      slug,
      name: { ar: `د. ${ar}`, en: `Dr. ${en}` },
      gender: (female ? 'female' : 'male') as Gender,
      title: rank,
      specialty,
      clinicId: `c${c}`,
      years,
      rating: Math.round((4.3 + r() * 0.6) * 10) / 10,
      reviews: 30 + Math.floor(r() * 370),
      fee,
      videoFee: video ? round10(fee * 0.7) : null,
      languages: langs,
      about: { ar: `${rank.ar} ${spec.name.ar} بخبرة تتجاوز ${years} سنة. ${BLURBS[specialty].ar}`, en: `${rank.en} in ${spec.name.en.toLowerCase()} with over ${years} years of experience. ${BLURBS[specialty].en}` },
      nextAvailable: null,
      schedule,
    };
  });
  const doc = (id: string) => doctors.find((d) => d.id === id)!;
  const clinic = (id: string) => clinics.find((c) => c.id === id)!;

  /* ───── reviews ───── */
  const reviews: Review[] = [];
  for (const d of doctors) {
    const n = 4 + Math.floor(r() * 3);
    const used = new Set<number>();
    for (let k = 0; k < n; k++) {
      let ti = Math.floor(r() * REVIEW_TEXTS.length);
      while (used.has(ti)) ti = (ti + 1) % REVIEW_TEXTS.length;
      used.add(ti);
      const x = r();
      reviews.push({ id: `r-${d.id}-${k}`, doctorId: d.id, name: pick(REVIEWERS), rating: x < 0.6 ? 5 : x < 0.9 ? 4 : 3, text: REVIEW_TEXTS[ti], at: addDays(t0, -Math.floor(5 + r() * 140)) });
    }
  }
  reviews.sort((a, b) => b.at.localeCompare(a.at));

  /* ───── other patients: busy slots over the next 14 days ───── */
  const busy: Db['busy'] = {};
  const everySlot = (d: Doctor, date: string) => slotsFor(d, date, [], 0).filter((s) => s.available);
  for (const d of doctors) {
    const p = 0.3 + r() * 0.2;
    busy[d.id] = {};
    for (let i = 0; i < 14; i++) {
      const date = addDays(t0, i);
      if (d.clinicId === 'c1' && i === 0) continue; // today at c1 is real appointments (below)
      const times = everySlot(d, date)
        .filter(() => r() < p)
        .map((s) => s.time);
      if (times.length) busy[d.id][date] = times;
    }
  }

  /* ───── users, family ───── */
  const users: DbUser[] = [
    { id: 'u-hind', name: demoAccounts.patient.name, phone: '+966551234567', role: 'patient', clinicId: null, createdAt: new Date(Date.now() - 300 * 864e5).toISOString() },
    { id: 'u-recep', name: demoAccounts.reception.name, phone: '+966500002222', role: 'reception', clinicId: 'c1', createdAt: new Date(Date.now() - 600 * 864e5).toISOString() },
  ];
  const members: DbMember[] = [
    { id: 'm-hind', userId: 'u-hind', name: 'هند الزهراني', relation: 'self', birthYear: 1991, gender: 'female' },
    { id: 'm-yousef', userId: 'u-hind', name: 'يوسف', relation: 'child', birthYear: 2019, gender: 'male' },
    { id: 'm-fatimah', userId: 'u-hind', name: 'فاطمة الزهراني', relation: 'parent', birthYear: 1962, gender: 'female' },
  ];
  const member = (id: string) => members.find((m) => m.id === id)!;

  /* ───── appointment builder ───── */
  const appointments: DbAppointment[] = [];
  let ext = 0;
  const stranger = (): FamilyMember => {
    const female = r() < 0.5;
    return { id: `m-x${++ext}`, name: `${pick(female ? FIRST_F : FIRST_M)} ${pick(LAST)}`, relation: 'self', birthYear: 1955 + Math.floor(r() * 60), gender: female ? 'female' : 'male' };
  };
  const payFor = (d: Doctor, type: VisitType, method?: PayMethod) => {
    const c = clinic(d.clinicId);
    const m: PayMethod = method ?? (r() < 0.45 ? 'insurance' : pick(['mada', 'mada', 'applepay', 'cash'] as const));
    const insurer: Insurer | undefined = m === 'insurance' ? pick(c.insurers) : undefined;
    return { method: m, ...(insurer ? { insurer, approval: `AP-${1000000 + Math.floor(r() * 8999999)}` } : {}), ...priceFor(d, type, m) };
  };
  function add(o: { d: Doctor; patient: FamilyMember; userId?: string; phone?: string; date: string; time: string; status: Appointment['status']; type?: VisitType; method?: PayMethod; reason?: string; extra?: Partial<Appointment> }): DbAppointment {
    const type: VisitType = o.type ?? 'clinic';
    const a: DbAppointment = {
      id: `a${appointments.length + 1}`,
      userId: o.userId ?? 'u-ext',
      code: code(),
      doctor: doctorRef(o.d),
      clinic: clinicRef(clinic(o.d.clinicId)),
      patient: o.patient,
      contactPhone: o.phone ?? `05${Math.floor(10000000 + r() * 89999999)}`,
      date: o.date,
      time: o.time,
      type,
      reason: o.reason ?? pick(REASONS),
      payment: payFor(o.d, type, o.method),
      status: o.status,
      queueNumber: null,
      cancelReason: null,
      createdAt: stamp(o.date, o.time, -(2 + Math.floor(r() * 9)) * 1440),
      review: null,
      checkedInAt: null,
      startedAt: null,
      ...o.extra,
    };
    appointments.push(a);
    return a;
  }
  const visited = (a: DbAppointment, waitMin: number) => {
    a.checkedInAt = stamp(a.date, a.time, -15);
    a.startedAt = stamp(a.date, a.time, -15 + waitMin);
  };

  /* ───── clinic c1: past week, for the stats screen ───── */
  const c1Docs = doctors.filter((d) => d.clinicId === 'c1');
  for (let back = 6; back >= 1; back--) {
    const date = addDays(t0, -back);
    for (const d of c1Docs) {
      for (const s of everySlot(d, date)) {
        if (r() > 0.12) continue;
        const x = r();
        const a = add({ d, patient: stranger(), date, time: s.time, status: x < 0.8 ? 'completed' : x < 0.93 ? 'no_show' : 'cancelled' });
        if (a.status === 'completed') visited(a, 5 + Math.floor(r() * 35));
        if (a.status === 'cancelled') a.cancelReason = 'تعذّر الحضور';
      }
    }
  }

  /* ───── the demo patient ───── */
  const hind = 'u-hind';
  const hindPhone = '0551234567';
  const taken = new Set<string>(); // `${doctorId}|${date}|${time}`
  const book = (d: Doctor, date: string, time: string) => taken.add(`${d.id}|${date}|${time}`);

  // 1) today, 1–2 hours from now, at c1 (inside the cancellation cut-off on purpose: shows "too late")
  const ceil20 = (m: number) => Math.ceil(m / SLOT_MINUTES) * SLOT_MINUTES;
  let tMin = ceil20(nowMin + 90);
  if (tMin > 23 * 60 + 40) tMin = 23 * 60 + 40;
  while (prayerBreak(fromMin(tMin)) && tMin < 23 * 60 + 40) tMin += SLOT_MINUTES;
  const todayHours = (d: Doctor) => d.schedule[weekday(t0)];
  const fits = (d: Doctor) => {
    const h = todayHours(d);
    return !!h && tMin >= toMin(h[0]) && tMin + SLOT_MINUTES <= toMin(h[1]);
  };
  const todayDoc = c1Docs.find((d) => d.specialty === 'family' && fits(d)) ?? c1Docs.find(fits) ?? doc('d1');
  const todayTime = fromMin(tMin);
  book(todayDoc, t0, todayTime);
  add({ d: todayDoc, patient: member('m-hind'), userId: hind, phone: hindPhone, date: t0, time: todayTime, status: 'booked', method: 'insurance', reason: 'متابعة نتائج التحاليل' });

  // first free, non-busy slot of a doctor on or after `from`
  const firstFree = (d: Doctor, from: string, notBefore = '00:00') => {
    for (let i = 0; i < 21; i++) {
      const date = addDays(from, i);
      const s = slotsFor(d, date, busy[d.id]?.[date] ?? [], Date.now()).find((x) => x.available && x.time >= notBefore && !taken.has(`${d.id}|${date}|${x.time}`));
      if (s) return { date, time: s.time };
    }
    throw new Error('no free slot');
  };

  // 2) in ~5 days, for her son (pediatrics at c1)
  const ped = doc('d3');
  const up = firstFree(ped, addDays(t0, 5), '16:00');
  book(ped, up.date, up.time);
  add({ d: ped, patient: member('m-yousef'), userId: hind, phone: hindPhone, ...up, status: 'booked', method: 'insurance', reason: 'تطعيم وفحص نمو' });

  // 3) completed last week (no review yet)
  const derm = doc('d4');
  let past = addDays(t0, -7);
  while (!derm.schedule[weekday(past)]) past = addDays(past, -1);
  const ps = slotsFor(derm, past, [], 0).find((s) => s.available && s.time >= '11:00')!;
  const done = add({ d: derm, patient: member('m-hind'), userId: hind, phone: hindPhone, date: past, time: ps.time, status: 'completed', method: 'mada', reason: 'حب الشباب' });
  visited(done, 12);
  done.queueNumber = 6;

  // 4) cancelled: her mother's dental visit
  const dent = doc('d5');
  const cx = firstFree(dent, addDays(t0, 3), '10:00');
  add({ d: dent, patient: member('m-fatimah'), userId: hind, phone: hindPhone, ...cx, status: 'cancelled', method: 'cash', reason: 'تنظيف الأسنان', extra: { cancelReason: 'تعارض مع موعد آخر' } });

  /* ───── clinic c1: today's day for the reception timeline ───── */
  const slotsToday = c1Docs.flatMap((d) => everySlot(d, t0).map((s) => ({ d, time: s.time })));
  if (slotsToday.length) {
    const mins = slotsToday.map((s) => toMin(s.time));
    const open = Math.min(...mins);
    const close = Math.max(...mins) + SLOT_MINUTES;
    const anchor = Math.max(open + 60, Math.min(close - 60, nowMin));
    const chosen = slotsToday.filter((s) => !taken.has(`${s.d.id}|${t0}|${s.time}`) && r() < 0.2).sort((a, b) => a.time.localeCompare(b.time) || a.d.id.localeCompare(b.d.id));
    const made = chosen.map((s) => {
      const m = toMin(s.time);
      const status: Appointment['status'] = m <= anchor - 20 ? 'completed' : m <= anchor ? 'in_progress' : m <= anchor + 60 ? 'checked_in' : 'booked';
      return add({ d: s.d, patient: stranger(), date: t0, time: s.time, status, type: r() < 0.12 && s.d.videoFee ? 'video' : 'clinic' });
    });
    const by = (st: Appointment['status']) => made.filter((a) => a.status === st);
    if (!by('in_progress').length && by('completed').length) by('completed').at(-1)!.status = 'in_progress';
    if (!by('checked_in').length) made.find((a) => a.status === 'booked')!.status = 'checked_in';
    const comp = by('completed');
    if (comp.length > 1) comp[Math.min(comp.length - 1, 1)].status = 'no_show';
    let q = 0;
    for (const a of made) {
      if (a.status === 'completed' || a.status === 'in_progress' || a.status === 'checked_in') {
        a.queueNumber = ++q;
        a.checkedInAt = stamp(a.date, a.time, -(10 + Math.floor(r() * 15)));
        if (a.status !== 'checked_in') a.startedAt = stamp(a.date, a.time, Math.floor(r() * 20) - 5);
      }
    }
  }


  return { users, members, clinics, doctors, busy, appointments, reviews, blocks: [], otps: [], seq };
}

