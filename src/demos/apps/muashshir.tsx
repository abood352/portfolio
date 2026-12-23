import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type FormEvent, type PointerEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './muashshir.module.css';

/* ───────── بيانات المتجر الافتراضي ───────── */
const APP = 'مؤشر';
const DOMAIN = 'rimal-store.example';
const pages = ['live', 'traffic', 'content', 'goals', 'links'] as const;
type PageId = (typeof pages)[number];
type Go = (p: PageId, param?: string) => void;
type Href = (p: PageId, param?: string) => string;

const nav: { id: PageId; label: string; icon: IconName }[] = [
  { id: 'live', label: 'الآن', icon: 'activity' },
  { id: 'traffic', label: 'الزيارات', icon: 'chart' },
  { id: 'content', label: 'الصفحات', icon: 'doc' },
  { id: 'goals', label: 'الأهداف', icon: 'flag' },
  { id: 'links', label: 'الروابط', icon: 'link' },
];

interface SitePage {
  id: string;
  title: string;
  path: string;
  share: number;
  secs: number;
  exit: number;
}
const sitePages: SitePage[] = [
  { id: 'home', title: 'الرئيسية', path: '/', share: 0.31, secs: 42, exit: 34 },
  { id: 'products', title: 'كل المنتجات', path: '/products', share: 0.24, secs: 75, exit: 22 },
  { id: 'oud-box', title: 'صندوق العود الهادئ', path: '/products/oud-box', share: 0.14, secs: 96, exit: 29 },
  { id: 'gift-guide', title: 'دليل اختيار الهدايا', path: '/blog/gift-guide', share: 0.11, secs: 188, exit: 58 },
  { id: 'cart', title: 'سلة المشتريات', path: '/cart', share: 0.09, secs: 51, exit: 38 },
  { id: 'checkout', title: 'إتمام الطلب', path: '/checkout', share: 0.06, secs: 120, exit: 27 },
  { id: 'thanks', title: 'تأكيد الطلب', path: '/checkout/done', share: 0.025, secs: 18, exit: 81 },
  { id: 'contact', title: 'تواصل معنا', path: '/contact', share: 0.025, secs: 64, exit: 62 },
];

const sources = [
  { id: 'search', name: 'محركات البحث', share: 0.38, drift: 0.09 },
  { id: 'direct', name: 'زيارة مباشرة', share: 0.24, drift: -0.03 },
  { id: 'social', name: 'شبكات التواصل', share: 0.2, drift: 0.17 },
  { id: 'referral', name: 'مواقع محيلة', share: 0.1, drift: -0.12 },
  { id: 'email', name: 'النشرة البريدية', share: 0.08, drift: 0.05 },
] as const;
type SourceId = (typeof sources)[number]['id'];

const mediums: { id: string; label: string; source: SourceId }[] = [
  { id: 'social', label: 'منشور اجتماعي', source: 'social' },
  { id: 'email', label: 'بريد', source: 'email' },
  { id: 'cpc', label: 'إعلان مدفوع', source: 'search' },
  { id: 'referral', label: 'موقع شريك', source: 'referral' },
];

const cities = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'المدينة المنورة', 'أبها', 'تبوك', 'بريدة', 'الطائف', 'حائل'];
const devices = ['جوال', 'جوال', 'جوال', 'حاسوب', 'جهاز لوحي'];

/* ───────── توليد ثابت (لا عشوائية أثناء الرسم) ───────── */
const rand = (n: number) => {
  const v = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};
const pickWeighted = <T extends { share: number }>(list: readonly T[], r: number): T => {
  let left = r * list.reduce((a, i) => a + i.share, 0);
  for (const item of list) {
    left -= item.share;
    if (left <= 0) return item;
  }
  return list[list.length - 1];
};

type Metric = 'visits' | 'views' | 'orders';
const metricLabel: Record<Metric, string> = { visits: 'الزيارات', views: 'مشاهدات الصفحات', orders: 'الطلبات' };

interface Day {
  iso: string;
  visits: number;
  views: number;
  orders: number;
}
/** `ago` أيام قبل اليوم. القيم تعتمد على رقم اليوم المطلق فلا تتغير بين الزيارات. */
function dayData(ago: number): Day {
  const iso = addDays(todayIso(), -ago);
  const n = Math.floor(Date.parse(iso) / 86_400_000);
  const week = new Date(iso).getUTCDay();
  const weekend = week === 4 || week === 5 ? 1.22 : week === 6 ? 1.1 : 1;
  const trend = 1 + Math.max(0, 180 - ago) / 520;
  const visits = Math.round(820 * weekend * trend * (0.84 + rand(n) * 0.34));
  return { iso, visits, views: Math.round(visits * (2.6 + rand(n + 7) * 0.7)), orders: Math.round(visits * (0.018 + rand(n + 13) * 0.014)) };
}
/** الأقدم أولاً */
const series = (from: number, len: number) => Array.from({ length: len }, (_, i) => dayData(from + len - 1 - i));
const total = (days: Day[], m: Metric) => days.reduce((a, d) => a + d[m], 0);
function sourceTotal(days: Day[], index: number, previous: boolean) {
  const src = sources[index];
  const factor = previous ? 1 - src.drift : 1;
  return Math.round(days.reduce((a, d, i) => a + d.visits * src.share * factor * (0.9 + rand(i * 7 + index * 31) * 0.2), 0));
}
const change = (now: number, before: number) => (before ? ((now - before) / before) * 100 : 0);
const duration = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

