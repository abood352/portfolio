import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import { fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import n from './nabd.module.css';

/* ───────── المراقبات: العيّنات محاكاة، وروابط الزائر تُفحص من متصفحه ───────── */
interface Monitor {
  id: string;
  name: string;
  url: string;
  flaky: number;
  base: number;
  region?: string;
  paused?: boolean;
  sslDays?: number;
  real?: boolean;
}
type Check = { ok: boolean; ms: number; at: number };
type State = 'up' | 'down' | 'degraded' | 'paused' | 'none';
const stateLabel: Record<State, string> = { up: 'تعمل', down: 'متوقفة', degraded: 'فشل متقطع', paused: 'موقوفة مؤقتاً', none: 'لم تُفحص' };
const stateClass = { up: 'ok', down: 'bad', degraded: 'warn', paused: 'off', none: 'off' } as const;
const seedMonitors: Monitor[] = [
  { id: 'm1', name: 'متجر ياسمين · الواجهة', url: 'https://shop.yasmin.example.sy', flaky: 0.004, base: 143, region: 'فرانكفورت' },
  { id: 'm2', name: 'الدفع (callback شركة الدفع)', url: 'https://api.yasmin.example.sy/v1/payments/callback', flaky: 0.04, base: 612, region: 'إسطنبول' },
  { id: 'm3', name: 'لوحة الطلبات', url: 'https://admin.yasmin.example.sy/orders', flaky: 0.01, base: 238, region: 'دبي' },
  { id: 'm4', name: 'تتبّع الشحنات', url: 'https://track.yasmin.example.sy', flaky: 0.02, base: 887 },
  { id: 'm5', name: 'webhook واتساب', url: 'https://api.yasmin.example.sy/v1/webhooks/whatsapp', flaky: 0.02, base: 327, region: 'فرانكفورت' },
  { id: 'm6', name: 'شهادة SSL: mail.yasmin.example.sy', url: 'https://mail.yasmin.example.sy', flaky: 0, base: 96, region: 'فرانكفورت', sslDays: 9 },
  { id: 'm7', name: 'staging', url: 'https://staging.yasmin.example.sy', flaky: 0.05, base: 418, region: 'دبي', paused: true },
];
const SLOTS = 45;
/** Response time that fills a tick to full height. */
const STRIP_MAX = 1200;
const INTERVAL = 60_000;
const TIMEOUT = 8_000;
const fakeHistory = (m: Monitor): Check[] => {
  const now = Date.now();
  return Array.from({ length: SLOTS }, (_, i) => {
    const r = Math.abs(Math.sin((i + 1) * (m.base / 37)));
    return { ok: r > m.flaky * 1.5, ms: Math.round(m.base * (0.7 + r * 0.6)), at: now - (SLOTS - 1 - i) * INTERVAL };
  });
};
const simulate = (m: Monitor): Check => {
  const ok = Math.random() > m.flaky;
  return { ok, ms: ok ? Math.round(m.base * (0.75 + Math.random() * 0.6)) : 0, at: Date.now() };
};

/** Reachability and timing only: a no-cors response is opaque, so there is no HTTP status.
 *  'blocked' means the browser refused to send the request, which says nothing about the site. */
async function probe(url: string): Promise<Check | 'blocked' | 'offline'> {
  if (!navigator.onLine) return 'offline';
  if (location.protocol === 'https:' && url.startsWith('http:')) return 'blocked';
  const origin = new URL(url).origin;
  let blocked = false;
  const onViolation = (e: SecurityPolicyViolationEvent) => {
    if (e.effectiveDirective === 'connect-src' && e.blockedURI.startsWith(origin)) blocked = true;
  };
  document.addEventListener('securitypolicyviolation', onViolation);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  const start = performance.now();
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
    return { ok: true, ms: Math.round(performance.now() - start), at: Date.now() };
  } catch {
    // the violation event is queued and may arrive after the rejection
    await new Promise((r) => setTimeout(r, 60));
    return blocked ? 'blocked' : { ok: false, ms: 0, at: Date.now() };
  } finally {
    clearTimeout(timer);
    document.removeEventListener('securitypolicyviolation', onViolation);
  }
}

type IncStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';
const incLabel: Record<IncStatus, string> = { investigating: 'قيد التحقيق', identified: 'تم تحديد السبب', monitoring: 'قيد المتابعة', resolved: 'تم الحل' };
const nextStatus = (st: IncStatus): IncStatus => (st === 'investigating' ? 'identified' : st === 'identified' ? 'monitoring' : 'resolved');
interface Incident {
  id: string;
  title: string;
  monitor: string;
  monitorName: string;
  sample?: boolean;
  status: IncStatus;
  updates: { at: string; status: IncStatus; text: string }[];
}
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const DAY = 24 * 60;
const note = (min: number, status: IncStatus, text: string) => ({ at: ago(min), status, text });
const seedIncidents: Incident[] = [
  {
    id: 'INC-0158',
    title: 'تأخر webhook واتساب ~4 د',
    monitor: 'm5',
    monitorName: 'webhook واتساب',
    sample: true,
    status: 'monitoring',
    updates: [
      note(97, 'investigating', 'رسائل تأكيد الطلب تصل متأخرة نحو 4 دقائق. الطلبات تُسجَّل كالمعتاد.'),
      note(71, 'identified', 'طابور الإرسال تراكم بعد إعادة تشغيل العامل. شغّلنا عاملاً ثانياً.'),
      note(38, 'monitoring', 'الطابور يتناقص، بقي 212 رسالة. التحديث التالي عند تفريغه.'),
    ],
  },
  {
    id: 'INC-0155',
    title: 'انقطاع لوحة الطلبات 14 دقيقة',
    monitor: 'm3',
    monitorName: 'لوحة الطلبات',
    sample: true,
    status: 'resolved',
    updates: [
      note(9 * DAY + 193, 'investigating', 'لوحة الطلبات لا تفتح لفريق التجهيز. الواجهة والدفع يعملان.'),
      note(9 * DAY + 186, 'identified', 'امتلأ قرص خادم اللوحة بسجلات قديمة. نحذفها ونعيد تشغيل الخدمة.'),
      note(9 * DAY + 179, 'resolved', 'اللوحة تعمل. أضفنا تدويراً يومياً للسجلات.'),
    ],
  },
  {
    id: 'INC-0152',
    title: 'رفض 37 عملية دفع (502)',
    monitor: 'm2',
    monitorName: 'الدفع (callback شركة الدفع)',
    sample: true,
    status: 'resolved',
    updates: [
      note(23 * DAY + 421, 'investigating', 'callback الدفع يعيد 502. بعض الزبائن يرون فشل العملية بعد الخصم.'),
      note(23 * DAY + 398, 'identified', 'آخر نشر غيّر مهلة الاتصال بقاعدة البيانات. أعدنا النسخة السابقة.'),
      note(23 * DAY + 352, 'resolved', 'طابقنا 37 عملية مع كشف شركة الدفع وأكدنا طلباتها يدوياً.'),
    ],
  },
  {
    id: 'INC-0147',
    title: 'انتهت شهادة البريد',
    monitor: 'm6',
    monitorName: 'شهادة SSL: mail.yasmin.example.sy',
    sample: true,
    status: 'resolved',
    updates: [
      note(40 * DAY + 266, 'identified', 'انتهت شهادة mail.yasmin.example.sy. برامج البريد ترفض الاتصال.'),
      note(40 * DAY + 213, 'resolved', 'ركّبنا شهادة صالحة 49 يوماً. التجديد التلقائي لم يُضبط بعد.'),
    ],
  },
];

