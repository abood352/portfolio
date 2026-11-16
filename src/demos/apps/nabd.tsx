import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { fmt, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { CountUp, Dialog, Link, s, Tag, Toast } from '../ui';
import n from './nabd.module.css';

/* ───────── المراقبات: فحوص محاكاة داخل المتصفح ───────── */
interface Monitor {
  id: string;
  name: string;
  url: string;
  flaky: number;
  base: number;
  region: string;
}
type Check = { ok: boolean; ms: number };
const seedMonitors: Monitor[] = [
  { id: 'm1', name: 'الموقع الرئيسي', url: 'https://shop.example.sy', flaky: 0.01, base: 180, region: 'فرانكفورت' },
  { id: 'm2', name: 'واجهة الدفع', url: 'https://api.shop.example.sy/pay', flaky: 0.07, base: 320, region: 'إسطنبول' },
  { id: 'm3', name: 'لوحة الإدارة', url: 'https://admin.shop.example.sy', flaky: 0.02, base: 240, region: 'دبي' },
  { id: 'm4', name: 'بوابة الشحن', url: 'https://ship.example.sy/api', flaky: 0.03, base: 410, region: 'فرانكفورت' },
];
const SLOTS = 45;
const fakeHistory = (m: Monitor): Check[] =>
  Array.from({ length: SLOTS }, (_, i) => {
    const r = Math.abs(Math.sin((i + 1) * (m.base / 37)));
    return { ok: r > m.flaky * 1.5, ms: Math.round(m.base * (0.7 + r * 0.6)) };
  });

type IncStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';
const incLabel: Record<IncStatus, string> = { investigating: 'قيد التحقيق', identified: 'تم تحديد السبب', monitoring: 'قيد المتابعة', resolved: 'تم الحل' };
interface Incident {
  id: string;
  title: string;
  monitor: string;
  status: IncStatus;
  updates: { at: string; status: IncStatus; text: string }[];
}
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const seedIncidents: Incident[] = [
  {
    id: 'i1',
    title: 'بطء في واجهة الدفع',
    monitor: 'm2',
    status: 'resolved',
    updates: [
      { at: ago(60 * 27), status: 'investigating', text: 'نلاحظ ارتفاعاً في زمن الاستجابة لعمليات الدفع.' },
      { at: ago(60 * 26.5), status: 'identified', text: 'السبب ازدحام في مزود الدفع الخارجي، حوّلنا جزءاً من الطلبات إلى مزود احتياطي.' },
      { at: ago(60 * 25), status: 'resolved', text: 'عاد زمن الاستجابة إلى طبيعته.' },
    ],
  },
];

const plans = [
  { id: 'free', name: 'مجاني', price: 0, monitors: 3, interval: 'كل 5 دقائق', features: ['3 مراقبات', 'صفحة حالة واحدة', 'تنبيه بالبريد'] },
  { id: 'pro', name: 'احترافي', price: 19, monitors: 25, interval: 'كل دقيقة', features: ['25 مراقبة', '3 صفحات حالة بنطاقك', 'تنبيهات Telegram وSMS', 'سجل 90 يوماً'] },
  { id: 'team', name: 'فرق', price: 59, monitors: 100, interval: 'كل 30 ثانية', features: ['100 مراقبة', 'صفحات حالة غير محدودة', 'مناوبات وتصعيد', 'سجل سنة كاملة', 'دعم أولوية'] },
] as const;
type PlanId = (typeof plans)[number]['id'];

const docs = [
  { id: 'start', title: 'البدء خلال دقيقتين', body: 'أنشئ حساباً، أضف رابط موقعك أو واجهتك البرمجية، واختر مدة الفحص. يبدأ نبض بالفحص فوراً من ثلاث مناطق ويعرض النتيجة في لوحة التحكم.', code: 'nabd monitors create \\\n  --name "المتجر" \\\n  --url https://shop.example.sy \\\n  --interval 60s' },
  { id: 'monitors', title: 'أنواع المراقبات', body: 'HTTP(S) للتحقق من رمز الاستجابة وزمنها، وكلمة مفتاحية للتأكد من وجود نص في الصفحة، وPing للخوادم، وفحص شهادة SSL قبل انتهائها بأسبوعين.' },
  { id: 'alerts', title: 'قنوات التنبيه', body: 'يرسل نبض التنبيه عند فشل فحصين متتاليين من منطقتين مختلفتين، لتجنب الإنذارات الكاذبة. القنوات: البريد، Telegram، SMS، وWebhook لأي نظام آخر.', code: 'POST https://hooks.example.sy/nabd\n{\n  "monitor": "واجهة الدفع",\n  "status": "down",\n  "regions": ["إسطنبول", "دبي"]\n}' },
  { id: 'status', title: 'صفحات الحالة', body: 'صفحة عامة تعرض حالة خدماتك وسجل الحوادث، يمكن ربطها بنطاقك مثل status.example.com وتخصيص ألوانها وشعارها.' },
  { id: 'api', title: 'الواجهة البرمجية', body: 'كل ما في اللوحة متاح عبر REST API بمفتاح خاص بالحساب: إنشاء المراقبات، قراءة زمن الاستجابة، وفتح الحوادث وإغلاقها.', code: 'curl https://api.nabd.example/v1/monitors \\\n  -H "Authorization: Bearer $NABD_KEY"' },
  { id: 'incidents', title: 'إدارة الحوادث', body: 'عند تعطل خدمة تُفتح حادثة تلقائياً، ويمكنك إضافة تحديثات للزوار حتى الإغلاق. تُحسب مدة التعطل وتظهر في تقرير الشهر.' },
];

const pages = ['home', 'pricing', 'docs', 'status', 'app', 'monitor', 'incidents'] as const;
type Page = (typeof pages)[number];
const appPages: Page[] = ['app', 'monitor', 'incidents'];

export default function Nabd() {
  const { page, param, go, href } = useRoute('nabd', pages, 'home');
  const [monitors, setMonitors] = usePersisted('nabd:monitors2', seedMonitors);
  const [plan, setPlan] = usePersisted<PlanId>('nabd:plan', 'pro');
  const [incidents, setIncidents] = usePersisted('nabd:incidents', seedIncidents);
  const [history, setHistory] = useState<Record<string, Check[]>>(() => Object.fromEntries(seedMonitors.map((m) => [m.id, fakeHistory(m)])));
  const [dialog, setDialog] = useState<null | 'monitor' | 'incident'>(null);
  const [toast, show] = useToast();
  const monitorsRef = useRef(monitors);
  monitorsRef.current = monitors;
  const doc = docs.find((d) => d.id === param) ?? docs[0];
  const mon = monitors.find((m) => m.id === param);
  useTitle(page === 'docs' ? `${doc.title} · وثائق نبض` : page === 'monitor' && mon ? `${mon.name} · نبض` : page === 'status' ? 'حالة الخدمات · المتجر' : 'نبض — مراقبة المواقع وصفحات الحالة');

  useEffect(() => {
    const timer = setInterval(() => {
      setHistory((h) => {
        const next: Record<string, Check[]> = {};
        for (const m of monitorsRef.current) {
          const ok = Math.random() > m.flaky;
          next[m.id] = [...(h[m.id] ?? fakeHistory(m)), { ok, ms: ok ? Math.round(m.base * (0.75 + Math.random() * 0.6)) : 0 }].slice(-SLOTS);
        }
        return next;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const status = (id: string) => {
    const last = (history[id] ?? []).slice(-2);
    return last.length === 2 && last.every((c) => !c.ok) ? 'down' : last.at(-1)?.ok === false ? 'degraded' : 'up';
  };
  const uptime = (id: string) => {
    const h = history[id] ?? [];
    return h.length ? (h.filter((c) => c.ok).length / h.length) * 100 : 100;
  };
  const avgMs = (id: string) => {
    const ok = (history[id] ?? []).filter((c) => c.ok);
    return ok.length ? Math.round(ok.reduce((a, c) => a + c.ms, 0) / ok.length) : 0;
  };
  const anyDown = monitors.some((m) => status(m.id) === 'down');
  const active = incidents.filter((i) => i.status !== 'resolved');
  const limit = plans.find((p) => p.id === plan)!.monitors;
  const inApp = appPages.includes(page);

  const L = ({ to, p, children, className, style, current }: { to: Page; p?: string; children: ReactNode; className?: string; style?: CSSProperties; current?: boolean }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} style={style} current={current ?? (page === to && (!p || p === param))}>
      {children}
    </Link>
  );
  const Logo = () => (
    <L to="home" className={n.logo} current={false}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0d1321" />
        <path d="M4 15h5l2-5 3 10 3-8 2 3h5" fill="none" stroke="#e5484d" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      نبض
    </L>
  );

  const addIncidentUpdate = (id: string, st: IncStatus, text: string) => {
    setIncidents((all) => all.map((i) => (i.id === id ? { ...i, status: st, updates: [...i.updates, { at: new Date().toISOString(), status: st, text }] } : i)));
    show(st === 'resolved' ? 'أُغلقت الحادثة وظهرت على صفحة الحالة' : 'نُشر التحديث على صفحة الحالة');
  };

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
              <L to="status">مثال صفحة حالة</L>
            </nav>
            <div className={n.navEnd}>
              <L to="app" className={`${s.btnPrimary} ${s.sm}`} current={false}>
                لوحتي
              </L>
            </div>
          </div>
        </header>
      )}

      {page === 'home' && (
        <main className={`${n.wrap} ${s.enter}`}>
          <section className={n.hero}>
            <div>
              <span className={n.eyebrow}>
                <b>جديد</b> فحص شهادات SSL قبل انتهائها
              </span>
              <h1>
                اعرف أن موقعك توقف <em>قبل</em> أن يخبرك عملاؤك.
              </h1>
              <p className={n.lead}>نبض يفحص مواقعك وواجهاتك البرمجية كل دقيقة من ثلاث مناطق، ينبّهك خلال ثوانٍ، ويعرض لعملائك صفحة حالة واضحة.</p>
              <div className={n.ctaRow}>
                <L to="app" className={n.cta} current={false}>
                  جرّب اللوحة <Icon name="arrowL" size={16} />
                </L>
                <L to="status" className={n.ghost} current={false}>
                  شاهد صفحة حالة
                </L>
              </div>
              <div className={n.trust}>
                <span>
                  <b>1,200+</b> فريق يعتمد عليه
                </span>
                <span>
                  <b>3</b> مناطق فحص
                </span>
                <span>تجربة مجانية بلا بطاقة</span>
              </div>
            </div>
            <div className={n.monitorCard}>
              <div className={n.monitorHead}>
                <span className={s.row}>
                  <i className={`${n.dot} ${anyDown ? n.dotDown : ''}`} />
                  <b style={{ color: 'var(--ink)', fontWeight: 600 }}>{anyDown ? 'خدمة متوقفة' : 'كل الأنظمة تعمل'}</b>
                </span>
                <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                  تحديث مباشر
                </span>
              </div>
              <Ecg down={anyDown} />
              <div className={n.monitorBody}>
                {monitors.slice(0, 3).map((m) => (
                  <MonitorLine key={m.id} m={m} history={history[m.id] ?? []} status={status(m.id)} uptime={uptime(m.id)} compact />
                ))}
              </div>
            </div>
          </section>

          <section className={n.stats}>
            {[
              [99.98, '%', 'متوسط توفر عملائنا', 2],
              [30, ' ث', 'أقصر فاصل بين الفحوص', 0],
              [42, ' ث', 'متوسط الزمن حتى التنبيه', 0],
              [3, '', 'مناطق فحص مستقلة', 0],
            ].map(([v, unit, label, d]) => (
              <div key={label as string}>
                <b>
                  <span dir="ltr">
                    <CountUp value={v as number} digits={d as number} />
                  </span>
                  {unit as string}
                </b>
                <span>{label as string}</span>
              </div>
            ))}
          </section>

          <section className={s.stack} style={{ gap: 24 }}>
            <div className={n.sectionHead}>
              <small>كيف يعمل</small>
              <h2 className={n.h2}>كل ما تحتاجه لتعرف حال خدماتك، في مكان واحد.</h2>
            </div>
            <div className={n.features}>
              {(
                [
                  ['activity', 'فحص من ثلاث مناطق', 'لا نعلن العطل إلا إذا أكدته منطقتان، فلا تصلك إنذارات كاذبة في منتصف الليل.'],
                  ['bell', 'تنبيه حيث تعمل', 'بريد، Telegram، SMS أو Webhook. اختر من يُنبَّه ومتى يُصعَّد التنبيه.'],
                  ['globe', 'صفحة حالة بنطاقك', 'صفحة عامة بشعارك تعرض الحالة وسجل الحوادث، فيقل ضغط الدعم أثناء الأعطال.'],
                  ['shield', 'شهادات SSL', 'نذكّرك قبل انتهاء الشهادة بأسبوعين، وننبهك فوراً إن فشل تجديدها.'],
                  ['chart', 'زمن الاستجابة', 'منحنى لكل خدمة ومتوسط شهري، لتعرف أن الأداء يسوء قبل أن يتوقف.'],
                  ['doc', 'تقارير شهرية', 'نسبة التوفر ومدة كل حادثة في تقرير جاهز لمشاركته مع الإدارة أو العملاء.'],
                ] as [IconName, string, string][]
              ).map(([icon, title, body]) => (
                <div key={title} className={n.feature}>
                  <span>
                    <Icon name={icon} />
                  </span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      {page === 'pricing' && (
        <main className={`${n.wrap} ${s.enter}`}>
          <Pricing current={plan} onPick={(id) => (setPlan(id), show(`فُعّلت خطة «${plans.find((p) => p.id === id)!.name}»`), go('app'))} />
        </main>
      )}

      {page === 'docs' && (
        <main className={n.wrap}>
          <div className={n.docs}>
            <nav className={n.docNav} aria-label="مقالات الوثائق">
              {docs.map((d) => (
                <L key={d.id} to="docs" p={d.id} current={d.id === doc.id}>
                  {d.title}
                </L>
              ))}
            </nav>
            <article className={`${n.article} ${s.enter}`} key={doc.id}>
              <p className={s.small} style={{ color: 'var(--text-muted)', marginBottom: 6 }}>
                الوثائق ‹ {doc.title}
              </p>
              <h1>{doc.title}</h1>
              <p>{doc.body}</p>
              {doc.code && <pre className={n.code}>{doc.code}</pre>}
              <div className={s.spread} style={{ marginTop: 36, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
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
          </div>
        </main>
      )}

      {page === 'status' && (
        <main className={`${n.wrap} ${s.enter}`} style={{ maxWidth: 820, gap: 28 }}>
          <div className={s.spread}>
            <b style={{ fontSize: '1.3rem', color: 'var(--ink)' }}>متجر المثال — حالة الخدمات</b>
            <span className={s.small} style={{ color: 'var(--text-muted)' }}>
              بإدارة نبض
            </span>
          </div>
          <div className={`${n.statusBanner} ${anyDown || active.length ? n.statusDown : ''}`}>
            <Icon name={anyDown || active.length ? 'alert' : 'check'} size={22} />
            {active.length ? active[0].title : anyDown ? 'بعض الخدمات تواجه مشكلة' : 'كل الأنظمة تعمل بشكل طبيعي'}
          </div>
          {active.map((i) => (
            <div key={i.id} className={n.card} style={{ borderColor: 'var(--pulse)' }}>
              <h3>{i.title}</h3>
              <div className={n.timeline}>
                {[...i.updates].reverse().map((u, k) => (
                  <div key={k}>
                    <b style={{ color: 'var(--ink)' }}>{incLabel[u.status]}</b> — {u.text}
                    <div className={s.small} style={{ color: 'var(--text-muted)' }}>
                      {new Date(u.at).toLocaleString('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className={n.card}>
            <div className={s.spread} style={{ marginBottom: 4 }}>
              <h3 style={{ margin: 0 }}>الخدمات</h3>
              <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                آخر {SLOTS} فحصاً
              </span>
            </div>
            {monitors.map((m) => (
              <MonitorLine key={m.id} m={m} history={history[m.id] ?? []} status={status(m.id)} uptime={uptime(m.id)} />
            ))}
          </div>
          <div className={n.card}>
            <h3>الحوادث السابقة</h3>
            {incidents.filter((i) => i.status === 'resolved').length === 0 && <p style={{ color: 'var(--text-muted)' }}>لا حوادث سابقة.</p>}
            {incidents
              .filter((i) => i.status === 'resolved')
              .map((i) => (
                <div key={i.id} className={n.row}>
                  <b style={{ color: 'var(--ink)' }}>{i.title}</b>
                  <p style={{ color: 'var(--text-muted)' }}>{i.updates.at(-1)?.text}</p>
                  <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                    {new Date(i.updates[0].at).toLocaleDateString('ar-SY-u-nu-latn', { dateStyle: 'long' })}
                  </span>
                </div>
              ))}
          </div>
        </main>
      )}

      {inApp && (
        <div className={n.app}>
          <aside className={n.side}>
            <div style={{ padding: '4px 6px 14px' }}>
              <Logo />
            </div>
            <span className={n.sideLabel}>المراقبة</span>
            <L to="app" current={page === 'app' || page === 'monitor'}>
              <Icon name="activity" /> المراقبات
            </L>
            <L to="incidents">
              <Icon name="alert" /> الحوادث {active.length > 0 && <em>{active.length}</em>}
            </L>
            <L to="status" current={false}>
              <Icon name="globe" /> صفحة الحالة
            </L>
            <span className={n.sideLabel}>الحساب</span>
            <L to="pricing" current={false}>
              <Icon name="card" /> الخطة: {plans.find((p) => p.id === plan)!.name}
            </L>
            <L to="docs" current={false}>
              <Icon name="doc" /> الوثائق
            </L>
          </aside>
          <main className={`${n.appMain} ${s.enter}`} key={page + param}>
            {page === 'app' && (
              <>
                <div className={n.appHead}>
                  <div>
                    <h1>المراقبات</h1>
                    <p>
                      {monitors.length} من {limit} في خطتك · فحص كل دقيقتين في هذا النموذج
                    </p>
                  </div>
                  <button className={s.btnPrimary} onClick={() => setDialog('monitor')} disabled={monitors.length >= limit}>
                    <Icon name="plus" size={16} /> مراقبة جديدة
                  </button>
                </div>
                <div className={s.stats}>
                  {[
                    ['تعمل', monitors.filter((m) => status(m.id) === 'up').length, 'ok'],
                    ['متذبذبة', monitors.filter((m) => status(m.id) === 'degraded').length, 'warn'],
                    ['متوقفة', monitors.filter((m) => status(m.id) === 'down').length, 'bad'],
                    ['حوادث مفتوحة', active.length, 'info'],
                  ].map(([label, v, t]) => (
                    <div key={label as string} className={n.card} style={{ padding: 16 }}>
                      <Tag t={t as 'ok'}>{label as string}</Tag>
                      <b className={s.num} style={{ display: 'block', fontSize: '1.8rem', color: 'var(--ink)', marginTop: 6 }}>
                        <CountUp value={v as number} />
                      </b>
                    </div>
                  ))}
                </div>
                <div className={n.monTable}>
                  <div className={`${n.monRow} ${n.monHead}`}>
                    <span>الخدمة</span>
                    <span>آخر الفحوص</span>
                    <span>الاستجابة</span>
                    <span>التوفر</span>
                  </div>
                  {monitors.map((m) => (
                    <L key={m.id} to="monitor" p={m.id} className={n.monRow} current={false}>
                      <span className={s.row} style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                        <i className={`${n.dot} ${status(m.id) !== 'up' ? n.dotDown : ''}`} />
                        <span style={{ minWidth: 0 }}>
                          <b style={{ color: 'var(--ink)', fontWeight: 500, display: 'block' }}>{m.name}</b>
                          <span className={s.small} dir="ltr" style={{ color: 'var(--text-muted)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>
                            {m.url}
                          </span>
                        </span>
                      </span>
                      <Bars history={history[m.id] ?? []} height={22} />
                      <span className={n.mono}>{avgMs(m.id)}ms</span>
                      <span className={n.mono}>{fmt(uptime(m.id), 2)}%</span>
                    </L>
                  ))}
                </div>
              </>
            )}

            {page === 'monitor' &&
              (mon ? (
                <>
                  <div className={n.appHead}>
                    <div>
                      <p className={s.small}>
                        <L to="app" className={n.link} current={false}>
                          المراقبات
                        </L>{' '}
                        ‹ {mon.name}
                      </p>
                      <h1 className={s.row}>
                        <i className={`${n.dot} ${status(mon.id) !== 'up' ? n.dotDown : ''}`} /> {mon.name}
                      </h1>
                      <p dir="ltr" style={{ textAlign: 'right' }}>
                        {mon.url}
                      </p>
                    </div>
                    <div className={s.row}>
                      <button className={s.btn} onClick={() => setDialog('incident')}>
                        فتح حادثة
                      </button>
                      <button
                        className={s.btnDanger}
                        onClick={() => {
                          setMonitors((all) => all.filter((x) => x.id !== mon.id));
                          show(`حُذفت مراقبة «${mon.name}»`);
                          go('app');
                        }}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                  <div className={s.stats}>
                    {[
                      ['الحالة', status(mon.id) === 'up' ? 'تعمل' : status(mon.id) === 'down' ? 'متوقفة' : 'متذبذبة'],
                      ['التوفر', `${fmt(uptime(mon.id), 2)}%`],
                      ['متوسط الاستجابة', `${avgMs(mon.id)}ms`],
                      ['منطقة الفحص', mon.region],
                    ].map(([k, v]) => (
                      <div key={k} className={n.card} style={{ padding: 16 }}>
                        <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                          {k}
                        </span>
                        <b style={{ display: 'block', fontSize: '1.35rem', color: 'var(--ink)', marginTop: 4 }}>{v}</b>
                      </div>
                    ))}
                  </div>
                  <div className={n.card}>
                    <h3>زمن الاستجابة</h3>
                    <ResponseChart history={history[mon.id] ?? []} />
                  </div>
                  <div className={n.card}>
                    <h3>آخر الفحوص</h3>
                    <Bars history={history[mon.id] ?? []} height={34} />
                  </div>
                </>
              ) : (
                <p className={s.empty}>لا مراقبة بهذا الرابط.</p>
              ))}

            {page === 'incidents' && (
              <>
                <div className={n.appHead}>
                  <div>
                    <h1>الحوادث</h1>
                    <p>كل تحديث تنشره هنا يظهر فوراً على صفحة الحالة العامة.</p>
                  </div>
                  <button className={s.btnPrimary} onClick={() => setDialog('incident')}>
                    <Icon name="plus" size={16} /> حادثة جديدة
                  </button>
                </div>
                {incidents.map((i) => (
                  <IncidentCard key={i.id} incident={i} monitor={monitors.find((m) => m.id === i.monitor)?.name ?? '—'} onUpdate={(st, text) => addIncidentUpdate(i.id, st, text)} />
                ))}
              </>
            )}
          </main>
        </div>
      )}

      {!inApp && (
        <footer className={n.foot}>
          <div className={n.footIn}>
            <span>© نبض — مراقبة المواقع وصفحات الحالة</span>
            <span>الفحوص في هذا النموذج محاكاة داخل المتصفح ولا تتصل بالروابط المضافة.</span>
          </div>
        </footer>
      )}

      {dialog === 'monitor' && (
        <AddMonitor
          onClose={() => setDialog(null)}
          onAdd={(name, url) => {
            const m: Monitor = { id: uid(), name, url, flaky: 0.03, base: 150 + Math.round(Math.random() * 300), region: 'فرانكفورت' };
            setMonitors((all) => [...all, m]);
            setHistory((h) => ({ ...h, [m.id]: [] }));
            setDialog(null);
            show(`بدأت مراقبة ${new URL(url).hostname}`);
          }}
        />
      )}
      {dialog === 'incident' && (
        <NewIncident
          monitors={monitors}
          initial={mon?.id}
          onClose={() => setDialog(null)}
          onCreate={(title, monitor, text) => {
            setIncidents((all) => [{ id: uid(), title, monitor, status: 'investigating', updates: [{ at: new Date().toISOString(), status: 'investigating', text }] }, ...all]);
            setDialog(null);
            show('فُتحت الحادثة وظهرت على صفحة الحالة');
            go('incidents');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}

/** خط تخطيط قلب يتحرك باستمرار؛ يصبح أحمر ومتقطعاً عند التوقف */
function Ecg({ down }: { down: boolean }) {
  const beat = (x: number) => `L${x + 30},48 L${x + 38},40 L${x + 44},48 L${x + 52},48 L${x + 58},18 L${x + 64},78 L${x + 70},48 L${x + 84},48 L${x + 92},42 L${x + 100},48`;
  const d = useMemo(() => {
    let p = 'M0,48';
    for (let x = 0; x < 800; x += 100) p += ' ' + beat(x);
    return p;
  }, []);
  const flat = 'M0,48 L800,48';
  return (
    <div className={`${n.ecg} ${down ? n.ecgDown : ''}`} aria-hidden="true">
      <svg viewBox="0 0 800 96" preserveAspectRatio="none">
        <path d={down ? flat : d} fill="none" stroke="#16a34a" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function Bars({ history, height }: { history: Check[]; height: number }) {
  const slots = [...Array(Math.max(0, SLOTS - history.length)).fill(null), ...history] as (Check | null)[];
  return (
    <div className={n.bars} style={{ height }} aria-hidden="true">
      {slots.map((c, i) => (
        <i key={i} title={c ? (c.ok ? `${c.ms}ms` : 'فشل') : 'لا بيانات'} style={{ background: !c ? 'var(--ornament-soft)' : c.ok ? '#16a34a' : '#e5484d', opacity: c?.ok ? 0.85 : 1, animationDelay: `${i * 8}ms` }} />
      ))}
    </div>
  );
}

function MonitorLine({ m, history, status, uptime, compact }: { m: Monitor; history: Check[]; status: string; uptime: number; compact?: boolean }) {
  return (
    <div className={n.row}>
      <div className={s.spread} style={{ marginBottom: 8 }}>
        <span className={s.row} style={{ flexWrap: 'nowrap' }}>
          <i className={`${n.dot} ${status !== 'up' ? n.dotDown : ''}`} style={{ width: 8, height: 8 }} />
          <b style={{ color: 'var(--ink)', fontWeight: 500 }}>{m.name}</b>
        </span>
        <span className={s.row} style={{ flexWrap: 'nowrap' }}>
          <span className={`${n.mono} ${s.small}`} style={{ color: 'var(--text-muted)' }}>
            {fmt(uptime, 2)}%
          </span>
          {!compact && <Tag t={status === 'up' ? 'ok' : status === 'down' ? 'bad' : 'warn'}>{status === 'up' ? 'تعمل' : status === 'down' ? 'متوقفة' : 'متذبذبة'}</Tag>}
        </span>
      </div>
      <Bars history={history} height={compact ? 20 : 30} />
    </div>
  );
}

function ResponseChart({ history }: { history: Check[] }) {
  const w = 600;
  const h = 160;
  const ok = history.map((c, i) => ({ i, ms: c.ok ? c.ms : null }));
  const max = Math.max(200, ...ok.map((p) => p.ms ?? 0)) * 1.15;
  const x = (i: number) => (i / (SLOTS - 1)) * w;
  const y = (ms: number) => h - (ms / max) * h;
  const pts = ok.filter((p) => p.ms !== null).map((p) => `${x(p.i)},${y(p.ms!)}`);
  const last = ok.filter((p) => p.ms !== null).at(-1);
  if (pts.length < 2) return <div className={s.skeleton} style={{ height: h }} />;
  return (
    <svg viewBox={`0 0 ${w} ${h + 22}`} style={{ width: '100%', height: 'auto', direction: 'ltr', display: 'block' }} role="img" aria-label="منحنى زمن الاستجابة">
      {[0.25, 0.5, 0.75].map((f) => (
        <g key={f}>
          <line x1="0" x2={w} y1={h * f} y2={h * f} stroke="#eef0f4" />
          <text x={w} y={h * f - 4} textAnchor="end" fontSize="11" fill="#6b7280">
            {Math.round(max * (1 - f))}ms
          </text>
        </g>
      ))}
      <polygon points={`${pts[0].split(',')[0]},${h} ${pts.join(' ')} ${pts.at(-1)!.split(',')[0]},${h}`} fill="#0d1321" opacity="0.05" />
      <polyline points={pts.join(' ')} fill="none" stroke="#0d1321" strokeWidth="2" strokeLinejoin="round" />
      {ok
        .filter((p) => p.ms === null)
        .map((p) => (
          <line key={p.i} x1={x(p.i)} x2={x(p.i)} y1="0" y2={h} stroke="#e5484d" strokeWidth="2" opacity="0.5" />
        ))}
      {last && <circle cx={x(last.i)} cy={y(last.ms!)} r="4.5" fill="#e5484d" stroke="#fff" strokeWidth="2" />}
      <text x="0" y={h + 16} fontSize="11" fill="#6b7280">
        قبل {Math.round((SLOTS * 2) / 60)} دقائق
      </text>
      <text x={w} y={h + 16} fontSize="11" fill="#6b7280" textAnchor="end">
        الآن
      </text>
    </svg>
  );
}

function IncidentCard({ incident: i, monitor, onUpdate }: { incident: Incident; monitor: string; onUpdate: (st: IncStatus, text: string) => void }) {
  const [text, setText] = useState('');
  const [st, setSt] = useState<IncStatus>(i.status === 'investigating' ? 'identified' : i.status === 'identified' ? 'monitoring' : 'resolved');
  return (
    <div className={n.card}>
      <div className={s.spread} style={{ marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: 0 }}>{i.title}</h3>
          <span className={s.small} style={{ color: 'var(--text-muted)' }}>
            {monitor}
          </span>
        </div>
        <Tag t={i.status === 'resolved' ? 'ok' : i.status === 'monitoring' ? 'info' : 'bad'}>{incLabel[i.status]}</Tag>
      </div>
      <div className={n.timeline}>
        {[...i.updates].reverse().map((u, k) => (
          <div key={k}>
            <b style={{ color: 'var(--ink)', fontWeight: 500 }}>{incLabel[u.status]}</b> — {u.text}
            <div className={s.small} style={{ color: 'var(--text-muted)' }}>
              {new Date(u.at).toLocaleString('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}
            </div>
          </div>
        ))}
      </div>
      {i.status !== 'resolved' && (
        <form
          className={s.stack}
          style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onUpdate(st, text.trim());
            setText('');
          }}
        >
          <div className={s.segmented} style={{ alignSelf: 'flex-start' }}>
            {(['identified', 'monitoring', 'resolved'] as IncStatus[]).map((x) => (
              <button type="button" key={x} aria-pressed={st === x} onClick={() => setSt(x)}>
                {incLabel[x]}
              </button>
            ))}
          </div>
          <div className={s.row} style={{ flexWrap: 'nowrap' }}>
            <input className={s.input} placeholder="اكتب تحديثاً للزوار…" value={text} onChange={(e) => setText(e.target.value)} />
            <button className={s.btnPrimary} disabled={!text.trim()}>
              نشر
            </button>
          </div>
        </form>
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
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onAdd(name.trim() || new URL(url).hostname, url);
        }}
      >
        <label className={s.field}>
          <span>الرابط</span>
          <input className={s.input} dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className={s.field}>
          <span>الاسم (اختياري)</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: المتجر" />
        </label>
        {!valid && url.length > 8 && <p className={`${s.small} ${s.bad}`}>أدخل رابطاً كاملاً يبدأ بـhttps://</p>}
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={!valid}>
            ابدأ المراقبة
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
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
  const [text, setText] = useState('نتحقق من بلاغات عن تعطل الخدمة.');
  return (
    <Dialog title="حادثة جديدة" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim().length > 3) onCreate(title.trim(), monitor, text.trim());
        }}
      >
        <label className={s.field}>
          <span>العنوان كما يراه الزوار</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: تعذّر إتمام الدفع" />
        </label>
        <label className={s.field}>
          <span>الخدمة المتأثرة</span>
          <select className={s.input} value={monitor} onChange={(e) => setMonitor(e.target.value)}>
            {monitors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>أول تحديث</span>
          <textarea className={s.input} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={title.trim().length < 4}>
            نشر الحادثة
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Pricing({ current, onPick }: { current: PlanId; onPick: (id: PlanId) => void }) {
  const [yearly, setYearly] = useState(true);
  return (
    <>
      <div className={n.sectionHead} style={{ marginInline: 'auto', textAlign: 'center', justifyItems: 'center' }}>
        <small>الأسعار</small>
        <h2 className={n.h2}>ادفع حسب عدد ما تراقبه، بلا رسوم مخفية.</h2>
        <div className={s.segmented}>
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>
            شهري
          </button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>
            سنوي · وفّر 20%
          </button>
        </div>
      </div>
      <div className={n.plans}>
        {plans.map((p) => {
          const price = yearly ? Math.round(p.price * 0.8) : p.price;
          const hot = p.id === 'pro';
          return (
            <div key={p.id} className={`${n.plan} ${hot ? n.planHot : ''}`}>
              <div className={s.spread}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>{p.name}</h3>
                {hot && (
                  <span className={s.tag} style={{ color: '#fca5a5' }}>
                    الأكثر اختياراً
                  </span>
                )}
              </div>
              <div>
                <span className={n.price}>
                  $<CountUp value={price} />
                </span>
                <span> / شهرياً</span>
              </div>
              <p>الفحص {p.interval}</p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <button className={hot ? n.cta : n.ghost} style={{ justifyContent: 'center' }} disabled={current === p.id} onClick={() => onPick(p.id)}>
                {current === p.id ? 'خطتك الحالية' : p.price ? 'اختر الخطة' : 'ابدأ مجاناً'}
              </button>
            </div>
          );
        })}
      </div>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>المقارنة</th>
              {plans.map((p) => (
                <th key={p.id}>{p.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['عدد المراقبات', (p: (typeof plans)[number]) => String(p.monitors)],
              ['فاصل الفحص', (p: (typeof plans)[number]) => p.interval],
              ['نطاق مخصص لصفحة الحالة', (p: (typeof plans)[number]) => (p.id === 'free' ? '—' : '✓')],
              ['SMS وTelegram', (p: (typeof plans)[number]) => (p.id === 'free' ? '—' : '✓')],
            ].map(([label, get]) => (
              <tr key={label as string}>
                <td>{label as string}</td>
                {plans.map((p) => (
                  <td key={p.id} className={s.num}>
                    {(get as (p: (typeof plans)[number]) => string)(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