/* ───────── المحاكاة اللحظية ───────── */
const hitsAt = (t: number) => Math.max(0, Math.round(1.6 + Math.sin(t / 9) * 0.9 + (rand(t + 5000) - 0.5) * 3));

interface Visit {
  key: string;
  t: number;
  city: string;
  device: string;
  page: SitePage;
  from: string;
  test: boolean;
}
interface TestHit {
  key: string;
  t: number;
  linkId: string;
}
interface UtmLink {
  id: string;
  path: string;
  source: string;
  medium: string;
  campaign: string;
  created: string;
  base: number;
  hits: number;
}
interface Goal {
  id: string;
  name: string;
  pageId: string;
  target: number;
}

const seedLinks = (): UtmLink[] => [
  { id: 'k1', path: '/products/oud-box', source: 'newsletter', medium: 'email', campaign: 'winter-gifts', created: addDays(todayIso(), -12), base: 486, hits: 0 },
  { id: 'k2', path: '/blog/gift-guide', source: 'snap-story', medium: 'social', campaign: 'winter-gifts', created: addDays(todayIso(), -5), base: 213, hits: 0 },
];
const seedGoals = (): Goal[] => [
  { id: 'g1', name: 'طلبات مكتملة', pageId: 'thanks', target: 2500 },
  { id: 'g2', name: 'قراءة دليل الهدايا', pageId: 'gift-guide', target: 8000 },
  { id: 'g3', name: 'رسائل التواصل', pageId: 'contact', target: 2600 },
];

const urlOf = (l: Pick<UtmLink, 'path' | 'source' | 'medium' | 'campaign'>) =>
  `${DOMAIN}${l.path}?utm_source=${encodeURIComponent(l.source)}&utm_medium=${encodeURIComponent(l.medium)}&utm_campaign=${encodeURIComponent(l.campaign)}`;

function visitsBetween(from: number, to: number, tests: TestHit[], links: UtmLink[]) {
  const out: Visit[] = [];
  for (let t = to; t >= from; t--) {
    for (const hit of tests) {
      if (hit.t !== t) continue;
      const link = links.find((l) => l.id === hit.linkId);
      if (!link) continue;
      const page = sitePages.find((p) => p.path === link.path) ?? sitePages[0];
      out.push({ key: hit.key, t, city: 'الرياض', device: 'جوال', page, from: `حملة ${link.campaign}`, test: true });
    }
    for (let j = 0; j < hitsAt(t); j++) {
      const seed = t * 17 + j * 101;
      out.push({
        key: `${t}-${j}`,
        t,
        city: cities[Math.floor(rand(seed + 1) * cities.length)],
        device: devices[Math.floor(rand(seed + 2) * devices.length)],
        page: pickWeighted(sitePages, rand(seed + 3)),
        from: pickWeighted(sources, rand(seed + 4)).name,
        test: false,
      });
    }
  }
  return out;
}