const when = (iso: string) => new Date(iso).toLocaleString('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
const endOf = (i: Incident) => (i.status === 'resolved' ? i.updates.at(-1)!.at : null);
const minutesOf = (i: Incident) => Math.max(0, Math.round((new Date(endOf(i) ?? Date.now()).getTime() - new Date(i.updates[0].at).getTime()) / 60_000));
/** Arabic counted noun: one, two, 3 to 10 (plural), 11 and up (singular). */
const counted = (k: number, one: string, two: string, few: string, many: string) => (k === 1 ? one : k === 2 ? two : k <= 10 ? `${k} ${few}` : `${k} ${many}`);
const duration = (min: number) => {
  if (min < 1) return 'أقل من دقيقة';
  if (min < 60) return counted(min, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
  if (min < DAY) return `${Math.floor(min / 60)} س ${min % 60} د`;
  return counted(Math.round(min / DAY), 'يوم واحد', 'يومان', 'أيام', 'يوماً');
};
const shareText = (i: Incident, page: string) =>
  [
    `${page}: ${i.title} (${i.id})`,
    `الحالة: ${incLabel[i.status]}`,
    `الخدمة: ${i.monitorName}`,
    `البداية: ${when(i.updates[0].at)}`,
    `المدة: ${duration(minutesOf(i))}${i.status === 'resolved' ? '' : ' حتى الآن'}`,
    `آخر تحديث: ${i.updates.at(-1)!.text}`,
  ].join('\n');

function downloadCsv(incidents: Incident[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // a leading =,+,-,@ would run as a formula in spreadsheet apps
    return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const rows = [['رقم', 'خدمة', 'بداية', 'نهاية', 'مدة بالدقائق'], ...incidents.map((i) => [i.id, i.monitorName, when(i.updates[0].at), endOf(i) ? when(endOf(i)!) : 'مفتوحة', minutesOf(i)])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nabd-incidents.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const plans = [
  { id: 'free', name: 'مجاني', price: 0, monitors: 3, interval: 'كل 5 دقائق' },
  { id: 'pro', name: 'احترافي', price: 19, monitors: 25, interval: 'كل دقيقة' },
  { id: 'team', name: 'فرق', price: 59, monitors: 100, interval: 'كل 30 ثانية' },
] as const;
type PlanId = (typeof plans)[number]['id'];

const docs = [
  { id: 'start', title: 'أول مراقبة', body: 'أضف رابط موقعك أو واجهتك البرمجية من «مراقبة جديدة». يبدأ الفحص فوراً ثم يتكرر كل 60 ثانية ما دامت الصفحة مفتوحة. المهلة 8 ثوانٍ. سطر الأوامر أدناه مثال.', code: '# مثال\nnabd monitors create \\\n  --name "متجر ياسمين" \\\n  --url https://shop.yasmin.example.sy \\\n  --interval 60s' },
  { id: 'monitors', title: 'أنواع المراقبات', body: 'الفحص من المتصفح يقيس الوصول وزمن الاستجابة فقط. لا يقرأ رمز HTTP ولا محتوى الصفحة ولا شهادة SSL.' },
  { id: 'alerts', title: 'قنوات التنبيه', body: 'شرط التنبيه: فشل فحصين متتاليين. القنوات: البريد وTelegram وSMS وWebhook. إرسال التنبيهات غير متاح حالياً، والطلب أدناه يوضح شكل Webhook.', code: '# مثال\nPOST https://hooks.example.sy/nabd\n{\n  "monitor": "الدفع",\n  "status": "down",\n  "http": 502\n}' },
  { id: 'status', title: 'صفحات الحالة', body: 'صفحة تعرض حالة خدماتك وسجل الحوادث. غيّر اسم الصفحة من أعلاها، وانسخ ملخص أي حادثة لإرساله عبر واتساب.' },
  { id: 'api', title: 'الواجهة البرمجية', body: 'مثال لشكل REST API: إنشاء المراقبات، قراءة زمن الاستجابة، وفتح الحوادث وإغلاقها.', code: '# مثال\ncurl https://api.nabd.example/v1/monitors \\\n  -H "Authorization: Bearer $NABD_KEY"' },
  { id: 'incidents', title: 'إدارة الحوادث', body: 'افتح حادثة عند تعطل خدمة، وانشر في كل تحديث ما حدث ومن تأثر والخطوة التالية. أغلقها عند الحل. تقرير CSV يعطي رقم كل حادثة وخدمتها وبدايتها ونهايتها ومدتها.' },
];

const SEED_PAGE_NAME = 'متجر ياسمين';

const pages = ['home', 'pricing', 'docs', 'status', 'app', 'monitor', 'incidents'] as const;
type Page = (typeof pages)[number];
const appPages: Page[] = ['app', 'monitor', 'incidents'];

export default function Nabd() {
  const { page, param, go, href } = useRoute('nabd', pages, 'home');
  const [monitors, setMonitors] = usePersisted('nabd:monitors3', seedMonitors);
  const [plan, setPlan] = usePersisted<PlanId>('nabd:plan', 'pro');
  const [incidents, setIncidents] = usePersisted('nabd:incidents3', seedIncidents);
  const [history, setHistory] = usePersisted<Record<string, Check[]>>('nabd:history3', () => Object.fromEntries(seedMonitors.map((m) => [m.id, fakeHistory(m)])));
  const [pageName, setPageName] = usePersisted('nabd:pagename', SEED_PAGE_NAME);
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  const [checking, setChecking] = useState<Record<string, boolean>>({});
  const [undo, setUndo] = useState<null | { text: string; restore: () => void }>(null);
  const [dialog, setDialog] = useState<null | 'monitor' | 'incident' | 'delete'>(null);
  const [toast, show] = useToast();
  const monitorsRef = useRef(monitors);
  monitorsRef.current = monitors;
  const inflight = useRef(new Set<string>());
  const doc = docs.find((d) => d.id === param) ?? docs[0];
  const mon = monitors.find((m) => m.id === param);
  const shownName = pageName.trim() || 'صفحة الحالة';
  useTitle(page === 'docs' ? `${doc.title} · وثائق نبض` : page === 'monitor' && mon ? `${mon.name} · نبض` : page === 'status' ? `حالة الخدمات · ${shownName}` : 'نبض · مراقبة المواقع وصفحات الحالة');

  const record = (id: string, check: Check) => setHistory((h) => ({ ...h, [id]: [...(h[id] ?? []), check].slice(-SLOTS) }));
  const runCheck = async (m: Monitor) => {
    if (!m.real) return record(m.id, simulate(m));
    if (inflight.current.has(m.id)) return;
    inflight.current.add(m.id);
    setChecking((c) => ({ ...c, [m.id]: true }));
    const result = await probe(m.url);
    inflight.current.delete(m.id);
    setChecking((c) => ({ ...c, [m.id]: false }));
    if (result === 'offline') return show('لا اتصال بالشبكة، لم يُسجَّل الفحص', 'err');
    setBlocked((b) => ({ ...b, [m.id]: result === 'blocked' }));
    if (result !== 'blocked') record(m.id, result);
  };
  const runRef = useRef(runCheck);
  runRef.current = runCheck;

  useEffect(() => {
    // write the seeded data once, so its times survive a reload
    setHistory((h) => ({ ...h }));
    setIncidents((all) => [...all]);
    monitorsRef.current.filter((m) => m.real && !m.paused).forEach((m) => void runRef.current(m));
    const timer = setInterval(() => monitorsRef.current.filter((m) => !m.paused).forEach((m) => void runRef.current(m)), INTERVAL);
    return () => clearInterval(timer);
  }, [setHistory, setIncidents]);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);

  useStartBlank(() => {
    const own = monitors.filter((m) => m.real);
    setMonitors(own);
    setIncidents((all) => all.filter((i) => !i.sample));
    setHistory((h) => Object.fromEntries(own.map((m) => [m.id, h[m.id] ?? []])));
    setPageName((name) => (name === SEED_PAGE_NAME ? '' : name));
    setUndo(null);
    setDialog(null);
    if (page === 'monitor') go('app');
  });

  const status = (id: string): State => {
    if (monitors.find((m) => m.id === id)?.paused) return 'paused';
    const last = (history[id] ?? []).slice(-2);
    if (!last.length) return 'none';
    return last.length === 2 && last.every((c) => !c.ok) ? 'down' : last.at(-1)!.ok ? 'up' : 'degraded';
  };
  const uptime = (id: string) => {
    const h = history[id] ?? [];
    return h.length ? `${fmt((h.filter((c) => c.ok).length / h.length) * 100, 2)}%` : 'لا بيانات';
  };
  const avgMs = (id: string) => {
    const ok = (history[id] ?? []).filter((c) => c.ok);
    return ok.length ? `${Math.round(ok.reduce((a, c) => a + c.ms, 0) / ok.length)}ms` : 'لا بيانات';
  };
  const anyDown = monitors.some((m) => status(m.id) === 'down');
  const active = incidents.filter((i) => i.status !== 'resolved');
  const past = incidents.filter((i) => i.status === 'resolved');
  const limit = plans.find((p) => p.id === plan)!.monitors;
  const inApp = appPages.includes(page);
  const anyFlaky = monitors.some((m) => status(m.id) === 'degraded');
  const headline = !monitors.length ? 'لا خدمات مراقَبة' : anyDown ? 'خدمة متوقفة' : anyFlaky ? 'فشل متقطع في بعض الخدمات' : monitors.every((m) => status(m.id) === 'none' || status(m.id) === 'paused') ? 'بانتظار أول فحص' : 'كل الأنظمة تعمل';

  const removeMonitor = (m: Monitor) => {
    const at = monitors.findIndex((x) => x.id === m.id);
    setMonitors((all) => all.filter((x) => x.id !== m.id));
    setUndo({ text: `حُذفت مراقبة «${m.name}»`, restore: () => setMonitors((all) => [...all.slice(0, at), m, ...all.slice(at)]) });
    go('app');
  };
  const removeIncident = (i: Incident) => {
    const at = incidents.findIndex((x) => x.id === i.id);
    setIncidents((all) => all.filter((x) => x.id !== i.id));
    setUndo({ text: `حُذفت الحادثة ${i.id}`, restore: () => setIncidents((all) => [...all.slice(0, at), i, ...all.slice(at)]) });
  };
  const copyIncident = (i: Incident) => {
    const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(shareText(i, shownName)).then(() => show('نُسخ الملخص'), failed);
  };

  const L = ({ to, p, children, className, current, then }: { to: Page; p?: string; children: ReactNode; className?: string; current?: boolean; then?: () => void }) => (
    <Link to={href(to, p)} go={() => (go(to, p), then?.())} className={className} current={current ?? (page === to && (!p || p === param))}>
      {children}
    </Link>
  );
  const Logo = () => (
    <L to="home" className={n.logo} current={false}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="4" fill="var(--accent)" />
        <path d="M3 17h6l2-4 3 8 3-14 3 10h5" fill="none" stroke="var(--accent-contrast)" strokeWidth="2" />
      </svg>
      نبض
    </L>
  );

  const addIncidentUpdate = (id: string, st: IncStatus, text: string) => {
    setIncidents((all) => all.map((i) => (i.id === id ? { ...i, status: st, updates: [...i.updates, { at: new Date().toISOString(), status: st, text }] } : i)));
    show(st === 'resolved' ? 'أُغلقت الحادثة' : 'نُشر التحديث على صفحة الحالة');
  };

  const count = (st: State) => monitors.filter((m) => status(m.id) === st).length;
  const summary = (['up', 'degraded', 'down', 'paused', 'none'] as State[])
    .filter((st) => count(st))
    .map((st) => `${count(st)} ${stateLabel[st]}`)
    .join('، ');
  const tone = anyDown ? n.bad : active.length || anyFlaky ? n.warn : monitors.some((m) => status(m.id) === 'up') ? n.ok : n.off;
  const noMonitors = (
    <div className={`${n.line} ${n.spread}`}>
      <span>لا مراقبات بعد.</span>
      <L to="app" className={n.textBtn} current={false} then={() => setDialog('monitor')}>
        أضف رابطاً
      </L>
    </div>
  );
  const failures = mon ? (history[mon.id] ?? []).filter((c) => !c.ok).reverse() : [];

  return (
    <div className={n.theme}>
      {!inApp && (
        <header className={n.nav}>
          <div className={n.navIn}>
            <Logo />
            <nav className={n.links} aria-label="القائمة">
              <L to="home">المنتج</L>
              <L to="pricing">الأسعار</L>
              <L to="docs" current={page === 'docs'}>
                الوثائق
              </L>
              <L to="status">صفحة الحالة</L>
            </nav>
            <L to="app" className={`${n.btn} ${n.navEnd}`} current={false}>
              لوحتي
            </L>
          </div>
        </header>
      )}

      {page === 'home' && (
        <main className={n.column}>
          <header className={n.intro}>
            <h1>مراقبة المواقع وصفحة حالة لعملائك</h1>
            <L to="app" className={n.btnPrimary} current={false} then={() => setDialog('monitor')}>
              أضف رابطك <Icon name="arrowL" size={16} />
            </L>
          </header>

          <section>
            <div className={n.groupHead}>
              <h2>{headline}</h2>
              <span>فحص كل 60 ثانية</span>
            </div>
            <div className={n.group}>
              {!monitors.length && noMonitors}
              {monitors.map((m) => (
                <L key={m.id} to="monitor" p={m.id} className={n.line} current={false}>
                  <MonitorLine m={m} history={history[m.id] ?? []} status={status(m.id)} uptime={uptime(m.id)} />
                </L>
              ))}
            </div>
          </section>

          <section>
            <div className={n.groupHead}>
              <h2>ما يُفحص ومتى تُنبَّه</h2>
            </div>
            <dl className={n.group}>
              {[
                ['قنوات التنبيه', 'البريد وTelegram وSMS وWebhook، بعد فشل فحصين متتاليين'],
                ['أماكن الفحص', 'فرانكفورت، إسطنبول، دبي'],
                ['شهادة SSL', 'تُفحص يومياً، والتنبيه حين يبقى 14 يوماً أو أقل'],
                ['زمن الاستجابة', 'مع كل فحص، والمهلة 8 ثوانٍ'],
                ['كلمة مفتاحية', 'التنبيه عند اختفاء النص من الصفحة'],
              ].map(([k, v]) => (
                <div key={k} className={n.pair}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </main>
      )}

      {page === 'pricing' && (
        <main className={n.column}>
          <Pricing current={plan} used={monitors.length} onPick={(id) => (setPlan(id), show(`فُعّلت خطة «${plans.find((p) => p.id === id)!.name}»`), go('app'))} />
        </main>
      )}

      {page === 'docs' && (
        <main className={n.docs}>
          <nav className={`${n.group} ${n.docNav}`} aria-label="مقالات الوثائق">
            {docs.map((d) => (
              <L key={d.id} to="docs" p={d.id} current={d.id === doc.id}>
                {d.title}
              </L>
            ))}
          </nav>
          <article className={n.article} key={doc.id}>
            <h1>{doc.title}</h1>
            <p>{doc.body}</p>
            {doc.code && <pre className={n.code}>{doc.code}</pre>}
            <div className={n.pager}>
              {(() => {
                const i = docs.indexOf(doc);
                return (
                  <>
                    {i > 0 ? (
                      <L to="docs" p={docs[i - 1].id} className={n.link} current={false}>
                        → {docs[i - 1].title}
                      </L>
                    ) : (
                      <span />
                    )}
                    {i < docs.length - 1 && (
                      <L to="docs" p={docs[i + 1].id} className={n.link} current={false}>
                        {docs[i + 1].title} ←
                      </L>
                    )}
                  </>
                );
              })()}
            </div>
          </article>
        </main>
      )}

      {page === 'status' && (
        <main className={n.column}>
          <div className={n.spread}>
            <label className={n.pageName}>
              <span>اسم الصفحة</span>
              <input value={pageName} maxLength={40} onChange={(e) => setPageName(e.target.value)} />
            </label>
            <span className={n.muted}>
              بإدارة نبض
            </span>
          </div>
          <div className={`${n.group} ${n.banner} ${tone}`}>
            <Icon name={anyDown || anyFlaky || active.length ? 'alert' : 'check'} size={22} />
            {active.length ? active[0].title : headline}
          </div>
          {active.map((i) => (
            <section key={i.id}>
              <div className={n.groupHead}>
                <h2>{i.title}</h2>
                <span>
                  {i.id} · {i.monitorName}
                </span>
              </div>
              <div className={`${n.group} ${n.pad}`}>
                <Timeline incident={i} />
                <button className={n.textBtn} onClick={() => copyIncident(i)}>
                  نسخ للواتساب
                </button>
              </div>
            </section>
          ))}
          <section>
            <div className={n.groupHead}>
              <h2>الخدمات</h2>
              <span>آخر {SLOTS} فحصاً</span>
            </div>
            <div className={n.group}>
              {!monitors.length && noMonitors}
              {monitors.map((m) => (
                <div key={m.id} className={n.line}>
                  <MonitorLine m={m} history={history[m.id] ?? []} status={status(m.id)} uptime={uptime(m.id)} />
                </div>
              ))}
            </div>
          </section>
          <section>
            <div className={n.groupHead}>
              <h2>الحوادث السابقة</h2>
            </div>
            <div className={n.group}>
              {past.length === 0 && <p className={n.line}>لا حوادث سابقة.</p>}
              {past.map((i) => (
                <div key={i.id} className={n.line}>
                  <b>{i.title}</b>
                  <p>{i.updates.at(-1)?.text}</p>
                  <span className={n.meta}>
                    {i.id} · {when(i.updates[0].at)} · {duration(minutesOf(i))}
                  </span>
                  <button className={n.textBtn} onClick={() => copyIncident(i)}>
                    نسخ للواتساب
                  </button>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      {inApp && (
        <div className={n.app}>
          <aside className={n.side}>
            <div className={n.sideLogo}>
              <Logo />
            </div>
            <nav className={n.sideNav} aria-label="أقسام اللوحة">
              <L to="app" current={page === 'app' || page === 'monitor'}>
                <Icon name="activity" /> <span>المراقبات</span>
              </L>
              <L to="incidents">
                <Icon name="alert" /> <span>الحوادث</span> {active.length > 0 && <em>{active.length}</em>}
              </L>
              <L to="status" current={false}>
                <Icon name="globe" /> <span>صفحة الحالة</span>
              </L>
              <L to="pricing" current={false}>
                <Icon name="card" />{' '}
                <span>
                  الخطة<span className={n.hideSm}>: {plans.find((p) => p.id === plan)!.name}</span>
                </span>
              </L>
              <L to="docs" current={false}>
                <Icon name="doc" /> <span>الوثائق</span>
              </L>
            </nav>
          </aside>
          <main className={n.appMain} key={page + param}>
            {page === 'app' && (
              <>
                <div className={n.appHead}>
                  <h1>المراقبات</h1>
                  <button className={n.btnPrimary} onClick={() => setDialog('monitor')} disabled={monitors.length >= limit}>
                    <Icon name="plus" size={16} /> مراقبة جديدة
                  </button>
                </div>
                <p className={n.summary}>
                  {summary && <b>{summary}. </b>}
                  {monitors.length} من {limit} في خطتك، فحص كل 60 ثانية.
                  {monitors.length >= limit ? ' بلغت حد الخطة.' : ''}
                </p>
                <div className={n.monTable}>
                  {!monitors.length && noMonitors}
                  {monitors.map((m) => (
                    <L key={m.id} to="monitor" p={m.id} className={n.monRow} current={false}>
                      <span className={n.who}>
                        <Dot state={status(m.id)} />
                        <span>
                          <b className={n.monName}>{m.name}</b>
                          <span className={n.monUrl} dir="ltr">
                            {m.url}
                          </span>
                          {m.sslDays !== undefined && <span className={n.meta}>الشهادة تنتهي بعد {m.sslDays} أيام</span>}
                        </span>
                      </span>
                      <span className={n.strip}>
                        <Bars history={history[m.id] ?? []} height={24} />
                      </span>
                      <span className={`${n.mono} ${n.col}`}>{avgMs(m.id)}</span>
                      <span className={`${n.mono} ${n.col}`}>{uptime(m.id)}</span>
                      <span className={`${n.word} ${n[stateClass[status(m.id)]]}`}>{stateLabel[status(m.id)]}</span>
                    </L>
                  ))}
                </div>
                <div className={n.notice}>
                  <span>ارتفاع الشرطة هو زمن الاستجابة. العلامة تحت الخط فحص فاشل.</span>
                  <button className={n.textBtn} onClick={() => downloadCsv(incidents)} disabled={!incidents.length}>
                    تقرير الحوادث CSV
                  </button>
                </div>
              </>
            )}

            {page === 'monitor' &&
              (mon ? (
                <>
                  <p className={n.crumb}>
                    <L to="app" className={n.link} current={false}>
                      المراقبات
                    </L>
                  </p>
                  <div className={n.appHead}>
                    <div className={n.titleBlock}>
                      <h1>{mon.name}</h1>
                      <p dir="ltr" className={n.address}>
                        {mon.url}
                      </p>
                    </div>
                    <div className={n.actions}>
                      <button className={n.btnPrimary} disabled={mon.paused || checking[mon.id]} onClick={() => void runCheck(mon)}>
                        {checking[mon.id] ? 'جارٍ الفحص' : 'افحص الآن'}
                      </button>
                      <button className={n.btn} onClick={() => setMonitors((all) => all.map((x) => (x.id === mon.id ? { ...x, paused: !x.paused } : x)))}>
                        {mon.paused ? 'استأنف' : 'أوقف مؤقتاً'}
                      </button>
                      <button className={n.btn} onClick={() => setDialog('incident')}>
                        فتح حادثة
                      </button>
                    </div>
                  </div>
                  {mon.real && <p className={n.notice}>من متصفحك: وصول وزمن فقط، لا رمز HTTP</p>}
                  {blocked[mon.id] && (
                    <p className={`${n.notice} ${n.bad}`} role="alert">
                      المتصفح منع الاتصال بهذا الرابط (سياسة أمان الموقع أو رابط http). لم تُسجَّل نتيجة.
                    </p>
                  )}
                  <dl className={n.group}>
                    <div className={n.pair}>
                      <dt>الحالة</dt>
                      <dd className={`${n.who} ${n[stateClass[status(mon.id)]]}`}>
                        <Dot state={status(mon.id)} /> {stateLabel[status(mon.id)]}
                      </dd>
                    </div>
                    {[
                      ['التوفر', uptime(mon.id)],
                      ['متوسط الاستجابة', avgMs(mon.id)],
                      mon.sslDays !== undefined ? ['انتهاء الشهادة', `بعد ${mon.sslDays} أيام`] : ['مكان الفحص', mon.real ? 'متصفحك' : (mon.region ?? 'غير محدد')],
                    ].map(([k, v]) => (
                      <div key={k} className={n.pair}>
                        <dt>{k}</dt>
                        <dd className={n.num}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <section>
                    <div className={n.groupHead}>
                      <h2>زمن الاستجابة</h2>
                    </div>
                    <div className={`${n.group} ${n.pad}`}>
                      <ResponseChart history={history[mon.id] ?? []} />
                      <Bars history={history[mon.id] ?? []} height={36} />
                    </div>
                  </section>
                  <section>
                    <div className={n.groupHead}>
                      <h2>الفحوص الفاشلة</h2>
                      <span>من آخر {SLOTS} فحصاً</span>
                    </div>
                    <ul className={n.group}>
                      {!failures.length && <li className={n.line}>لا فحص فاشلاً.</li>}
                      {failures.map((c, k) => (
                        <li key={k} className={`${n.line} ${n.spread}`}>
                          <span className={n.bad}>لم يستجب</span>
                          <span className={n.meta}>{when(new Date(c.at).toISOString())}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <div className={n.group}>
                    <button className={`${n.line} ${n.dangerRow}`} onClick={() => setDialog('delete')}>
                      احذف المراقبة
                    </button>
                  </div>
                </>
              ) : (
                <div className={`${n.group} ${n.line} ${n.spread}`}>
                  <span>لا مراقبة بهذا الرابط.</span>
                  <L to="app" className={n.textBtn} current={false}>
                    اعرض المراقبات
                  </L>
                </div>
              ))}

            {page === 'incidents' && (
              <>
                <div className={n.appHead}>
                  <h1>الحوادث</h1>
                  <button className={n.btnPrimary} onClick={() => setDialog('incident')} disabled={!monitors.length}>
                    <Icon name="plus" size={16} /> حادثة جديدة
                  </button>
                </div>
                {!monitors.length && <p className={n.summary}>أضف مراقبة قبل فتح حادثة.</p>}
                <div className={n.group}>
                  {incidents.length === 0 && (
                    <div className={`${n.line} ${n.spread}`}>
                      <span>لا حوادث.</span>
                      <button className={n.textBtn} onClick={() => setDialog('incident')} disabled={!monitors.length}>
                        افتح حادثة
                      </button>
                    </div>
                  )}
                  {incidents.map((i) => (
                    <IncidentRow key={i.id} incident={i} onUpdate={(st, text) => addIncidentUpdate(i.id, st, text)} onCopy={() => copyIncident(i)} onRemove={() => removeIncident(i)} />
                  ))}
                </div>
              </>
            )}
          </main>
        </div>
      )}

      {!inApp && (
        <footer className={n.foot}>
          <span>© نبض · مراقبة المواقع وصفحات الحالة</span>
          <span>الروابط التي تضيفها تُفحص من متصفحك. إرسال التنبيهات غير متاح حالياً.</span>
        </footer>
      )}

      {dialog === 'delete' && mon && (
        <Dialog title="حذف المراقبة" onClose={() => setDialog(null)}>
          <p>تُحذف «{mon.name}» من القائمة ومن صفحة الحالة.</p>
          <div className={n.actions}>
            <button
              className={n.btnDanger}
              onClick={() => {
                setDialog(null);
                removeMonitor(mon);
              }}
            >
              احذف
            </button>
            <button className={n.btn} onClick={() => setDialog(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'monitor' && (
        <AddMonitor
          onClose={() => setDialog(null)}
          onAdd={(name, url) => {
            const m: Monitor = { id: uid(), name, url, flaky: 0, base: 0, real: true };
            setMonitors((all) => [...all, m]);
            setDialog(null);
            show(`بدأت مراقبة ${new URL(url).hostname}`);
            go('monitor', m.id);
            void runCheck(m);
          }}
        />
      )}
      {dialog === 'incident' && (
        <NewIncident
          monitors={monitors}
          initial={mon?.id}
          onClose={() => setDialog(null)}
          onCreate={(title, monitor, text) => {
            const target = monitors.find((m) => m.id === monitor);
            if (!target) return;
            setIncidents((all) => {
              const num = Math.max(158, ...all.map((i) => Number(i.id.slice(4)) || 0)) + 1;
              return [{ id: `INC-${String(num).padStart(4, '0')}`, title, monitor, monitorName: target.name, sample: !target.real, status: 'investigating', updates: [{ at: new Date().toISOString(), status: 'investigating', text }] }, ...all];
            });
            setDialog(null);
            show('فُتحت الحادثة وظهرت على صفحة الحالة');
            go('incidents');
          }}
        />
      )}
      {undo && (
        <div className={n.undo} role="status">
          <span>{undo.text}</span>
          <button
            onClick={() => {
              undo.restore();
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}

/** Calibrated strip: tick height is response time, a failed check is a missed beat. */
function Bars({ history, height }: { history: Check[]; height: number }) {
  const slots = [...Array(Math.max(0, SLOTS - history.length)).fill(null), ...history] as (Check | null)[];
  return (
    <span className={n.bars} style={{ height }} aria-hidden="true">
      {slots.map((c, i) => (
        <i key={i} className={c ? (c.ok ? n.beat : n.miss) : undefined} title={c ? (c.ok ? `${c.ms}ms` : 'فشل') : 'لا بيانات'}>
          {c?.ok && <b style={{ height: `${Math.max(8, Math.min(100, (c.ms / STRIP_MAX) * 100))}%` }} />}
        </i>
      ))}
    </span>
  );
}

function Dot({ state }: { state: State }) {
  return <i className={`${n.dot} ${state === 'up' ? '' : state === 'degraded' ? n.dotWarn : state === 'down' ? n.dotDown : n.dotOff}`} aria-hidden="true" />;
}

function MonitorLine({ m, history, status, uptime }: { m: Monitor; history: Check[]; status: State; uptime: string }) {
  return (
    <>
      <span className={n.spread}>
        <span className={n.who}>
          <Dot state={status} />
          <b className={n.monName}>{m.name}</b>
        </span>
        <span className={`${n.word} ${n[stateClass[status]]}`}>{stateLabel[status]}</span>
      </span>
      <span className={n.spread}>
        <Bars history={history} height={24} />
        <span className={`${n.mono} ${n.meta}`}>{uptime}</span>
      </span>
    </>
  );
}

/** Response time on ECG paper: a vertical rule every 5 checks, a horizontal one every 100ms. */
function ResponseChart({ history }: { history: Check[] }) {
  const w = 440;
  const h = 160;
  const good = history.filter((c) => c.ok);
  if (good.length < 2) return <p className={n.muted}>يظهر المنحنى بعد فحصين ناجحين.</p>;
  const peak = Math.max(...good.map((c) => c.ms));
  const step = peak <= 1500 ? 100 : peak <= 4000 ? 500 : 1000;
  const max = Math.ceil((peak * 1.1) / step) * step;
  const first = SLOTS - history.length;
  const x = (i: number) => ((first + i) / (SLOTS - 1)) * w;
  const y = (ms: number) => h - (ms / max) * h;
  // the trace breaks wherever a check failed
  let path = '';
  history.forEach((c, i) => {
    if (c.ok) path += `${i > 0 && history[i - 1].ok ? 'L' : 'M'}${x(i)},${y(c.ms)} `;
  });
  return (
    <figure className={n.chart}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`منحنى زمن الاستجابة، أعلى قيمة ${peak}ms`}>
        {Array.from({ length: max / step + 1 }, (_, k) => (
          <line key={`h${k}`} className={n.rule} x1="0" x2={w} y1={y(k * step)} y2={y(k * step)} />
        ))}
        {Array.from({ length: Math.floor((SLOTS - 1) / 5) + 1 }, (_, k) => (
          <line key={`v${k}`} className={n.rule} x1={w - (k * 5 * w) / (SLOTS - 1)} x2={w - (k * 5 * w) / (SLOTS - 1)} y1="0" y2={h} />
        ))}
        <path className={n.trace} d={path} />
        {history.map((c, i) => (c.ok ? null : <line key={i} className={n.lost} x1={x(i)} x2={x(i)} y1={h - 10} y2={h} />))}
      </svg>
      <figcaption>
        <span>أقدم فحص: {when(new Date(history[0].at).toISOString())}</span>
        <span>
          المربع: 5 فحوص × {step}ms، السقف {max}ms
        </span>
        <span>الآن</span>
      </figcaption>
    </figure>
  );
}

function Timeline({ incident: i }: { incident: Incident }) {
  return (
    <ol className={n.timeline}>
      {[...i.updates].reverse().map((u, k) => (
        <li key={k}>
          <b>{incLabel[u.status]}</b>: {u.text}
          <span className={n.meta}>{when(u.at)}</span>
        </li>
      ))}
    </ol>
  );
}

function IncidentRow({ incident: i, onUpdate, onCopy, onRemove }: { incident: Incident; onUpdate: (st: IncStatus, text: string) => void; onCopy: () => void; onRemove: () => void }) {
  const [open, setOpen] = useState(i.status !== 'resolved');
  const [text, setText] = useState('');
  const [st, setSt] = useState<IncStatus>(nextStatus(i.status));
  return (
    <div className={n.incident}>
      <button type="button" className={`${n.line} ${n.incHead}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={n.spread}>
          <b>{i.title}</b>
          <span className={`${n.word} ${i.status === 'resolved' ? n.ok : i.status === 'monitoring' ? n.info : n.warn}`}>{incLabel[i.status]}</span>
        </span>
        <span className={n.meta}>
          {i.monitorName} · آخر تحديث {when(i.updates.at(-1)!.at)}
        </span>
      </button>
      {open && (
        <div className={n.pad}>
          <span className={n.meta}>
            {i.id} · المدة {duration(minutesOf(i))}
          </span>
          <Timeline incident={i} />
          <div className={n.actions}>
            <button className={n.textBtn} onClick={onCopy}>
              نسخ للواتساب
            </button>
            <button className={n.textBtn} onClick={onRemove}>
              احذف الحادثة
            </button>
          </div>
          {i.status !== 'resolved' && (
            <form
              className={n.form}
              onSubmit={(e) => {
                e.preventDefault();
                if (!text.trim()) return;
                onUpdate(st, text.trim());
                setSt(nextStatus(st));
                setText('');
              }}
            >
              <div className={n.seg}>
                {(['identified', 'monitoring', 'resolved'] as IncStatus[]).map((x) => (
                  <button type="button" key={x} aria-pressed={st === x} onClick={() => setSt(x)}>
                    {incLabel[x]}
                  </button>
                ))}
              </div>
              <div className={n.inline}>
                <input className={n.input} aria-label="نص التحديث" placeholder="ماذا حدث؟ ماذا نفعل الآن؟" value={text} onChange={(e) => setText(e.target.value)} />
                <button className={n.btnPrimary} disabled={!text.trim()}>
                  نشر
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function AddMonitor({ onClose, onAdd }: { onClose: () => void; onAdd: (name: string, url: string) => void }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('https://');
  const valid = useMemo(() => {
    try {
      const u = new URL(url);
      return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
    } catch {
      return false;
    }
  }, [url]);
  return (
    <Dialog title="مراقبة جديدة" onClose={onClose}>
      <form
        className={n.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onAdd(name.trim() || new URL(url).hostname, url);
        }}
      >
        <label className={n.field}>
          <span>الرابط</span>
          <input className={n.input} dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className={n.field}>
          <span>الاسم (اختياري)</span>
          <input className={n.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: صفحة الدفع" />
        </label>
        {!valid && url.length > 8 && <p className={n.bad}>أدخل رابطاً كاملاً يبدأ بـhttps://</p>}
        <div className={n.actions}>
          <button className={n.btnPrimary} disabled={!valid}>
            ابدأ المراقبة
          </button>
          <button type="button" className={n.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function NewIncident({ monitors, initial, onClose, onCreate }: { monitors: Monitor[]; initial?: string; onClose: () => void; onCreate: (title: string, monitor: string, text: string) => void }) {
  const [title, setTitle] = useState('');
  const [monitor, setMonitor] = useState(initial ?? monitors[0]?.id ?? '');
  const [text, setText] = useState('');
  return (
    <Dialog title="حادثة جديدة" onClose={onClose}>
      <form
        className={n.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim().length > 3 && text.trim()) onCreate(title.trim(), monitor, text.trim());
        }}
      >
        <label className={n.field}>
          <span>العنوان كما يراه الزوار</span>
          <input className={n.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: تعذّر إتمام الدفع" />
        </label>
        <label className={n.field}>
          <span>الخدمة المتأثرة</span>
          <select className={n.input} value={monitor} onChange={(e) => setMonitor(e.target.value)}>
            {monitors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className={n.field}>
          <span>أول تحديث</span>
          <textarea className={n.input} placeholder="ماذا حدث؟ ماذا نفعل الآن؟" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className={n.actions}>
          <button className={n.btnPrimary} disabled={title.trim().length < 4 || !text.trim()}>
            نشر الحادثة
          </button>
          <button type="button" className={n.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Pricing({ current, used, onPick }: { current: PlanId; used: number; onPick: (id: PlanId) => void }) {
  const [yearly, setYearly] = useState(true);
  const rows: [string, string[]][] = [
    ['عدد المراقبات', plans.map((p) => String(p.monitors))],
    ['فاصل الفحص', plans.map((p) => p.interval)],
    ['صفحات الحالة', ['1', '3', 'غير محدودة']],
    ['نطاقك الخاص', ['لا', 'نعم', 'نعم']],
    ['التنبيهات', ['بريد', 'بريد، Telegram، SMS', 'بريد، Telegram، SMS']],
    ['السجل', ['غير مشمول', '90 يوماً', 'سنة']],
    ['مناوبات وتصعيد', ['لا', 'لا', 'نعم']],
    ['أولوية الدعم', ['لا', 'لا', 'نعم']],
  ];
  return (
    <>
      <div className={n.spread}>
        <h1 className={n.title}>الأسعار حسب عدد المراقبات</h1>
        <div className={n.seg}>
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>
            شهري
          </button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>
            سنوي، أرخص 20%
          </button>
        </div>
      </div>
      <div className={`${n.group} ${n.scroll}`}>
        <table className={n.compare}>
          <thead>
            <tr>
              <th scope="col">الخطة</th>
              {plans.map((p) => (
                <th key={p.id} scope="col">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">السعر شهرياً</th>
              {plans.map((p) => {
                const price = yearly ? p.price * 0.8 : p.price;
                return (
                  <td key={p.id}>
                    <span className={n.price}>${fmt(price, Number.isInteger(price) ? 0 : 2)}</span>
                    {yearly && p.price > 0 && <span className={n.meta}>${fmt(Math.round(p.price * 12 * 0.8))} سنوياً</span>}
                  </td>
                );
              })}
            </tr>
            {rows.map(([label, values]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {values.map((v, k) => (
                  <td key={plans[k].id}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              {plans.map((p) => {
                const over = used > p.monitors;
                return (
                  <td key={p.id}>
                    <button className={n.btn} disabled={current === p.id || over} onClick={() => onPick(p.id)}>
                      {current === p.id ? 'خطتك الحالية' : over ? `لديك ${used}، الحد ${p.monitors}` : p.price ? 'اختر الخطة' : 'ابدأ مجاناً'}
                    </button>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
