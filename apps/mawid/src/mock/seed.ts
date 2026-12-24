import { rng } from '@pf/core/db';
import { addDays, at, clinicRef, doctorRef, fromMin, priceFor, slotsFor, SLOT_MINUTES, today, toMin, weekday } from '../api/clinic';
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
export const SEED_VERSION = 2;

export const demoAccounts = {
  patient: { phone: '0551234567', name: 'هند الزهراني' },
  reception: { phone: '0500002222', name: 'استقبال مجمع العبيد' },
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
  /** day the data was seeded; a stale database is reseeded so "today" is never empty */
  seedDate: string;
}

const clinics: Clinic[] = [
  { id: 'c1', name: { ar: 'مجمع د. هشام العبيد الطبي', en: 'Dr. Hisham Al-Obaid Medical Complex' }, city: 'riyadh', district: { ar: 'حي الملقا', en: 'Al Malqa' }, rating: 4.7, insurers: ['bupa', 'tawuniya', 'medgulf'], palette: ['#5b4fd6', '#8f86ff'] },
  { id: 'c2', name: { ar: 'عيادات الروضة الأولى', en: 'First Rawdah Clinics' }, city: 'riyadh', district: { ar: 'حي العليا', en: 'Al Olaya' }, rating: 4.6, insurers: ['bupa', 'tawuniya', 'alrajhi_takaful'], palette: ['#0f9d76', '#5fd4b0'] },
  { id: 'c3', name: { ar: 'عيادات د. منى الفريح لطب الأسرة', en: 'Dr. Mona Al-Furaih Family Clinics' }, city: 'riyadh', district: { ar: 'حي النرجس', en: 'Al Narjis' }, rating: 4.5, insurers: ['tawuniya', 'medgulf'], palette: ['#d2453a', '#ff9a8c'] },
  { id: 'c4', name: { ar: 'مجمع د. طارق بن محفوظ الطبي', en: 'Dr. Tariq Bin Mahfouz Medical Complex' }, city: 'jeddah', district: { ar: 'حي الروضة', en: 'Al Rawdah' }, rating: 4.8, insurers: ['bupa', 'tawuniya', 'medgulf', 'alrajhi_takaful'], palette: ['#3b6fd6', '#8fb2ff'] },
  { id: 'c5', name: { ar: 'عيادات د. سامية فلمبان', en: 'Dr. Samia Felemban Clinics' }, city: 'jeddah', district: { ar: 'حي الشاطئ', en: 'Al Shati' }, rating: 4.4, insurers: ['bupa', 'medgulf'], palette: ['#7b4fd6', '#c0a2ff'] },
  { id: 'c6', name: { ar: 'مجمع أبحر الشمالية الطبي', en: 'North Obhur Medical Complex' }, city: 'jeddah', district: { ar: 'حي أبحر الشمالية', en: 'North Obhur' }, rating: 4.6, insurers: ['bupa', 'tawuniya'], palette: ['#0e8aa6', '#7fd6e8'] },
  { id: 'c7', name: { ar: 'مجمع د. عادل البوعينين الطبي', en: 'Dr. Adel Al-Buainain Medical Complex' }, city: 'dammam', district: { ar: 'حي الفيصلية', en: 'Al Faisaliyah' }, rating: 4.5, insurers: ['tawuniya', 'alrajhi_takaful'], palette: ['#c2791f', '#f0c070'] },
  { id: 'c8', name: { ar: 'عيادات شاطئ الدمام', en: 'Dammam Shati Clinics' }, city: 'dammam', district: { ar: 'حي الشاطئ', en: 'Al Shati' }, rating: 4.7, insurers: ['bupa', 'tawuniya', 'medgulf'], palette: ['#b23f8c', '#f09ad0'] },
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

/** list prices per specialty, junior to senior */
const FEES: Record<SpecialtyId, number[]> = {
  family: [138, 175, 230],
  dental: [230, 287.5, 345],
  pediatrics: [287.5, 345, 402.5],
  dermatology: [345, 402.5, 460],
  cardiology: [402.5, 460, 575],
  ophthalmology: [287.5, 345, 460],
  obgyn: [345, 402.5, 517.5],
  orthopedics: [345, 460, 575],
};
const VIDEO_CHANCE: Record<SpecialtyId, number> = { family: 0.9, dental: 0.05, pediatrics: 0.85, dermatology: 0.9, cardiology: 0.7, ophthalmology: 0.15, obgyn: 0.75, orthopedics: 0.2 };

/** board and follow-up focus lines for the doctor profile */
const BOARDS: Record<SpecialtyId, { board: L; focus: L[] }> = {
  family: { board: { ar: 'البورد السعودي لطب الأسرة', en: 'Saudi Board in Family Medicine' }, focus: [{ ar: 'متابعة السكري والضغط.', en: 'Diabetes and blood pressure follow-up.' }, { ar: 'الفحص الدوري وتطعيمات البالغين.', en: 'Checkups and adult vaccines.' }] },
  dental: { board: { ar: 'بكالوريوس طب الأسنان', en: 'Bachelor of Dental Surgery' }, focus: [{ ar: 'حشوات وعلاج جذور.', en: 'Fillings and root canals.' }, { ar: 'تنظيف وتقويم الأسنان.', en: 'Scaling and orthodontics.' }] },
  pediatrics: { board: { ar: 'البورد السعودي لطب الأطفال', en: 'Saudi Board in Pediatrics' }, focus: [{ ar: 'النمو والتطعيمات.', en: 'Growth and vaccines.' }, { ar: 'الربو والحساسية عند الأطفال.', en: 'Childhood asthma and allergy.' }] },
  dermatology: { board: { ar: 'البورد العربي للأمراض الجلدية', en: 'Arab Board in Dermatology' }, focus: [{ ar: 'حب الشباب والأكزيما.', en: 'Acne and eczema.' }, { ar: 'تساقط الشعر وفحص الشامات.', en: 'Hair loss and mole checks.' }] },
  cardiology: { board: { ar: 'البورد السعودي للباطنة وزمالة القلب', en: 'Saudi Board in Internal Medicine, cardiology fellowship' }, focus: [{ ar: 'تخطيط القلب والإيكو.', en: 'ECG and echo.' }, { ar: 'المتابعة بعد القسطرة.', en: 'Post-catheter follow-up.' }] },
  ophthalmology: { board: { ar: 'البورد السعودي لطب العيون', en: 'Saudi Board in Ophthalmology' }, focus: [{ ar: 'المياه البيضاء وجفاف العين.', en: 'Cataracts and dry eye.' }, { ar: 'فحص الشبكية لمرضى السكري.', en: 'Diabetic retina exams.' }] },
  obgyn: { board: { ar: 'البورد السعودي للنساء والولادة', en: 'Saudi Board in Obstetrics and Gynecology' }, focus: [{ ar: 'متابعة الحمل.', en: 'Pregnancy follow-up.' }, { ar: 'اضطرابات الدورة.', en: 'Cycle disorders.' }] },
  orthopedics: { board: { ar: 'البورد السعودي لجراحة العظام', en: 'Saudi Board in Orthopedic Surgery' }, focus: [{ ar: 'آلام الركبة والظهر.', en: 'Knee and back pain.' }, { ar: 'إصابات الملاعب والكسور.', en: 'Sports injuries and fractures.' }] },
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
  { ar: 'تعامل طيب والعيادة مرتبة.', en: 'Kind staff, tidy clinic.' },
  { ar: 'انتظرت ٤٠ دقيقة مع أن موعدي محدد.', en: 'Waited 40 minutes despite a fixed time.' },
  { ar: 'ممتاز', en: 'Excellent' },
];
/** shown with a 2-star rating */
const LOW_REVIEWS: L[] = [
  { ar: 'الكشف كان سريع جداً وما فهمت الخطة.', en: 'The visit was rushed and the plan was unclear.' },
  { ar: 'انتظرت ساعة وما أحد بلغني بالتأخير.', en: 'Waited an hour and nobody mentioned the delay.' },
];
const REVIEWERS = ['أبو سعود', 'هيفاء', 'عبدالرحمن', 'نورة', 'تركي', 'أم ريان', 'سلمان', 'غادة', 'ماجد', 'دانة', 'فيصل', 'لمى', 'سعد', 'أم عبدالله'];

const NAMES_F = ['منيرة سعد العتيبي', 'العنود الحربي', 'ريماس بنت خالد آل مقرن', 'شوق القحطاني', 'أمل عبدالله الدوسري', 'بدور الشمري', 'حصة محمد آل الشيخ', 'مزنة المطيري', 'Maria Santos', 'Fatima Noor Siddiqui', 'الجوهرة عبدالرحمن بن سليمان العبداللطيف'];
const NAMES_M = ['عبدالرحمن فهد السبيعي', 'فيصل العنزي', 'سلمان بن ناصر الهاجري', 'نواف الرشيدي', 'راشد علي آل مسفر', 'بندر الحربي', 'مشعل سعود المالكي', 'سالم باوزير', 'Mohammed Irfan', 'Rajesh Kumar', 'محمود عبدالفتاح السيد'];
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
  const now = new Date();
  const t0 = today();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let seq = 48150;
  const code = () => `MW-${(seq += 1 + Math.floor(r() * 7))}`;
  const stamp = (date: string, time: string, deltaMin = 0) => new Date(at(date, time).getTime() + deltaMin * 60_000).toISOString();

  /* ───── doctors ───── */
  const slugs = new Set<string>();
  const doctors: Doctor[] = DOCTORS.map(([ar, en, g, specialty, c, years], i) => {
    const female = g === 'f';
    const prices = FEES[specialty];
    const level = years >= 15 ? 2 : years >= 8 ? 1 : 0;
    const fee = prices[level];
    const { board, focus } = BOARDS[specialty];
    const note = focus[i % focus.length];
    const since = now.getFullYear() - years;
    const video = r() < VIDEO_CHANCE[specialty];
    const rank = RANKS(years, female);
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
      videoFee: video ? (level ? 230 : 115) : null,
      languages: langs,
      // some profiles are left blank, as real clinic directories are
      about: i % 7 === 4 ? { ar: '', en: '' } : { ar: `${board.ar}، ${since}. ${note.ar}`, en: `${board.en}, ${since}. ${note.en}` },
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
      reviews.push({ id: `r-${d.id}-${k}`, doctorId: d.id, name: pick(REVIEWERS), rating: x < 0.55 ? 5 : x < 0.8 ? 4 : x < 0.92 ? 3 : 2, text: x >= 0.92 ? pick(LOW_REVIEWS) : k === 3 ? { ar: '', en: '' } : REVIEW_TEXTS[ti], at: addDays(t0, -Math.floor(5 + r() * 140)) });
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
    return { id: `m-x${++ext}`, name: pick(female ? NAMES_F : NAMES_M), relation: 'self', birthYear: 1955 + Math.floor(r() * 60), gender: female ? 'female' : 'male' };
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
      contactPhone: o.phone ?? (r() < 0.07 ? '' : `05${Math.floor(10000000 + r() * 89999999)}`),
      date: o.date,
      time: o.time,
      type,
      reason: o.reason ?? (r() < 0.2 ? '' : pick(REASONS)),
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
  // the slot must be inside the doctor's hours; late in the evening it moves to the next open day
  const soonest = fromMin(Math.min(23 * 60 + 40, Math.ceil((nowMin + 90) / SLOT_MINUTES) * SLOT_MINUTES));
  const byFamily = [...c1Docs].sort((a, b) => Number(b.specialty === 'family') - Number(a.specialty === 'family'));
  let first: { d: Doctor; date: string; time: string } | undefined;
  for (let i = 0; !first && i < 14; i++) {
    const date = addDays(t0, i);
    for (const d of byFamily) {
      const s = everySlot(d, date).find((x) => i > 0 || x.time >= soonest);
      if (s) {
        first = { d, date, time: s.time };
        break;
      }
    }
  }
  const { d: todayDoc, date: todayDate, time: todayTime } = first!;
  book(todayDoc, todayDate, todayTime);
  add({ d: todayDoc, patient: member('m-hind'), userId: hind, phone: hindPhone, date: todayDate, time: todayTime, status: 'booked', method: 'insurance', reason: 'متابعة نتائج التحاليل' });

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
    const nextUp = made.find((a) => a.status === 'booked');
    if (!by('checked_in').length && nextUp) nextUp.status = 'checked_in';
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


  return { users, members, clinics, doctors, busy, appointments, reviews, blocks: [], otps: [], seq, seedDate: t0 };
}