/* ───────── أجزاء مشتركة ───────── */
function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span className={`${x.delta} ${up ? x.up : x.down}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span className={x.srOnly}>{up ? 'ارتفاع' : 'انخفاض'}</span>
      <bdi className={s.num}>{Math.abs(value).toFixed(1)}%</bdi>
    </span>
  );
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const min = Math.min(...values);
  const points = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${26 - ((v - min) / Math.max(1, max - min)) * 22}`).join(' ');
  return (
    <svg className={x.spark} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

/** أثر النبض: عمود حاد لكل ثانية خلال آخر دقيقة */
function Trace({ tick, extra }: { tick: number; extra: TestHit[] }) {
  const values = Array.from({ length: 60 }, (_, i) => {
    const t = tick - 59 + i;
    return hitsAt(t) + extra.filter((h) => h.t === t).length;
  });
  const path = values
    .map((v, i) => {
      const cx = i * 10 + 5;
      const h = v * 24;
      return `L${cx - 4} 130 L${cx - 1} ${130 - h} L${cx + 2} ${130 + h * 0.18} L${cx + 4} 130`;
    })
    .join(' ');
  return (
    <svg className={x.trace} viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={`وصول الزوار خلال آخر 60 ثانية، المجموع ${values.reduce((a, b) => a + b, 0)}`}>
      <path d={`M0 130 ${path} L600 130`} />
      <circle cx="595" cy={130 - values[59] * 24} r="4" />
    </svg>
  );
}

/* ───────── صفحة الآن ───────── */
function LiveView({ tick, running, toggle, tests, links, goals, href, go }: {
  tick: number;
  running: boolean;
  toggle: () => void;
  tests: TestHit[];
  links: UtmLink[];
  goals: Goal[];
  href: Href;
  go: Go;
}) {
  const [device, setDevice] = useState<string>('الكل');
  const recent = visitsBetween(tick - 29, tick, tests, links);
  const shown = recent.filter((v) => device === 'الكل' || v.device === device);
  const goalHits = visitsBetween(tick - 59, tick, tests, links).filter((v) => goals.some((g) => g.pageId === v.page.id));
  const byPage = sitePages
    .map((p) => ({ p, n: shown.filter((v) => v.page.id === p.id).length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  const top = byPage[0]?.n ?? 1;
  return (
    <>
      <section className={x.monitor} aria-labelledby="mu-live-title">
        <div className={x.monitorHead}>
          <div>
            <h1 id="mu-live-title">
              <bdi className={x.big}>{recent.length}</bdi>
              <span>زائر نشط على المتجر</span>
            </h1>
            <p>
              {running ? 'يتحدث كل ثانية، والبيانات محاكاة.' : 'العرض متوقف مؤقتاً عند آخر قراءة.'}{' '}
              <span className={x.keep}>
                أهداف محققة في آخر دقيقة:{' '}
                <bdi className={s.num}>{goalHits.length}</bdi>
              </span>
            </p>
          </div>
          <button type="button" className={s.btn} onClick={toggle} aria-pressed={!running}>
            <Icon name={running ? 'pause' : 'play'} />
            {running ? 'إيقاف مؤقت' : 'متابعة البث'}
          </button>
        </div>
        <Trace tick={tick} extra={tests} />
        <div className={x.axis} aria-hidden="true">
          <span>قبل 60 ثانية</span>
          <span>قبل 30 ثانية</span>
          <span>الآن</span>
        </div>
      </section>

      <div className={s.segmented} role="group" aria-label="تصفية حسب الجهاز">
        {['الكل', 'جوال', 'حاسوب', 'جهاز لوحي'].map((d) => (
          <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}>
            {d}
          </button>
        ))}
      </div>

      <div className={x.split}>
        <section className={x.panel}>
          <h2>أين هم الآن</h2>
          {byPage.length === 0 ? (
            <p className={s.empty}>لا يوجد زوار من هذا الجهاز في اللحظة الحالية.</p>
          ) : (
            <ul className={x.bars}>
              {byPage.map(({ p, n }) => (
                <li key={p.id}>
                  <Link to={href('content', p.id)} go={() => go('content', p.id)} className={x.barRow}>
                    <i style={{ transform: `scaleX(${n / top})` }} />
                    <span>{p.title}</span>
                    <bdi className={s.num}>{n}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={x.panel}>
          <h2>آخر الواصلين</h2>
          {shown.length === 0 ? (
            <p className={s.empty}>في انتظار أول زائر.</p>
          ) : (
            <ol className={x.feed}>
              {shown.slice(0, 9).map((v) => {
                const goal = goals.find((g) => g.pageId === v.page.id);
                return (
                  <li key={v.key} className={v.test ? x.feedTest : undefined}>
                    <div>
                      <strong>
                        {v.city}، {v.device}
                      </strong>
                      <span>
                        {v.page.title} · {v.from}
                      </span>
                      {v.test && <Tag t="info">زيارتك التجريبية</Tag>}
                      {goal && <Tag t="ok">هدف: {goal.name}</Tag>}
                    </div>
                    <small>{tick - v.t === 0 ? 'الآن' : <>قبل <bdi className={s.num}>{tick - v.t}</bdi> ث</>}</small>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ now, before, metric, compare }: { now: Day[]; before: Day[]; metric: Metric; compare: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const last = now.length - 1;
  const at = hover === null ? last : Math.min(hover, last);
  const max = Math.max(1, ...now.map((d) => d[metric]), ...(compare ? before.map((d) => d[metric]) : [])) * 1.08;
  const xy = (days: Day[]) => days.map((d, i) => `${(i / last) * 1000},${260 - (d[metric] / max) * 250}`).join(' ');
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * last));
  };
  const day = now[at];
  const prev = before[at];
  return (
    <figure className={x.chart}>
      <figcaption aria-live="polite">
        <span>
          <i className={x.keyNow} />
          {gDate(day.iso)}: <bdi className={s.num}>{fmt(day[metric])}</bdi>
        </span>
        {compare && (
          <span>
            <i className={x.keyPrev} />
            {gDate(prev.iso)}: <bdi className={s.num}>{fmt(prev[metric])}</bdi>
            <Delta value={change(day[metric], prev[metric])} />
          </span>
        )}
      </figcaption>
      <div className={x.plot} dir="ltr">
        <div className={x.yAxis} aria-hidden="true">
          {[1, 0.5, 0].map((f) => (
            <span key={f}>{fmt(Math.round(max * f))}</span>
          ))}
        </div>
        <div className={x.canvas} onPointerMove={move} onPointerDown={move}>
          <svg viewBox="0 0 1000 260" preserveAspectRatio="none" role="img" aria-label={`${metricLabel[metric]} من ${gDate(now[0].iso)} إلى ${gDate(now[last].iso)}، المجموع ${fmt(total(now, metric))}`}>
            {[10, 135, 260].map((y) => (
              <line key={y} x1="0" x2="1000" y1={y} y2={y} className={x.grid} />
            ))}
            <polygon className={x.area} points={`0,260 ${xy(now)} 1000,260`} />
            {compare && <polyline className={x.linePrev} points={xy(before)} />}
            <polyline className={x.lineNow} points={xy(now)} />
            <line className={x.cursor} x1={(at / last) * 1000} x2={(at / last) * 1000} y1="0" y2="260" />
          </svg>
        </div>
      </div>
      <input
        type="range"
        dir="ltr"
        className={x.scrub}
        min={0}
        max={last}
        value={at}
        onChange={(e) => setHover(Number(e.target.value))}
        aria-label="اختيار يوم على الرسم"
        aria-valuetext={`${gDate(day.iso)}، ${fmt(day[metric])}`}
      />
    </figure>
  );
}

/* ───────── صفحة الزيارات ───────── */
function TrafficView({ links, href, go }: { links: UtmLink[]; href: Href; go: Go }) {
  const [range, setRange] = useState(30);
  const [compare, setCompare] = useState(true);
  const [metric, setMetric] = useState<Metric>('visits');
  const [source, setSource] = useState<SourceId | null>(null);
  const now = series(0, range);
  const before = series(range, range);
  const scale = (days: Day[], previous: boolean): Day[] => {
    if (!source) return days;
    const i = sources.findIndex((q) => q.id === source);
    const share = sources[i].share * (previous ? 1 - sources[i].drift : 1);
    return days.map((d, k) => {
      const f = share * (0.9 + rand(k * 7 + i * 31) * 0.2);
      return { iso: d.iso, visits: Math.round(d.visits * f), views: Math.round(d.views * f), orders: Math.round(d.orders * f) };
    });
  };
  const cur = scale(now, false);
  const old = scale(before, true);
  const rows = sources
    .map((src, i) => {
      const fromLinks = links.filter((l) => mediums.find((m) => m.id === l.medium)?.source === src.id).reduce((a, l) => a + l.hits, 0);
      return { ...src, n: sourceTotal(now, i, false) + fromLinks, p: sourceTotal(before, i, true) };
    })
    .sort((a, b) => b.n - a.n);
  const top = rows[0].n;
  const active = rows.find((r) => r.id === source);
  return (
    <>
      <header className={x.head}>
        <h1>{active ? `زيارات ${active.name}` : 'حركة الزيارات'}</h1>
        <div className={s.row}>
          <div className={s.segmented} role="group" aria-label="الفترة">
            {[7, 30, 90].map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                <bdi>{r}</bdi> {r === 7 ? 'أيام' : 'يوماً'}
              </button>
            ))}
          </div>
          <button type="button" className={`${s.btn} ${compare ? x.on : ''}`} aria-pressed={compare} onClick={() => setCompare((c) => !c)}>
            {compare && <Icon name="check" />}
            مقارنة بالفترة السابقة
          </button>
        </div>
      </header>

      <section className={x.panel}>
        <div className={x.metrics} role="group" aria-label="المقياس المعروض">
          {(Object.keys(metricLabel) as Metric[]).map((m) => (
            <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}>
              <span>{metricLabel[m]}</span>
              <bdi>{fmt(total(cur, m))}</bdi>
              {compare && <Delta value={change(total(cur, m), total(old, m))} />}
            </button>
          ))}
        </div>
        <Chart now={cur} before={old} metric={metric} compare={compare} />
      </section>

      <div className={x.split}>
        <section className={x.panel}>
          <div className={s.spread}>
            <h2>مصادر الزيارات</h2>
            {source && (
              <button type="button" className={s.btn} onClick={() => setSource(null)}>
                <Icon name="x" />
                كل المصادر
              </button>
            )}
          </div>
          <ul className={x.bars}>
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" className={x.barRow} aria-pressed={source === r.id} onClick={() => setSource(source === r.id ? null : r.id)}>
                  <i style={{ transform: `scaleX(${r.n / top})` }} />
                  <span>{r.name}</span>
                  <bdi className={s.num}>{fmt(r.n)}</bdi>
                  <Delta value={change(r.n, r.p)} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.panel}>
          <div className={s.spread}>
            <h2>أعلى الصفحات</h2>
            <Link to={href('content')} go={() => go('content')} className={x.more}>
              كل الصفحات <Icon name="chevL" />
            </Link>
          </div>
          <ul className={x.bars}>
            {sitePages.slice(0, 5).map((p) => (
              <li key={p.id}>
                <Link to={href('content', p.id)} go={() => go('content', p.id)} className={x.barRow}>
                  <i style={{ transform: `scaleX(${p.share / sitePages[0].share})` }} />
                  <span>{p.title}</span>
                  <bdi className={s.num}>{fmt(Math.round(total(cur, 'views') * p.share))}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

/* ───────── صفحات المتجر ───────── */
function ContentView({ param, href, go }: { param: string; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const month = series(0, 30);
  const views = total(month, 'views');
  const back = (
    <Link to={href('content')} go={() => go('content')} className={x.more}>
      <Icon name="chevR" /> كل الصفحات
    </Link>
  );
  if (param) {
    const p = sitePages.find((q) => q.id === param);
    if (!p)
      return (
        <>
          <h1 className={x.srOnly}>صفحة غير موجودة</h1>
          <Empty icon="search" title="هذه الصفحة غير مسجلة" hint="قد يكون الرابط قديماً." action={back} />
        </>
      );
    const daily = month.map((d, i) => Math.round(d.views * p.share * (0.85 + rand(i * 3 + p.share * 900) * 0.3)));
    const facts = [
      ['المشاهدات في 30 يوماً', fmt(daily.reduce((a, b) => a + b, 0))],
      ['متوسط البقاء', duration(p.secs)],
      ['نسبة المغادرة', `${p.exit}%`],
    ];
    return (
      <>
        {back}
        <header className={x.head}>
          <h1>{p.title}</h1>
          <bdi className={x.path} dir="ltr">{DOMAIN + p.path}</bdi>
        </header>
        <dl className={x.facts}>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd dir="ltr">{v}</dd>
            </div>
          ))}
        </dl>
        <section className={x.panel}>
          <h2>المشاهدات اليومية</h2>
          <Chart now={month.map((d, i) => ({ ...d, views: daily[i] }))} before={month} metric="views" compare={false} />
        </section>
      </>
    );
  }
  const list = sitePages.filter((p) => `${p.title} ${p.path}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <header className={x.head}>
        <h1>صفحات المتجر</h1>
        <label className={s.field}>
          <span>ابحث بالعنوان أو المسار</span>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </header>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد صفحة مطابقة"
          action={
            <button type="button" className={s.btn} onClick={() => setQuery('')}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.pageList}>
          {list.map((p, i) => (
            <li key={p.id}>
              <Link to={href('content', p.id)} go={() => go('content', p.id)} className={x.pageRow}>
                <span className={x.pageName}>
                  <strong>{p.title}</strong>
                  <bdi dir="ltr">{p.path}</bdi>
                </span>
                <Spark values={month.slice(-14).map((d, k) => d.views * (0.8 + rand(k + i * 41) * 0.4))} />
                <span className={x.cell}>
                  <bdi>{fmt(Math.round(views * p.share))}</bdi>
                  <small>مشاهدة</small>
                </span>
                <span className={x.cell}>
                  <bdi>{duration(p.secs)}</bdi>
                  <small>مدة البقاء</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── الأهداف والقمع ───────── */
function GoalDialog({ onClose, onSave }: { onClose: () => void; onSave: (g: Goal) => void }) {
  const [name, setName] = useState('');
  const [pageId, setPageId] = useState('cart');
  const [target, setTarget] = useState('1000');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل.' : '';
  const n = Number(target);
  const targetError = !Number.isInteger(n) || n < 1 ? 'المستهدف عدد صحيح أكبر من صفر.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !targetError) run(() => onSave({ id: uid(), name: name.trim(), pageId, target: n }), 500);
  };
  return (
    <Dialog title="هدف جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>اسم الهدف</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={s.field}>
          <span>يتحقق عند زيارة</span>
          <select className={s.input} value={pageId} onChange={(e) => setPageId(e.target.value)}>
            {sitePages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>المستهدف خلال 30 يوماً</span>
          <input className={s.input} inputMode="numeric" dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && !!targetError} />
          {tried && targetError && <em className={x.error}>{targetError}</em>}
        </label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'يجري الحفظ' : 'حفظ الهدف'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const funnelSteps = [
  { label: 'دخلوا المتجر', mobile: 1, desktop: 1 },
  { label: 'شاهدوا منتجاً', mobile: 0.54, desktop: 0.62 },
  { label: 'أضافوا إلى السلة', mobile: 0.17, desktop: 0.23 },
  { label: 'بدؤوا إتمام الطلب', mobile: 0.072, desktop: 0.12 },
  { label: 'أكملوا الطلب', mobile: 0.022, desktop: 0.041 },
];

function GoalsView({ goals, onDelete, onAdd }: { goals: Goal[]; onDelete: (g: Goal) => void; onAdd: () => void }) {
  const [device, setDevice] = useState<'all' | 'mobile' | 'desktop'>('all');
  const month = series(0, 30);
  const visits = total(month, 'visits');
  const views = total(month, 'views');
  const base = visits * (device === 'all' ? 1 : device === 'mobile' ? 0.68 : 0.32);
  const steps = funnelSteps.map((st) => ({
    label: st.label,
    n: Math.round(base * (device === 'all' ? st.mobile * 0.68 + st.desktop * 0.32 : st[device])),
  }));
  const worst = steps.slice(1).reduce((w, st, i) => (st.n / steps[i].n < steps[w].n / steps[w - 1].n ? i + 1 : w), 1);
  return (
    <>
      <header className={x.head}>
        <h1>الأهداف ومسار الشراء</h1>
        <div className={s.segmented} role="group" aria-label="الجهاز في مسار الشراء">
          {([['all', 'كل الأجهزة'], ['mobile', 'جوال'], ['desktop', 'حاسوب']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      <section className={x.panel}>
        <h2>مسار الشراء خلال 30 يوماً</h2>
        <ol className={x.funnel}>
          {steps.map((st, i) => (
            <li key={st.label}>
              <div className={x.funnelLabel}>
                <span>{st.label}</span>
                <bdi className={s.num}>{fmt(st.n)}</bdi>
              </div>
              <div className={x.funnelTrack}>
                <i style={{ transform: `scaleX(${Math.max(0.02, st.n / steps[0].n)})` }} />
              </div>
              {i > 0 && (
                <small className={i === worst ? x.worst : undefined}>
                  انتقل <bdi className={s.num}>{((st.n / steps[i - 1].n) * 100).toFixed(1)}%</bdi> من الخطوة السابقة
                  {i === worst && '، وهنا أكبر تسرّب'}
                </small>
              )}
            </li>
          ))}
        </ol>
      </section>
      <section className={x.panel}>
        <div className={s.spread}>
          <h2>أهدافك ({arCount(goals.length, 'هدف واحد', 'هدفان', 'أهداف', 'هدفاً')})</h2>
          <button type="button" className={s.btnPrimary} onClick={onAdd}>
            <Icon name="plus" />
            هدف جديد
          </button>
        </div>
        {goals.length === 0 ? (
          <Empty icon="flag" title="لا توجد أهداف بعد" hint="حدد صفحة يعني الوصول إليها نجاحاً." />
        ) : (
          <ul className={x.goals}>
            {goals.map((g) => {
              const p = sitePages.find((q) => q.id === g.pageId) ?? sitePages[0];
              const done = Math.round(views * p.share);
              const pct = (done / g.target) * 100;
              const state: { t: Tone; text: string } = pct >= 100 ? { t: 'ok', text: 'تحقق' } : pct >= 70 ? { t: 'warn', text: 'قريب' } : { t: 'bad', text: 'متأخر' };
              return (
                <li key={g.id}>
                  <div className={x.goalName}>
                    <strong>{g.name}</strong>
                    <span>زيارة {p.title}</span>
                  </div>
                  <Tag t={state.t}>{state.text}</Tag>
                  <button type="button" className={x.iconBtn} aria-label={`حذف هدف ${g.name}`} onClick={() => onDelete(g)}>
                    <Icon name="trash" />
                  </button>
                  <div className={x.meter} role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))}>
                    <i style={{ transform: `scaleX(${Math.min(1, pct / 100)})` }} />
                  </div>
                  <small>
                    <bdi className={s.num}>{fmt(done)}</bdi> من <bdi className={s.num}>{fmt(g.target)}</bdi> ({Math.round(pct)}%)
                  </small>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── منشئ روابط الحملات ───────── */
const slug = /^[a-z0-9][a-z0-9_-]*$/;
const blank = { path: '/products', source: '', medium: 'social', campaign: '' };

function LinksView({ links, onSave, onDelete, onTest, onCopy, href, go }: {
  links: UtmLink[];
  onSave: (l: UtmLink) => void;
  onDelete: (l: UtmLink) => void;
  onTest: (l: UtmLink) => void;
  onCopy: (text: string) => void;
  href: Href;
  go: Go;
}) {
  const [form, setForm] = useState(blank);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (key: keyof typeof blank, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const clean = { ...form, path: form.path.trim(), source: form.source.trim().toLowerCase(), campaign: form.campaign.trim().toLowerCase() };
  const errors = {
    path: !clean.path.startsWith('/') || /\s|\?|:\/\//.test(clean.path) ? 'اكتب المسار فقط، يبدأ بعلامة / ودون مسافات أو معاملات.' : '',
    source: !slug.test(clean.source) ? 'المصدر مطلوب: أحرف إنجليزية وأرقام وشرطة فقط.' : '',
    campaign: !slug.test(clean.campaign) ? 'اسم الحملة مطلوب: أحرف إنجليزية وأرقام وشرطة فقط.' : links.some((l) => urlOf(l) === urlOf(clean)) ? 'هذا الرابط محفوظ من قبل.' : '',
  };
  const valid = !errors.path && !errors.source && !errors.campaign;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    run(() => {
      onSave({ ...clean, id: uid(), created: todayIso(), base: 0, hits: 0 });
      setForm(blank);
      setTried(false);
    });
  };
  const field = (key: 'path' | 'source' | 'campaign', label: string, placeholder: string) => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} dir="ltr" value={form[key]} placeholder={placeholder} onChange={(e) => set(key, e.target.value)} aria-invalid={tried && !!errors[key]} list={key === 'path' ? 'mu-paths' : undefined} />
      {tried && errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );
  return (
    <>
      <header className={x.head}>
        <h1>روابط الحملات</h1>
        <p>أنشئ رابطاً موسوماً لتعرف من أين جاء كل زائر.</p>
      </header>
      <form className={x.panel} onSubmit={submit} noValidate>
        <div className={x.formGrid}>
          {field('path', 'الصفحة المقصودة', '/products')}
          {field('source', 'المصدر (utm_source)', 'newsletter')}
          <label className={s.field}>
            <span>الوسيط (utm_medium)</span>
            <select className={s.input} value={form.medium} onChange={(e) => set('medium', e.target.value)}>
              {mediums.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          {field('campaign', 'الحملة (utm_campaign)', 'winter-gifts')}
        </div>
        <datalist id="mu-paths">
          {sitePages.map((p) => (
            <option key={p.id} value={p.path}>
              {p.title}
            </option>
          ))}
        </datalist>
        <output className={x.preview} dir="ltr">
          {urlOf({ ...clean, source: clean.source || '...', campaign: clean.campaign || '...' })}
        </output>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'يجري الحفظ' : 'حفظ الرابط'}
          </button>
          <button type="button" className={s.btn} disabled={!valid && !links.some((l) => urlOf(l) === urlOf(clean))} onClick={() => onCopy(urlOf(clean))}>
            <Icon name="copy" />
            نسخ
          </button>
        </div>
      </form>
      <section className={x.panel}>
        <h2>الروابط المحفوظة</h2>
        {links.length === 0 ? (
          <Empty icon="link" title="لا توجد روابط محفوظة" hint="املأ الحقول أعلاه ثم احفظ أول رابط." />
        ) : (
          <ul className={x.links}>
            {links.map((l) => (
              <li key={l.id}>
                <div className={s.spread}>
                  <strong dir="ltr">{l.campaign}</strong>
                  <span>
                    <bdi className={x.count}>{fmt(l.base + l.hits)}</bdi> زيارة
                  </span>
                </div>
                <bdi className={x.url} dir="ltr">{urlOf(l)}</bdi>
                <div className={s.spread}>
                  <small>أُنشئ في {gDate(l.created)}</small>
                  <div className={s.row}>
                    <button type="button" className={s.btn} onClick={() => onTest(l)}>
                      <Icon name="play" />
                      زيارة تجريبية
                    </button>
                    <button type="button" className={x.iconBtn} aria-label={`نسخ رابط ${l.campaign}`} onClick={() => onCopy(urlOf(l))}>
                      <Icon name="copy" />
                    </button>
                    <button type="button" className={x.iconBtn} aria-label={`حذف رابط ${l.campaign}`} onClick={() => onDelete(l)}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {links.some((l) => l.hits > 0) && (
          <Link to={href('live')} go={() => go('live')} className={x.more}>
            شاهد زياراتك التجريبية في البث <Icon name="chevL" />
          </Link>
        )}
      </section>
    </>
  );
}

/* ───────── التطبيق ───────── */
export default function Muashshir() {
  const { page, param, go, href } = useRoute('muashshir', pages, pages[0]);
  const [links, setLinks] = usePersisted<UtmLink[]>('muashshir:links', seedLinks);
  const [goals, setGoals] = usePersisted<Goal[]>('muashshir:goals', seedGoals);
  const [toast, show] = useToast();
  const [start] = useState(() => new Date());
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [tests, setTests] = useState<TestHit[]>([]);
  const [adding, setAdding] = useState(false);
  const [doomed, setDoomed] = useState<{ kind: 'link' | 'goal'; id: string; name: string } | null>(null);
  useTitle(`${nav.find((n) => n.id === page)?.label} — ${APP}`);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const online = visitsBetween(tick - 29, tick, tests, links).length;
  const clock = new Date(start.getTime() + tick * 1000);

  const test = (link: UtmLink) => {
    setTests((list) => [...list.filter((h) => tick - h.t < 60), { key: uid(), t: tick, linkId: link.id }]);
    setLinks((list) => list.map((l) => (l.id === link.id ? { ...l, hits: l.hits + 1 } : l)));
    show('وصلت الزيارة التجريبية وظهرت في البث');
  };
  const copy = (text: string) => {
    if (!navigator.clipboard) return show('تعذر النسخ، حدد الرابط وانسخه يدوياً', 'err');
    navigator.clipboard.writeText(text).then(
      () => show('نُسخ الرابط'),
      () => show('تعذر النسخ، حدد الرابط وانسخه يدوياً', 'err'),
    );
  };
  const confirmDelete = () => {
    if (!doomed) return;
    if (doomed.kind === 'link') setLinks((list) => list.filter((l) => l.id !== doomed.id));
    else setGoals((list) => list.filter((g) => g.id !== doomed.id));
    show(doomed.kind === 'link' ? 'حُذف الرابط' : 'حُذف الهدف');
    setDoomed(null);
  };

  const items = (className: string) =>
    nav.map((n) => (
      <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={className}>
        <Icon name={n.icon} />
        <span>{n.label}</span>
      </Link>
    ));

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.brand}>
          <svg viewBox="0 0 32 24" width="32" height="24" aria-hidden="true">
            <path d="M1 14h7l4-11 6 18 4-10 2 3h7" />
          </svg>
          <span>
            <strong>{APP}</strong>
            <small>متجر رِمال</small>
          </span>
        </div>
        <nav className={x.tabs} aria-label="أقسام مؤشر">
          {items(x.tab)}
        </nav>
        <Link to={href('live')} go={() => go('live')} className={x.chip}>
          <i className={running ? x.beat : x.still} key={running ? tick : 'paused'} />
          <span>
            <bdi className={s.num}>{online}</bdi> {running ? 'الآن' : 'متوقف'}
          </span>
          <bdi className={x.clock}>{timeLabel(clock.getHours() * 60 + clock.getMinutes())}</bdi>
        </Link>
      </header>

      <main className={x.main} key={`${page}/${param}`}>
        {page === 'live' && <LiveView tick={tick} running={running} toggle={() => setRunning((r) => !r)} tests={tests} links={links} goals={goals} href={href} go={go} />}
        {page === 'traffic' && <TrafficView links={links} href={href} go={go} />}
        {page === 'content' && <ContentView param={param} href={href} go={go} />}
        {page === 'goals' && <GoalsView goals={goals} onAdd={() => setAdding(true)} onDelete={(g) => setDoomed({ kind: 'goal', id: g.id, name: g.name })} />}
        {page === 'links' && (
          <LinksView
            links={links}
            onSave={(l) => {
              setLinks((list) => [l, ...list]);
              show('حُفظ الرابط، جرّب زيارة من خلاله');
            }}
            onDelete={(l) => setDoomed({ kind: 'link', id: l.id, name: l.campaign })}
            onTest={test}
            onCopy={copy}
            href={href}
            go={go}
          />
        )}
      </main>

      <nav className={x.dock} aria-label="التنقل">
        {items(x.dockItem)}
      </nav>

      {adding && (
        <GoalDialog
          onClose={() => setAdding(false)}
          onSave={(g) => {
            setGoals((list) => [...list, g]);
            setAdding(false);
            show('أضيف الهدف، وستظهر تحقيقاته في البث');
          }}
        />
      )}
      {doomed && (
        <Dialog title={doomed.kind === 'link' ? 'حذف الرابط' : 'حذف الهدف'} onClose={() => setDoomed(null)}>
          <p>
            سيُحذف «{doomed.name}» {doomed.kind === 'link' ? 'وعدّاد زياراته' : 'ومتابعة تقدمه'}. لا يمكن التراجع.
          </p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={confirmDelete}>
              حذف
            </button>
            <button type="button" className={s.btn} onClick={() => setDoomed(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
