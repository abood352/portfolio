import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmt, uid, usePersisted, useToast } from '../kit';
import { PageHead, s, Tag, Toast } from '../ui';

/* ───────── المراقبات (فحوص محاكاة في المتصفح) ───────── */
interface Monitor {
  id: string;
  name: string;
  url: string;
  /** احتمال فشل الفحص (للمحاكاة) */
  flaky: number;
  base: number;
}
type Check = { ok: boolean; ms: number };
const seedMonitors: Monitor[] = [
  { id: 'm1', name: 'الموقع الرئيسي', url: 'https://example-shop.sy', flaky: 0.01, base: 180 },
  { id: 'm2', name: 'واجهة الدفع', url: 'https://api.example-shop.sy/pay', flaky: 0.06, base: 320 },
  { id: 'm3', name: 'لوحة التحكم', url: 'https://admin.example-shop.sy', flaky: 0.02, base: 240 },
];
const SLOTS = 40;
const fakeHistory = (m: Monitor): Check[] =>
  Array.from({ length: SLOTS }, (_, i) => {
    const r = Math.abs(Math.sin((i + 1) * (m.base / 37)));
    return { ok: r > m.flaky * 1.5, ms: Math.round(m.base * (0.7 + r * 0.6)) };
  });

const plans = [
  { id: 'free', name: 'مجاني', price: 0, monitors: 3, interval: 'كل 5 دقائق', features: ['3 مراقبات', 'صفحة حالة واحدة', 'تنبيه بالبريد'] },
  { id: 'pro', name: 'احترافي', price: 19, monitors: 25, interval: 'كل دقيقة', features: ['25 مراقبة', '3 صفحات حالة بنطاقك', 'تنبيهات Telegram وSMS', 'سجل 90 يوماً'], popular: true },
  { id: 'team', name: 'فرق', price: 59, monitors: 100, interval: 'كل 30 ثانية', features: ['100 مراقبة', 'صفحات حالة غير محدودة', 'مناوبات وتصعيد', 'سجل سنة كاملة', 'دعم أولوية'] },
] as const;
type PlanId = (typeof plans)[number]['id'];

const docs = [
  { id: 'start', title: 'البدء خلال دقيقتين', body: 'أنشئ حساباً، أضف رابط موقعك أو واجهتك البرمجية، واختر مدة الفحص. يبدأ نبض بالفحص فوراً من ثلاث مناطق ويعرض النتيجة في لوحة التحكم.' },
  { id: 'monitors', title: 'أنواع المراقبات', body: 'HTTP(S) للتحقق من رمز الاستجابة وزمنها، وكلمة مفتاحية للتأكد من وجود نص في الصفحة، وPing للخوادم، وفحص شهادة SSL قبل انتهائها بأسبوعين.' },
  { id: 'alerts', title: 'قنوات التنبيه', body: 'يرسل نبض التنبيه عند فشل فحصين متتاليين لتجنب الإنذارات الكاذبة. القنوات: البريد، Telegram، SMS، وWebhook لأي نظام آخر.' },
  { id: 'status', title: 'صفحات الحالة', body: 'صفحة عامة تعرض حالة خدماتك وسجل الحوادث، يمكن ربطها بنطاقك مثل status.example.com وتخصيص ألوانها وشعارها.' },
  { id: 'api', title: 'الواجهة البرمجية', body: 'كل ما في اللوحة متاح عبر REST API بمفتاح خاص بالحساب: إنشاء المراقبات، قراءة زمن الاستجابة، وفتح الحوادث وإغلاقها.' },
  { id: 'incidents', title: 'إدارة الحوادث', body: 'عند تعطل خدمة تُفتح حادثة تلقائياً، ويمكنك إضافة تحديثات للزوار حتى الإغلاق. تُحسب مدة التعطل وتظهر في تقرير الشهر.' },
];

type Page = 'home' | 'pricing' | 'docs' | 'status';

export default function Nabd() {
  const [page, setPage] = useState<Page>('home');
  const [monitors, setMonitors] = usePersisted('nabd:monitors', seedMonitors);
  const [plan, setPlan] = usePersisted<PlanId>('nabd:plan', 'free');
  const [history, setHistory] = useState<Record<string, Check[]>>(() => Object.fromEntries(seedMonitors.map((m) => [m.id, fakeHistory(m)])));
  const [toast, show] = useToast();
  const monitorsRef = useRef(monitors);
  monitorsRef.current = monitors;

  // فحص دوري: كل مراقبة تُفحص كل ثانيتين في المحاكاة
  useEffect(() => {
    const timer = setInterval(() => {
      setHistory((h) => {
        const next: Record<string, Check[]> = {};
        for (const m of monitorsRef.current) {
          const ok = Math.random() > m.flaky;
          const ms = ok ? Math.round(m.base * (0.75 + Math.random() * 0.6)) : 0;
          next[m.id] = [...(h[m.id] ?? fakeHistory(m)), { ok, ms }].slice(-SLOTS);
        }
        return next;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const status = (id: string) => {
    const h = history[id] ?? [];
    const last = h.slice(-2);
    return last.length === 2 && last.every((c) => !c.ok) ? 'down' : last.at(-1)?.ok === false ? 'degraded' : 'up';
  };
  const uptime = (id: string) => {
    const h = history[id] ?? [];
    return h.length ? (h.filter((c) => c.ok).length / h.length) * 100 : 100;
  };
  const allUp = monitors.every((m) => status(m.id) === 'up');
  const limit = plans.find((p) => p.id === plan)!.monitors;

  const nav: [Page, string][] = [
    ['home', 'الرئيسية'],
    ['pricing', 'الأسعار'],
    ['docs', 'الوثائق'],
    ['status', 'صفحة الحالة'],
  ];

  return (
    <div>
      <nav style={{ position: 'sticky', top: 0, zIndex: 3, display: 'flex', alignItems: 'center', gap: 12, padding: '10px clamp(16px, 4vw, 48px)', background: 'var(--surface-glass)', backdropFilter: 'blur(12px)', borderBottom: '1px solid var(--border)', overflowX: 'auto' }}>
        <b style={{ fontSize: '1.15rem', color: 'var(--text-strong)', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
          <Pulse ok={allUp} /> نبض
        </b>
        <div className={s.row} style={{ flexWrap: 'nowrap', marginInlineStart: 'auto' }}>
          {nav.map(([id, label]) => (
            <button key={id} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined} style={{ border: 0, background: 'none', padding: '6px 10px', fontWeight: 700, whiteSpace: 'nowrap', color: page === id ? 'var(--text-strong)' : 'var(--text-muted)', borderBottom: page === id ? '2px solid var(--accent)' : '2px solid transparent' }}>
              {label}
            </button>
          ))}
          <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => setPage('status')}>
            لوحتي
          </button>
        </div>
      </nav>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: 'clamp(20px, 4vw, 48px) clamp(16px, 4vw, 48px) 80px' }} className={s.stack} key={page}>
        {page === 'home' && (
          <>
            <section style={{ display: 'grid', gap: 32, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', alignItems: 'center', padding: '24px 0 16px' }}>
              <div className={s.stack} style={{ gap: 18 }}>
                <span className={s.badge} style={{ width: 'max-content' }}>
                  مراقبة كل دقيقة من 3 مناطق
                </span>
                <h2 style={{ fontSize: 'clamp(2rem, 5vw, 3.2rem)', lineHeight: 1.25, fontWeight: 800, color: 'var(--text-strong)' }}>اعرف أن موقعك توقف قبل أن يخبرك عملاؤك.</h2>
                <p className={s.muted} style={{ fontSize: 'var(--text-lg)' }}>
                  نبض يفحص مواقعك وواجهاتك البرمجية باستمرار، ينبهك فوراً عند العطل، ويعرض لعملائك صفحة حالة واضحة.
                </p>
                <div className={s.row}>
                  <button className={s.btnPrimary} style={{ padding: '0.7rem 1.4rem' }} onClick={() => setPage('status')}>
                    جرّب اللوحة الآن
                  </button>
                  <button className={s.btn} style={{ padding: '0.7rem 1.4rem' }} onClick={() => setPage('pricing')}>
                    الأسعار
                  </button>
                </div>
              </div>
              <div className={s.card} style={{ boxShadow: 'var(--shadow)' }}>
                <div className={s.cardHead}>
                  <h3>معاينة حيّة لصفحة الحالة</h3>
                  <Tag t={allUp ? 'ok' : 'bad'}>{allUp ? 'كل الأنظمة تعمل' : 'عطل جزئي'}</Tag>
                </div>
                {monitors.slice(0, 3).map((m) => (
                  <MonitorRow key={m.id} m={m} history={history[m.id] ?? []} status={status(m.id)} uptime={uptime(m.id)} compact />
                ))}
              </div>
            </section>
            <section className={s.stats}>
              {[
                ['99.98%', 'متوسط توفر عملائنا'],
                ['30 ث', 'أقصر فاصل بين الفحوص'],
                ['< 60 ث', 'من العطل حتى التنبيه'],
                ['3', 'مناطق فحص مستقلة'],
              ].map(([v, l]) => (
                <div key={l} className={s.card} style={{ textAlign: 'center' }}>
                  <strong className={s.num} style={{ fontSize: '1.8rem', color: 'var(--text-strong)', display: 'block' }}>
                    {v}
                  </strong>
                  <span className={s.muted}>{l}</span>
                </div>
              ))}
            </section>
          </>
        )}

        {page === 'pricing' && <Pricing current={plan} onPick={(id) => (setPlan(id), show(`فُعّلت خطة «${plans.find((p) => p.id === id)!.name}» في هذا النموذج`), setPage('status'))} />}

        {page === 'docs' && <Docs />}

        {page === 'status' && (
          <>
            <PageHead title="لوحة المراقبة وصفحة الحالة" sub={`الخطة: ${plans.find((p) => p.id === plan)!.name} · ${monitors.length}/${limit} مراقبات`}>
              <button className={s.btn} onClick={() => setPage('pricing')}>
                ترقية الخطة
              </button>
            </PageHead>
            <div className={s.card} style={{ textAlign: 'center', padding: '1.5rem', borderColor: allUp ? 'var(--forest-light)' : 'var(--umber-light)' }}>
              <strong style={{ fontSize: 'var(--text-lg)', color: 'var(--text-strong)', display: 'inline-flex', gap: 10, alignItems: 'center' }}>
                <Pulse ok={allUp} /> {allUp ? 'كل الأنظمة تعمل بشكل طبيعي' : 'بعض الخدمات تواجه مشكلة'}
              </strong>
            </div>
            <div className={s.card}>
              {monitors.map((m) => (
                <MonitorRow
                  key={m.id}
                  m={m}
                  history={history[m.id] ?? []}
                  status={status(m.id)}
                  uptime={uptime(m.id)}
                  onDelete={() => {
                    setMonitors((all) => all.filter((x) => x.id !== m.id));
                    show(`حُذفت مراقبة «${m.name}»`);
                  }}
                />
              ))}
              {monitors.length === 0 && <p className={s.muted}>لا مراقبات. أضف أول رابط بالأسفل.</p>}
            </div>
            <AddMonitor
              disabled={monitors.length >= limit}
              limit={limit}
              onAdd={(name, url) => {
                const m: Monitor = { id: uid(), name, url, flaky: 0.03, base: 150 + Math.round(Math.random() * 300) };
                setMonitors((all) => [...all, m]);
                setHistory((h) => ({ ...h, [m.id]: [] }));
                show(`بدأت مراقبة ${url}`);
              }}
            />
          </>
        )}
      </div>
      <footer style={{ borderTop: '1px solid var(--border)', padding: '20px clamp(16px, 4vw, 48px)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', textAlign: 'center' }}>
        نبض — موقع منتج تجريبي ضمن معرض الأعمال. الفحوص هنا محاكاة داخل المتصفح ولا تتصل بالروابط المضافة.
      </footer>
      <Toast toast={toast} />
    </div>
  );
}

function Pulse({ ok }: { ok: boolean }) {
  return (
    <span aria-hidden="true" style={{ position: 'relative', width: 12, height: 12, display: 'inline-block' }}>
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: ok ? '#3fa38f' : '#d0566a' }} />
      <span style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: `2px solid ${ok ? '#3fa38f' : '#d0566a'}`, opacity: 0.5, animation: 'nabdPulse 1.6s ease-out infinite' }} />
      <style>{'@keyframes nabdPulse{from{transform:scale(.6);opacity:.8}to{transform:scale(1.6);opacity:0}}'}</style>
    </span>
  );
}

function MonitorRow({ m, history, status, uptime, compact, onDelete }: { m: Monitor; history: Check[]; status: string; uptime: number; compact?: boolean; onDelete?: () => void }) {
  const last = history.filter((c) => c.ok).at(-1);
  const slots = [...Array(Math.max(0, SLOTS - history.length)).fill(null), ...history] as (Check | null)[];
  return (
    <div style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
      <div className={s.spread} style={{ marginBottom: 8 }}>
        <div style={{ minWidth: 0 }}>
          <b>{m.name}</b>
          {!compact && (
            <div className={`${s.small} ${s.muted}`} dir="ltr" style={{ textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {m.url}
            </div>
          )}
        </div>
        <div className={s.row} style={{ flexWrap: 'nowrap' }}>
          {!compact && last && <span className={`${s.small} ${s.muted} ${s.num}`}>{last.ms}ms</span>}
          <span className={`${s.small} ${s.num}`}>{fmt(uptime, 2)}%</span>
          <Tag t={status === 'up' ? 'ok' : status === 'down' ? 'bad' : 'warn'}>{status === 'up' ? 'يعمل' : status === 'down' ? 'متوقف' : 'متذبذب'}</Tag>
          {onDelete && (
            <button className={`${s.btn} ${s.sm}`} onClick={onDelete} aria-label={`حذف ${m.name}`}>
              ✕
            </button>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 2, direction: 'ltr' }} aria-hidden="true">
        {slots.map((c, i) => (
          <i key={i} title={c ? (c.ok ? `${c.ms}ms` : 'فشل') : 'لا بيانات'} style={{ flex: 1, height: compact ? 18 : 26, borderRadius: 3, background: !c ? 'var(--ornament-soft)' : c.ok ? '#3fa38f' : '#d0566a' }} />
        ))}
      </div>
    </div>
  );
}

function AddMonitor({ disabled, limit, onAdd }: { disabled: boolean; limit: number; onAdd: (name: string, url: string) => void }) {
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
    <form
      className={s.card}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || disabled) return;
        onAdd(name.trim() || new URL(url).hostname, url);
        setName('');
        setUrl('https://');
      }}
    >
      <h3>إضافة مراقبة</h3>
      <div className={s.formGrid}>
        <label className={s.field}>
          <span>الاسم</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: المتجر" />
        </label>
        <label className={s.field} style={{ gridColumn: 'span 2' }}>
          <span>الرابط</span>
          <input className={s.input} dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <button className={s.btnPrimary} disabled={!valid || disabled}>
          ابدأ المراقبة
        </button>
      </div>
      {disabled && <p className={`${s.small} ${s.warn}`} style={{ marginTop: 8 }}>بلغت حد خطتك ({limit} مراقبات). رقِّ الخطة لإضافة المزيد.</p>}
      {!valid && url.length > 8 && <p className={`${s.small} ${s.bad}`} style={{ marginTop: 8 }}>أدخل رابطاً كاملاً يبدأ بـhttps://</p>}
    </form>
  );
}

function Pricing({ current, onPick }: { current: PlanId; onPick: (id: PlanId) => void }) {
  const [yearly, setYearly] = useState(true);
  return (
    <>
      <div style={{ textAlign: 'center' }} className={s.stack}>
        <h2 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.4rem)', fontWeight: 800, color: 'var(--text-strong)' }}>خطط بسيطة، بلا رسوم مخفية</h2>
        <div>
          <div className={s.segmented}>
            <button aria-pressed={!yearly} onClick={() => setYearly(false)}>
              شهري
            </button>
            <button aria-pressed={yearly} onClick={() => setYearly(true)}>
              سنوي — وفّر 20%
            </button>
          </div>
        </div>
      </div>
      <div className={s.grid}>
        {plans.map((p) => {
          const price = yearly ? Math.round(p.price * 0.8) : p.price;
          const popular = 'popular' in p && p.popular;
          return (
            <div key={p.id} className={s.card} style={{ display: 'flex', flexDirection: 'column', gap: 12, borderColor: popular ? 'var(--accent)' : undefined, boxShadow: popular ? 'var(--shadow-soft)' : undefined }}>
              <div className={s.spread}>
                <h3 style={{ margin: 0 }}>{p.name}</h3>
                {popular && <Tag t="info">الأكثر اختياراً</Tag>}
              </div>
              <div>
                <strong className={s.num} style={{ fontSize: '2.4rem', fontWeight: 800, color: 'var(--text-strong)' }}>
                  ${price}
                </strong>
                <span className={s.muted}> / شهرياً{yearly && p.price ? ' (فوترة سنوية)' : ''}</span>
              </div>
              <p className={s.muted}>الفحص {p.interval}</p>
              <ul style={{ margin: 0, paddingInlineStart: '1.2em', flex: 1 }}>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <button className={popular ? s.btnPrimary : s.btn} disabled={current === p.id} onClick={() => onPick(p.id)}>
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
            <tr>
              <td>عدد المراقبات</td>
              {plans.map((p) => (
                <td key={p.id} className={s.num}>
                  {p.monitors}
                </td>
              ))}
            </tr>
            <tr>
              <td>فاصل الفحص</td>
              {plans.map((p) => (
                <td key={p.id}>{p.interval}</td>
              ))}
            </tr>
            <tr>
              <td>نطاق مخصص لصفحة الحالة</td>
              {plans.map((p) => (
                <td key={p.id}>{p.id === 'free' ? '—' : '✓'}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

function Docs() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string>('start');
  const words = q.trim().split(/\s+/).filter(Boolean);
  const results = docs.filter((d) => words.every((w) => d.title.includes(w) || d.body.includes(w)));
  const mark = (text: string): ReactNode => {
    if (!words.length) return text;
    const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
    return text.split(re).map((part, i) => (words.includes(part) ? <mark key={i}>{part}</mark> : part));
  };
  const article = results.find((d) => d.id === open) ?? results[0];
  return (
    <>
      <PageHead title="الوثائق" sub="ابحث في كل المقالات؛ تُظلَّل الكلمات المطابقة." />
      <input className={s.input} style={{ fontSize: 'var(--text-md)', padding: '0.7rem 1rem' }} placeholder="ابحث: تنبيه، SSL، صفحة الحالة…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
        <ul className={`${s.card} ${s.list}`} style={{ flex: '1 1 220px', padding: '6px 14px' }}>
          {results.map((d) => (
            <li key={d.id}>
              <button onClick={() => setOpen(d.id)} style={{ border: 0, background: 'none', padding: 0, textAlign: 'start', fontWeight: article?.id === d.id ? 800 : 400, color: article?.id === d.id ? 'var(--text-strong)' : 'var(--text-muted)' }}>
                {mark(d.title)}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className={s.muted}>لا نتائج لـ«{q}»</li>}
        </ul>
        {article && (
          <article className={s.card} style={{ flex: '3 1 360px' }}>
            <h3 style={{ fontSize: 'var(--text-lg)' }}>{mark(article.title)}</h3>
            <p style={{ fontSize: 'var(--text-md)', lineHeight: 1.9 }}>{mark(article.body)}</p>
          </article>
        )}
      </div>
    </>
  );
}
