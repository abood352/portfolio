import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import { arCount, gDate, timeLabel } from '../gulf';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './muashshir.module.css';

/* ───────── بيانات المتجر الافتراضي ───────── */
const APP = 'مؤشر';
const DOMAIN = 'rimal-store.example';
const pages = ['live', 'traffic', 'content', 'goals', 'links'] as const;
type PageId = (typeof pages)[number];
type Go = (p: PageId, param?: string) => void;
type Href = (p: PageId, param?: string) => string;

const nav: { id: PageId; label: string }[] = [
  { id: 'live', label: 'الآن' },
  { id: 'traffic', label: 'الزيارات' },
  { id: 'content', label: 'الصفحات' },
  { id: 'goals', label: 'الأهداف' },
  { id: 'links', label: 'الروابط' },
];
/** Seconds covered by the live view. */
const WINDOW = 30;
/** What the address bar shows: a page path, plus campaign values for a link. */
type Addr = { path: string; source?: string; medium?: string; campaign?: string };
type Select = (addr: Addr) => void;

interface SitePage {
  id: string;
  title: string;
  path: string;
  share: number;
  secs: number;
  exit: number;
  out?: boolean;
  /** A just published page: its views are fixed, not derived from the share. */
  fresh?: boolean;
}
const sitePages: SitePage[] = [
  { id: 'home', title: 'الرئيسية', path: '/', share: 0.287, secs: 42, exit: 34 },
  { id: 'products', title: 'كل المنتجات', path: '/products', share: 0.213, secs: 75, exit: 22 },
  { id: 'oud-box', title: 'طقم دهن عود كمبودي معتّق ٣ مل مع علبة هدية خشبية', path: '/products/oud-box', share: 0.163, secs: 96, exit: 29 },
  { id: 'gift-guide', title: 'دليل اختيار الهدايا', path: '/blog/gift-guide', share: 0.109, secs: 188, exit: 58 },
  { id: 'cart', title: 'سلة المشتريات', path: '/cart', share: 0.087, secs: 51, exit: 38 },
  { id: 'incense', title: 'مبخرة سيراميك رمادي', path: '/products/incense-grey', share: 0.057, secs: 33, exit: 71, out: true },
  { id: 'checkout', title: 'إتمام الطلب', path: '/checkout', share: 0.053, secs: 120, exit: 27 },
  { id: 'thanks', title: 'تأكيد الطلب', path: '/checkout/done', share: 0.019, secs: 0, exit: 81 },
  { id: 'contact', title: 'تواصل معنا', path: '/contact', share: 0.008, secs: 64, exit: 62 },
  { id: 'shipping', title: 'الشحن والاسترجاع', path: '/shipping', share: 0.004, secs: 71, exit: 44 },
  { id: 'year-end', title: 'تصفية نهاية السنة', path: '/offers/year-end', share: 0, secs: 27, exit: 50, fresh: true },
];

const sources = [
  { id: 'google', name: 'قوقل', share: 0.287, drift: 0.09 },
  { id: 'direct', name: 'مباشر', share: 0.196, drift: -0.03 },
  { id: 'snap', name: 'سناب شات', share: 0.173, drift: 0.17 },
  { id: 'tiktok', name: 'تيك توك', share: 0.118, drift: 0.24 },
  { id: 'instagram', name: 'إنستقرام', share: 0.094, drift: -0.12 },
  { id: 'whatsapp', name: 'واتساب', share: 0.071, drift: 0.06 },
  { id: 'email', name: 'النشرة البريدية', share: 0.043, drift: 0.05 },
  { id: 'unknown', name: 'غير معروف', share: 0.018, drift: -0.07 },
] as const;
type SourceId = (typeof sources)[number]['id'];

const mediums = [
  { id: 'social', label: 'منشور اجتماعي' },
  { id: 'email', label: 'بريد' },
  { id: 'cpc', label: 'إعلان مدفوع' },
  { id: 'referral', label: 'موقع شريك' },
];

const cities = [
  { name: 'الرياض', share: 0.34 },
  { name: 'جدة', share: 0.23 },
  { name: 'الدمام', share: 0.09 },
  { name: 'مكة المكرمة', share: 0.08 },
  { name: 'المدينة المنورة', share: 0.06 },
  { name: 'أبها', share: 0.04 },
  { name: 'تبوك', share: 0.03 },
  { name: 'بريدة', share: 0.03 },
  { name: 'الطائف', share: 0.03 },
  { name: 'غير معروف', share: 0.07 },
];
/** One device mix for the live feed and the purchase funnel. */
const deviceMix = [
  { id: 'mobile', name: 'جوال', share: 0.6, rates: [1, 0.54, 0.085, 0.045], conv: 0.022 },
  { id: 'desktop', name: 'حاسوب', share: 0.2, rates: [1, 0.62, 0.12, 0.068], conv: 0.041 },
  { id: 'tablet', name: 'جهاز لوحي', share: 0.2, rates: [1, 0.55, 0.09, 0.05], conv: 0.025 },
] as const;
type DeviceId = 'all' | (typeof deviceMix)[number]['id'];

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
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Splits a whole number by weights so the parts always add back to it. */
function split(value: number, weights: number[]) {
  const all = sum(weights) || 1;
  let acc = 0;
  let prev = 0;
  return weights.map((w) => {
    acc += w;
    const upTo = Math.round((value * acc) / all);
    const part = upTo - prev;
    prev = upTo;
    return part;
  });
}
const dayNo = (iso: string) => Math.floor(Date.parse(iso) / 86_400_000);
/** One daily series per source; together they add up to the input. */
function bySource(days: Day[], previous: boolean): Day[][] {
  const rows = days.map((d) => {
    const w = sources.map((q, i) => q.share * (previous ? 1 - q.drift : 1) * (0.85 + rand(dayNo(d.iso) * 7 + i * 31) * 0.3));
    return { iso: d.iso, visits: split(d.visits, w), views: split(d.views, w), orders: split(d.orders, w) };
  });
  return sources.map((_, i) => rows.map((r) => ({ iso: r.iso, visits: r.visits[i], views: r.views[i], orders: r.orders[i] })));
}
/** Daily views of every page, in sitePages order. The list, detail and sparklines all read this. */
function byPageViews(days: Day[]) {
  const rows = days.map((d) => split(d.views, sitePages.map((p, i) => p.share * (0.7 + rand(dayNo(d.iso) * 13 + i * 57) * 0.6))));
  const today = dayNo(todayIso());
  return sitePages.map((p, i) => rows.map((r, k) => (p.fresh ? ([4, 2][today - dayNo(days[k].iso)] ?? 0) : r[i])));
}
function funnelCounts(days: Day[], device: DeviceId) {
  const visits = total(days, 'visits');
  const orders = split(total(days, 'orders'), deviceMix.map((d) => d.share * d.conv));
  const perDevice = deviceMix.map((d, i) => [...d.rates.map((r) => Math.round(visits * d.share * r)), orders[i]]);
  return [0, 1, 2, 3, 4].map((step) => sum(perDevice.filter((_, i) => device === 'all' || deviceMix[i].id === device).map((c) => c[step])));
}
/** Goal progress comes from the same series as the metrics and the funnel. */
function goalDone(pageId: string, days: Day[]) {
  if (pageId === 'thanks') return total(days, 'orders');
  if (pageId === 'cart') return funnelCounts(days, 'all')[2];
  const views = sum(byPageViews(days)[Math.max(0, sitePages.findIndex((p) => p.id === pageId))]);
  return pageId === 'contact' ? Math.round(views * 0.13) : views;
}
const change = (now: number, before: number) => (before ? ((now - before) / before) * 100 : 0);
const duration = (secs: number) => (!secs ? 'غير متاح' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);

/* ───────── المحاكاة اللحظية ───────── */
const hitsAt = (t: number) => Math.max(0, Math.round(1.6 + Math.sin(t / 9) * 0.9 + (rand((t % 100_000) + 5000) - 0.5) * 3));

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

const seedLink = (n: number, path: string, source: string, medium: string, campaign: string, ago: number, base: number): UtmLink => ({ id: `demo-${n}`, path, source, medium, campaign, created: addDays(todayIso(), -ago), base, hits: 0 });
const seedLinks = (): UtmLink[] => [
  seedLink(1, '/products/oud-box', 'snapchat', 'cpc', 'snap_dec_oud', 9, 1347),
  seedLink(2, '/blog/gift-guide', 'tiktok', 'social', 'tiktok-influencer-nouf', 16, 612),
  seedLink(3, '/products', 'whatsapp', 'social', 'whatsapp_vip', 3, 87),
  seedLink(4, '/products/oud-box', 'newsletter', 'email', 'winter-gifts', 12, 486),
  seedLink(5, '/blog/gift-guide', 'instagram', 'social', 'winter-gifts', 5, 213),
  seedLink(6, '/', 'instagram', 'social', 'national_day_93', 47, 958),
  seedLink(7, '/offers/year-end', 'snapchat', 'social', 'year_end_teaser', 0, 0),
];
const seedGoals = (): Goal[] => [
  { id: 'g1', name: 'طلبات مكتملة', pageId: 'thanks', target: 925 },
  { id: 'g2', name: 'إضافة للسلة', pageId: 'cart', target: 2350 },
  { id: 'g3', name: 'تواصل', pageId: 'contact', target: 135 },
];

/** Accepts a pasted full URL and keeps only the host and folder part. */
const hostOf = (input: string) => input.trim().replace(/^https?:\/\//i, '').split(/[?#]/)[0].replace(/\/+$/, '');
const validHost = (input: string) => /^[^\s/]+\.[^\s]{2,}$/.test(hostOf(input));
const urlOf = (l: Pick<UtmLink, 'path' | 'source' | 'medium' | 'campaign'>, store = '') =>
  `https://${validHost(store) ? hostOf(store) : DOMAIN}${l.path}?utm_source=${encodeURIComponent(l.source)}&utm_medium=${encodeURIComponent(l.medium)}&utm_campaign=${encodeURIComponent(l.campaign)}`;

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
      const seed = (t % 100_000) * 17 + j * 101;
      out.push({
        key: `${t}-${j}`,
        t,
        city: pickWeighted(cities, rand(seed + 1)).name,
        device: pickWeighted(deviceMix, rand(seed + 2)).name,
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
    <span className={up ? x.ok : x.bad}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span className={x.srOnly}>{up ? 'ارتفاع' : 'انخفاض'}</span> <bdi className={x.ltr}>{Math.abs(value).toFixed(1)}%</bdi>
    </span>
  );
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const min = Math.min(...values);
  const points = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${18 - ((v - min) / Math.max(1, max - min)) * 16}`).join(' ');
  return (
    <svg className={x.spark} viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

/** One plain column per second over the live window. */
function Trace({ tick, extra }: { tick: number; extra: TestHit[] }) {
  const values = Array.from({ length: WINDOW }, (_, i) => {
    const t = tick - (WINDOW - 1) + i;
    return hitsAt(t) + extra.filter((h) => h.t === t).length;
  });
  const max = Math.max(4, ...values);
  return (
    <svg className={x.trace} viewBox={`0 0 ${WINDOW * 10} 56`} preserveAspectRatio="none" role="img" aria-label={`وصول الزوار خلال آخر ${WINDOW} ثانية، المجموع ${sum(values)}`}>
      {values.map((v, i) => (
        <rect key={i} x={i * 10 + 1} width="8" y={56 - (v / max) * 54} height={(v / max) * 54} />
      ))}
    </svg>
  );
}

/** A full-width table row for empty states, with their action. */
function EmptyRow({ span, text, action }: { span: number; text: string; action?: ReactNode }) {
  return (
    <tr>
      <td colSpan={span} className={x.empty}>
        <span>{text}</span> {action}
      </td>
    </tr>
  );
}

/* ───────── شريط العنوان ───────── */
function AddressBar({ addr, store, onCopy }: { addr: Addr; store: string; onCopy: (text: string) => void }) {
  const base = `https://${validHost(store) ? hostOf(store) : DOMAIN}${addr.path}`;
  const parts = [
    { key: 'utm_source', value: addr.source, label: 'المصدر' },
    { key: 'utm_medium', value: addr.medium, label: 'الوسيط' },
    { key: 'utm_campaign', value: addr.campaign, label: 'الحملة' },
  ].filter((p) => p.value !== undefined);
  const full = parts.length ? urlOf({ path: addr.path, source: addr.source ?? '', medium: addr.medium ?? '', campaign: addr.campaign ?? '' }, store) : base;
  return (
    <div className={x.address}>
      <span className={x.addressName}>العنوان</span>
      <div className={x.addressUrl} dir="ltr">
        <span>{base}</span>
        {parts.map((p, i) => (
          <span key={p.key} className={x.param}>
            <span>
              {i ? '&' : '?'}
              {p.key}=
            </span>
            <span className={x.utm}>
              <u>{p.value || '…'}</u>
              <small dir="rtl">{p.label}</small>
            </span>
          </span>
        ))}
      </div>
      <button type="button" className={x.btn} onClick={() => onCopy(full)}>
        نسخ
      </button>
    </div>
  );
}

/* ───────── صفحة الآن ───────── */
function LiveView({ tick, running, toggle, tests, links, goals, href, go, onSelect }: {
  tick: number;
  running: boolean;
  toggle: () => void;
  tests: TestHit[];
  links: UtmLink[];
  goals: Goal[];
  href: Href;
  go: Go;
  onSelect: Select;
}) {
  const [device, setDevice] = useState('الكل');
  const [picked, setPicked] = useState('');
  const recent = visitsBetween(tick - (WINDOW - 1), tick, tests, links);
  const shown = recent.filter((v) => device === 'الكل' || v.device === device);
  const goalHits = shown.filter((v) => goals.some((g) => g.pageId === v.page.id)).length;
  const byPage = sitePages
    .map((p) => ({ p, n: shown.filter((v) => v.page.id === p.id).length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  return (
    <>
      <header className={x.head}>
        <h1>
          <bdi>{shown.length ? arCount(shown.length, 'زائر واحد', 'زائران', 'زوار', 'زائراً') : 'لا زوار'}</bdi> خلال آخر {WINDOW} ثانية
        </h1>
        <button type="button" className={x.btn} onClick={toggle} aria-pressed={!running}>
          {running ? 'إيقاف مؤقت' : 'متابعة البث'}
        </button>
        <label className={x.inline}>
          <span>الجهاز</span>
          <select className={x.input} value={device} onChange={(e) => setDevice(e.target.value)}>
            {['الكل', 'جوال', 'حاسوب', 'جهاز لوحي'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        {!running && <span className={x.note}>متوقف عند آخر قراءة</span>}
      </header>
      <Trace tick={tick} extra={tests} />

      <div className={x.sheets}>
        <div className={`${x.wrap} ${x.tall}`}>
          <table className={x.table}>
            <caption>آخر الزيارات</caption>
            <thead>
              <tr>
                <th className={x.rowNo}>#</th>
                <th>الوقت</th>
                <th>المدينة</th>
                <th>الجهاز</th>
                <th>الصفحة</th>
                <th>المصدر</th>
                <th>الهدف</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && <EmptyRow span={7} text="لا زيارات من هذا الجهاز في هذه المدة." action={<button type="button" className={x.textBtn} onClick={() => setDevice('الكل')}>عرض كل الأجهزة</button>} />}
              {shown.slice(0, 18).map((v, i) => {
                const goal = goals.find((g) => g.pageId === v.page.id);
                const select = () => {
                  setPicked(v.key);
                  onSelect({ path: v.page.path });
                };
                return (
                  <tr key={v.key} className={picked === v.key ? x.picked : undefined} onClick={select}>
                    <td className={x.rowNo}>{i + 1}</td>
                    <td className={x.n}>{new Date(v.t * 1000).toLocaleTimeString('en-GB')}</td>
                    <td>{v.city}</td>
                    <td>{v.device}</td>
                    <td className={x.long}>
                      <button type="button" className={x.cellBtn} onClick={select}>
                        {v.page.title}
                      </button>
                    </td>
                    <td>
                      {v.from}
                      {v.test && <span className={x.info}> (زيارة اختبار)</span>}
                    </td>
                    <td className={goal ? x.ok : undefined}>{goal?.name}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td colSpan={5}>المجموع: {shown.length}</td>
                <td className={x.n}>{goalHits}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className={x.wrap}>
          <table className={x.table}>
            <caption>الصفحات المفتوحة</caption>
            <thead>
              <tr>
                <th>الصفحة</th>
                <th className={x.n}>العدد</th>
              </tr>
            </thead>
            <tbody>
              {byPage.length === 0 && <EmptyRow span={2} text="لا صفحات مفتوحة." />}
              {byPage.map(({ p, n }) => (
                <tr key={p.id} onClick={() => onSelect({ path: p.path })}>
                  <td className={x.long}>
                    <Link to={href('content', p.id)} go={() => go('content', p.id)}>
                      {p.title}
                    </Link>
                  </td>
                  <td className={x.n}>{n}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>المجموع</td>
                <td className={x.n}>{shown.length}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ now, before, metric, compare }: { now: Day[]; before: Day[]; metric: Metric; compare: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const last = now.length - 1;
  const at = hover === null ? last : Math.min(hover, last);
  const span = Math.max(1, last);
  const max = Math.max(1, ...now.map((d) => d[metric]), ...(compare ? before.map((d) => d[metric]) : [])) * 1.08;
  const xy = (days: Day[]) => days.map((d, i) => `${(i / span) * 1000},${260 - (d[metric] / max) * 250}`).join(' ');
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
          {gDate(day.iso)}: <bdi className={x.ltr}>{fmt(day[metric])}</bdi>
        </span>
        {compare && (
          <span>
            <i className={x.keyPrev} />
            {gDate(prev.iso)}: <bdi className={x.ltr}>{fmt(prev[metric])}</bdi>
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
            {compare && <polyline className={x.linePrev} points={xy(before)} />}
            <polyline className={x.lineNow} points={xy(now)} />
            <line className={x.cursor} x1={(at / span) * 1000} x2={(at / span) * 1000} y1="0" y2="260" />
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
function TrafficView({ imported, onImport, onCopy, href, go, onSelect }: {
  imported: Day[] | null;
  onImport: () => void;
  onCopy: (text: string, done: string) => void;
  href: Href;
  go: Go;
  onSelect: Select;
}) {
  const [range, setRange] = useState(30);
  const [wantCompare, setCompare] = useState(true);
  const [metric, setMetric] = useState<Metric>('visits');
  const [picked, setSource] = useState<SourceId | null>(null);
  const source = imported ? null : picked;
  const now = imported ? imported.slice(-range) : series(1, range);
  const before = imported ? imported.slice(0, -range).slice(-range) : series(range + 1, range);
  const comparable = before.length === now.length;
  const compare = wantCompare && comparable;
  const nowSplit = bySource(now, false);
  const oldSplit = bySource(before, true);
  const index = sources.findIndex((q) => q.id === source);
  const cur = source ? nowSplit[index] : now;
  const old = source ? oldSplit[index] : before;
  const rows = sources
    .map((src, i) => ({ ...src, n: total(nowSplit[i], 'visits'), p: total(oldSplit[i], 'visits') }))
    .sort((a, b) => b.n - a.n);
  const period = imported ? arCount(now.length, 'يوم واحد', 'يومان', 'أيام', 'يوماً') : range === 7 ? 'آخر 7 أيام' : `آخر ${range} يوماً`;
  const until = imported ? `حتى ${gDate(now[now.length - 1].iso)}` : 'حتى أمس';
  const pageViews = byPageViews(now).map(sum);
  const exportCsv = () => {
    const csv = ['date,visits,views,orders', ...cur.map((d) => `${d.iso},${d.visits},${d.views},${d.orders}`)].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `muashshir-${source ?? 'all'}-${cur[cur.length - 1].iso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const summary = () => {
    const line = (m: Metric) => {
      const diff = change(total(cur, m), total(old, m));
      return `${metricLabel[m]}: ${fmt(total(cur, m))}${comparable ? ` (${diff >= 0 ? '+' : ''}${diff.toFixed(1)}% عن الفترة السابقة)` : ''}`;
    };
    const top3 = imported || source ? [] : ['أعلى المصادر:', ...rows.slice(0, 3).map((r) => `- ${r.name}: ${fmt(r.n)} زيارة`)];
    const title = `متجر رِمال، ${period}${source ? `، ${sources[index].name}` : ''} (${gDate(cur[0].iso)} إلى ${gDate(cur[cur.length - 1].iso)})`;
    onCopy([title, line('visits'), line('views'), line('orders'), ...top3].join('\n'), 'نُسخ الملخص');
  };
  const top = Math.max(1, rows[0].n);
  const active = rows.find((r) => r.id === source);
  const metrics = Object.keys(metricLabel) as Metric[];
  return (
    <>
      <header className={x.head}>
        <h1>{active ? `زيارات ${active.name}` : 'الزيارات'}</h1>
        <span className={x.note}>
          {period}، {until}
        </span>
        <div className={x.seg} role="group" aria-label="الفترة">
          {[7, 30, 90].map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
              <bdi>{r}</bdi> {r === 7 ? 'أيام' : 'يوماً'}
            </button>
          ))}
        </div>
        <label className={x.inline}>
          <input type="checkbox" checked={compare} disabled={!comparable} onChange={() => setCompare((c) => !c)} />
          <span>مقارنة بالفترة السابقة</span>
        </label>
        <button type="button" className={x.btn} onClick={exportCsv}>
          تصدير CSV
        </button>
        <button type="button" className={x.btn} onClick={summary}>
          نسخ الملخص
        </button>
        <button type="button" className={x.btn} onClick={onImport}>
          لصق أرقامك
        </button>
      </header>

      {imported && (
        <div className={x.imported} role="status">
          <span>
            أرقامك: {period} {until}
          </span>
        </div>
      )}

      <Chart now={cur} before={old} metric={metric} compare={compare} />

      <div className={`${x.wrap} ${x.tall}`}>
        <table className={x.table}>
          <caption>الأيام</caption>
          <thead>
            <tr>
              <th className={x.rowNo}>#</th>
              <th>التاريخ</th>
              {metrics.map((m) => (
                <th key={m} className={`${x.n} ${metric === m ? x.picked : ''}`}>
                  <button type="button" className={x.headBtn} aria-pressed={metric === m} onClick={() => setMetric(m)}>
                    {m === 'views' ? 'المشاهدات' : metricLabel[m]}
                  </button>
                </th>
              ))}
              <th className={x.n}>التغير</th>
            </tr>
          </thead>
          <tbody>
            {cur
              .map((d, i) => ({ d, prev: i ? cur[i - 1] : old[old.length - 1] }))
              .reverse()
              .map(({ d, prev }, i) => (
                <tr key={d.iso}>
                  <td className={x.rowNo}>{i + 1}</td>
                  <td>{gDate(d.iso)}</td>
                  {metrics.map((m) => (
                    <td key={m} className={x.n}>
                      {fmt(d[m])}
                    </td>
                  ))}
                  <td className={x.n}>{prev ? <Delta value={change(d[metric], prev[metric])} /> : 'غير متاح'}</td>
                </tr>
              ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td>المجموع</td>
              {metrics.map((m) => (
                <td key={m} className={x.n}>
                  {fmt(total(cur, m))}
                </td>
              ))}
              <td className={x.n}>{compare ? <Delta value={change(total(cur, metric), total(old, metric))} /> : null}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {!imported && (
        <div className={x.sheets}>
          <div className={x.wrap}>
            <table className={x.table}>
              <caption>
                مصادر الزيارات
                {source && (
                  <button type="button" className={x.textBtn} onClick={() => setSource(null)}>
                    كل المصادر
                  </button>
                )}
              </caption>
              <thead>
                <tr>
                  <th>المصدر</th>
                  <th className={x.n}>الزيارات</th>
                  {compare && <th className={x.n}>التغير</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={source === r.id ? x.picked : undefined} onClick={() => setSource(source === r.id ? null : r.id)}>
                    <td>
                      <button type="button" className={x.cellBtn} aria-pressed={source === r.id}>
                        {r.name}
                      </button>
                    </td>
                    <td className={`${x.n} ${x.barCell}`}>
                      <i style={{ inlineSize: `${(r.n / top) * 100}%` }} />
                      <span>{fmt(r.n)}</span>
                    </td>
                    {compare && (
                      <td className={x.n}>
                        <Delta value={change(r.n, r.p)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>المجموع</td>
                  <td className={x.n}>{fmt(sum(rows.map((r) => r.n)))}</td>
                  {compare && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className={x.wrap}>
            <table className={x.table}>
              <caption>
                أعلى الصفحات
                <Link to={href('content')} go={() => go('content')} className={x.textBtn}>
                  كل الصفحات
                </Link>
              </caption>
              <thead>
                <tr>
                  <th>الصفحة</th>
                  <th className={x.n}>المشاهدات</th>
                </tr>
              </thead>
              <tbody>
                {sitePages.slice(0, 5).map((p, i) => (
                  <tr key={p.id} onClick={() => onSelect({ path: p.path })}>
                    <td className={x.long}>
                      <Link to={href('content', p.id)} go={() => go('content', p.id)}>
                        {p.title}
                      </Link>
                    </td>
                    <td className={x.n}>{fmt(pageViews[i])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>مجموع أعلى 5</td>
                  <td className={x.n}>{fmt(sum(pageViews.slice(0, 5)))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── استيراد أرقام المتجر ───────── */
/** Lines of date,visits,views,orders, comma or tab separated. Returns the bad line numbers. */
function parseRows(text: string) {
  const latin = text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const days = new Map<string, Day>();
  const bad: number[] = [];
  latin.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || (i === 0 && !/\d/.test(line))) return;
    const [a, ...rest] = line.split(/[\t;]/.test(line) ? /[\t;]/ : /[,،]/).map((c) => c.trim());
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(a);
    const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : a.replace(/\//g, '-');
    const nums = rest.map((c) => (/^\d[\d,]*$/.test(c) ? Number(c.replace(/,/g, '')) : NaN));
    const real = /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso);
    if (!real || nums.length !== 3 || nums.some(Number.isNaN)) bad.push(i + 1);
    else days.set(iso, { iso, visits: nums[0], views: nums[1], orders: nums[2] });
  });
  return { days: [...days.values()].sort((a, b) => a.iso.localeCompare(b.iso)), bad };
}

function ImportDialog({ onClose, onSave }: { onClose: () => void; onSave: (days: Day[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { days, bad } = parseRows(text);
    if (bad.length) setError(`أسطر غير صالحة: ${bad.slice(0, 8).join('، ')}`);
    else if (days.length < 2) setError('أدخل سطرين على الأقل بتاريخين مختلفين.');
    else onSave(days);
  };
  return (
    <Dialog title="لصق أرقامك" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>التاريخ، الزيارات، المشاهدات، الطلبات (سطر لكل يوم، منسوخ من جدولك)</span>
          <textarea
            className={`${x.input} ${x.paste}`}
            dir="ltr"
            rows={8}
            value={text}
            placeholder={'2026-12-01,1284,3410,31\n2026-12-02,1107,2968,27'}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            aria-invalid={!!error}
          />
          {error && (
            <em className={x.error} role="alert">
              {error}
            </em>
          )}
        </label>
        <div className={x.actions}>
          <button type="submit" className={x.btnMain}>
            استيراد
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── صفحات المتجر ───────── */
function ContentView({ param, href, go, onSelect }: { param: string; href: Href; go: Go; onSelect: Select }) {
  const [query, setQuery] = useState('');
  const month = series(1, 30);
  const pageDaily = byPageViews(month);
  const back = (
    <Link to={href('content')} go={() => go('content')} className={x.textBtn}>
      كل الصفحات
    </Link>
  );
  if (param) {
    const p = sitePages.find((q) => q.id === param);
    if (!p)
      return (
        <>
          <h1>صفحة غير موجودة</h1>
          <p>هذه الصفحة غير مسجلة، وقد يكون الرابط قديماً.</p>
          {back}
        </>
      );
    const daily = pageDaily[sitePages.indexOf(p)];
    return (
      <>
        <header className={x.head}>
          {back}
          <h1>{p.title}</h1>
          {p.out && <span className={x.bad}>نفد المخزون</span>}
        </header>
        <p className={x.summary}>
          <bdi className={x.ltr}>{fmt(sum(daily))}</bdi> مشاهدة في آخر 30 يوماً حتى أمس، متوسط البقاء <bdi>{duration(p.secs)}</bdi>، نسبة المغادرة <bdi className={x.ltr}>{p.exit}%</bdi>
        </p>
        <Chart now={month.map((d, i) => ({ ...d, views: daily[i] }))} before={month} metric="views" compare={false} />
        <div className={`${x.wrap} ${x.tall}`}>
          <table className={x.table}>
            <thead>
              <tr>
                <th className={x.rowNo}>#</th>
                <th>التاريخ</th>
                <th className={x.n}>المشاهدات</th>
              </tr>
            </thead>
            <tbody>
              {month
                .map((d, i) => ({ iso: d.iso, v: daily[i] }))
                .reverse()
                .map((d, i) => (
                  <tr key={d.iso}>
                    <td className={x.rowNo}>{i + 1}</td>
                    <td>{gDate(d.iso)}</td>
                    <td className={x.n}>{fmt(d.v)}</td>
                  </tr>
                ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>المجموع</td>
                <td className={x.n}>{fmt(sum(daily))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </>
    );
  }
  const list = sitePages.filter((p) => `${p.title} ${p.path}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <header className={x.head}>
        <h1>صفحات المتجر</h1>
        <label className={x.inline}>
          <span>ابحث بالعنوان أو المسار</span>
          <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span className={x.note}>آخر 30 يوماً، حتى أمس</span>
      </header>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th className={x.rowNo}>#</th>
              <th>الصفحة</th>
              <th>المسار</th>
              <th>آخر 14 يوماً</th>
              <th className={x.n}>المشاهدات</th>
              <th className={x.n}>مدة البقاء</th>
              <th className={x.n}>المغادرة</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <EmptyRow span={7} text="لا توجد صفحة مطابقة." action={<button type="button" className={x.textBtn} onClick={() => setQuery('')}>مسح البحث</button>} />}
            {list.map((p, i) => (
              <tr key={p.id} onClick={() => onSelect({ path: p.path })}>
                <td className={x.rowNo}>
                  <button type="button" className={x.cellBtn} aria-label={`عرض عنوان ${p.title}`}>
                    {i + 1}
                  </button>
                </td>
                <td className={x.long}>
                  <Link to={href('content', p.id)} go={() => go('content', p.id)}>
                    {p.title}
                  </Link>
                  {p.out && <span className={x.bad}> (نفد المخزون)</span>}
                </td>
                <td>
                  <bdi className={x.path} dir="ltr">
                    {p.path}
                  </bdi>
                </td>
                <td>
                  <Spark values={pageDaily[sitePages.indexOf(p)].slice(-14)} />
                </td>
                <td className={x.n}>{fmt(sum(pageDaily[sitePages.indexOf(p)]))}</td>
                <td className={x.n}>{duration(p.secs)}</td>
                <td className={x.n}>{p.exit}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td colSpan={3}>المجموع</td>
              <td className={x.n}>{fmt(sum(list.map((p) => sum(pageDaily[sitePages.indexOf(p)]))))}</td>
              <td />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

/* ───────── الأهداف والقمع ───────── */
function GoalDialog({ goal, onClose, onSave }: { goal: Goal | null; onClose: () => void; onSave: (g: Goal) => void }) {
  const [name, setName] = useState(goal?.name ?? '');
  const [pageId, setPageId] = useState(goal?.pageId ?? 'cart');
  const [target, setTarget] = useState(String(goal?.target ?? 500));
  const [tried, setTried] = useState(false);
  const nameError = name.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل.' : '';
  const n = Number(target);
  const targetError = !Number.isInteger(n) || n < 1 ? 'المستهدف عدد صحيح أكبر من صفر.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !targetError) onSave({ id: goal?.id ?? uid(), name: name.trim(), pageId, target: n });
  };
  return (
    <Dialog title={goal ? 'تعديل الهدف' : 'هدف جديد'} onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم الهدف</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={x.field}>
          <span>يتحقق عند زيارة</span>
          <select className={x.input} value={pageId} onChange={(e) => setPageId(e.target.value)}>
            {sitePages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>المستهدف خلال 30 يوماً</span>
          <input className={x.input} inputMode="numeric" dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && !!targetError} />
          {tried && targetError && <em className={x.error}>{targetError}</em>}
        </label>
        <div className={x.actions}>
          <button type="submit" className={x.btnMain}>
            حفظ
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const funnelSteps = ['زيارة', 'مشاهدة منتج', 'إضافة للسلة', 'بدء إتمام الطلب', 'طلب مكتمل'];

/** A target edited in place: Enter saves, Escape cancels. */
function TargetCell({ goal, onSave }: { goal: Goal; onSave: (g: Goal) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  // Escape unmounts the input, which may still fire blur: remember not to save then.
  const cancelled = useRef(false);
  if (draft === null)
    return (
      <button type="button" className={x.cellBtn} aria-label={`تعديل مستهدف ${goal.name}، ${goal.target}`} onClick={() => {
        cancelled.current = false;
        setDraft(String(goal.target));
      }}>
        {fmt(goal.target)}
      </button>
    );
  const n = Number(draft);
  const bad = !Number.isInteger(n) || n < 1;
  return (
    <>
      <input
        autoFocus
        className={`${x.input} ${x.target}`}
        inputMode="numeric"
        dir="ltr"
        value={draft}
        aria-label={`مستهدف ${goal.name}`}
        aria-invalid={bad}
        onChange={(e) => setDraft(e.target.value)}
        // Phone number pads have no Enter key, so leaving the field also saves a valid value.
        onBlur={() => {
          if (!cancelled.current && !bad && n !== goal.target) onSave({ ...goal, target: n });
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            cancelled.current = true;
            setDraft(null);
          }
          if (e.key === 'Enter' && !bad) e.currentTarget.blur();
        }}
      />
      {bad && <em className={x.error}>عدد صحيح أكبر من صفر</em>}
    </>
  );
}

function GoalsView({ goals, onDelete, onAdd, onEdit, onSave }: { goals: Goal[]; onDelete: (g: Goal) => void; onAdd: () => void; onEdit: (g: Goal) => void; onSave: (g: Goal) => void }) {
  const [device, setDevice] = useState<DeviceId>('all');
  const month = series(1, 30);
  const counts = funnelCounts(month, device);
  const steps = funnelSteps.map((label, i) => ({ label, n: counts[i] }));
  const worst = steps.slice(1).reduce((w, st, i) => (st.n / steps[i].n < steps[w].n / steps[w - 1].n ? i + 1 : w), 1);
  return (
    <>
      <header className={x.head}>
        <h1>الأهداف</h1>
        <span className={x.note}>آخر 30 يوماً، حتى أمس</span>
        <div className={x.seg} role="group" aria-label="الجهاز في مسار الشراء">
          {[{ id: 'all' as const, name: 'كل الأجهزة' }, ...deviceMix].map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}>
              {name}
            </button>
          ))}
        </div>
      </header>
      <div className={x.wrap}>
        <table className={x.table}>
          <caption>مسار الشراء</caption>
          <thead>
            <tr>
              <th className={x.rowNo}>#</th>
              <th>الخطوة</th>
              <th className={`${x.n} ${x.wide}`}>العدد</th>
              <th className={x.n}>نسبة الانتقال</th>
            </tr>
          </thead>
          <tbody>
            {steps.map((st, i) => (
              <tr key={st.label}>
                <td className={x.rowNo}>{i + 1}</td>
                <td>{st.label}</td>
                <td className={`${x.n} ${x.barCell}`}>
                  <i style={{ inlineSize: `${(st.n / Math.max(1, steps[0].n)) * 100}%` }} />
                  <span>{fmt(st.n)}</span>
                </td>
                <td className={`${x.n} ${i === worst ? x.warn : ''}`}>
                  {i > 0 && `${((st.n / steps[i - 1].n) * 100).toFixed(1)}%`}
                  {i === worst && <span className={x.srOnly}> أكبر تسرّب</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td colSpan={2}>من الزيارة إلى الطلب</td>
              <td className={x.n}>{((steps[4].n / Math.max(1, steps[0].n)) * 100).toFixed(1)}%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={x.note}>
        أكبر تسرّب عند خطوة «{steps[worst].label}».
      </p>
      <div className={x.wrap}>
        <table className={x.table}>
          <caption>
            الأهداف
            <button type="button" className={x.btnMain} onClick={onAdd}>
              هدف جديد
            </button>
          </caption>
          <thead>
            <tr>
              <th className={x.rowNo}>#</th>
              <th>الهدف</th>
              <th>الصفحة</th>
              <th className={x.n}>المحقق</th>
              <th className={x.n}>المستهدف</th>
              <th className={x.n}>النسبة</th>
              <th>الحالة</th>
              <th>
                <span className={x.srOnly}>إجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {goals.length === 0 && <EmptyRow span={8} text="لا توجد أهداف بعد." action={<button type="button" className={x.textBtn} onClick={onAdd}>أضف هدفاً</button>} />}
            {goals.map((g, i) => {
              const p = sitePages.find((q) => q.id === g.pageId) ?? sitePages[0];
              const done = goalDone(g.pageId, month);
              const pct = (done / g.target) * 100;
              const state = pct >= 100 ? { c: x.ok, text: 'تحقق' } : pct >= 70 ? { c: x.warn, text: 'قريب' } : { c: x.bad, text: 'متأخر' };
              return (
                <tr key={g.id}>
                  <td className={x.rowNo}>{i + 1}</td>
                  <td className={x.long}>{g.name}</td>
                  <td className={x.long}>{p.title}</td>
                  <td className={x.n}>{fmt(done)}</td>
                  <td className={x.n}>
                    <TargetCell goal={g} onSave={onSave} />
                  </td>
                  <td className={x.n}>{Math.round(pct)}%</td>
                  <td className={state.c}>{state.text}</td>
                  <td>
                    <button type="button" className={x.textBtn} aria-label={`تعديل هدف ${g.name}`} onClick={() => onEdit(g)}>
                      تعديل
                    </button>
                    <button type="button" className={x.textBtn} aria-label={`حذف هدف ${g.name}`} onClick={() => onDelete(g)}>
                      حذف
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td colSpan={7}>عدد الأهداف: {goals.length}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

/* ───────── منشئ روابط الحملات ───────── */
const slug = /^[a-z0-9][a-z0-9_-]*$/;
const blank = { path: '/products', source: '', medium: 'social', campaign: '' };
const tidy = (f: typeof blank) => ({ ...f, path: f.path.trim(), source: f.source.trim().toLowerCase(), campaign: f.campaign.trim().toLowerCase() });

function LinksView({ links, store, setStore, onSave, onDelete, onTest, onCopy, href, go, onSelect }: {
  links: UtmLink[];
  store: string;
  setStore: (v: string) => void;
  onSave: (l: UtmLink) => void;
  onDelete: (l: UtmLink) => void;
  onTest: (l: UtmLink) => void;
  onCopy: (text: string, done?: string) => void;
  href: Href;
  go: Go;
  onSelect: Select;
}) {
  const [form, setForm] = useState(blank);
  const [tried, setTried] = useState(false);
  const [picked, setPicked] = useState('');
  const campaignRef = useRef<HTMLInputElement>(null);
  const set = (key: keyof typeof blank, value: string) => {
    const next = { ...form, [key]: value };
    setForm(next);
    setPicked('');
    onSelect(tidy(next));
  };
  const clean = tidy(form);
  const saved = links.some((l) => urlOf(l) === urlOf(clean));
  const errors = {
    path: !clean.path.startsWith('/') || /\s|\?|:\/\//.test(clean.path) ? 'اكتب المسار فقط، يبدأ بعلامة / دون مسافات أو معاملات.' : '',
    source: !slug.test(clean.source) ? 'المصدر مطلوب: أحرف إنجليزية وأرقام وشرطة.' : '',
    campaign: !slug.test(clean.campaign) ? 'اسم الحملة مطلوب: أحرف إنجليزية وأرقام وشرطة.' : saved ? 'هذا الرابط محفوظ من قبل.' : '',
  };
  const valid = !errors.path && !errors.source && !errors.campaign;
  const ready = valid || saved;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    const link = { ...clean, id: uid(), created: todayIso(), base: 0, hits: 0 };
    onSave(link);
    onSelect(link);
    setPicked(link.id);
    setForm(blank);
    setTried(false);
  };
  const field = (key: 'path' | 'source' | 'campaign', label: string, placeholder: string) => (
    <td data-label={label}>
      <input ref={key === 'campaign' ? campaignRef : undefined} className={x.input} dir="ltr" aria-label={label} value={form[key]} placeholder={placeholder} onChange={(e) => set(key, e.target.value)} aria-invalid={tried && !!errors[key]} list={key === 'path' ? 'mu-paths' : undefined} />
      {tried && errors[key] && <em className={x.error}>{errors[key]}</em>}
    </td>
  );
  const message = (l: Pick<UtmLink, 'path' | 'source' | 'medium' | 'campaign'>) => onCopy(`${l.campaign}\n${urlOf(l, store)}`, 'نُسخت رسالة واتساب');
  return (
    <>
      <header className={x.head}>
        <h1>روابط الحملات</h1>
        <label className={x.inline}>
          <span>رابط متجرك</span>
          <input className={x.input} dir="ltr" inputMode="url" value={store} placeholder={DOMAIN} onChange={(e) => setStore(e.target.value)} aria-invalid={!!store.trim() && !validHost(store)} />
        </label>
        {!!store.trim() && !validHost(store) && <em className={x.error}>اكتب نطاقاً صالحاً مثل mystore.com</em>}
      </header>
      <form className={x.wrap} onSubmit={submit} noValidate>
        <table className={`${x.table} ${x.linkTable}`}>
          <thead>
            <tr>
              <th className={x.rowNo}>#</th>
              <th>الحملة</th>
              <th>الصفحة</th>
              <th>المصدر</th>
              <th>الوسيط</th>
              <th className={x.n}>الزيارات</th>
              <th>تاريخ الإنشاء</th>
              <th>
                <span className={x.srOnly}>إجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className={x.entry}>
              <td className={x.rowNo}>+</td>
              {field('campaign', 'الحملة (utm_campaign)', 'winter-gifts')}
              {field('path', 'الصفحة المقصودة', '/products')}
              {field('source', 'المصدر (utm_source)', 'newsletter')}
              <td data-label="الوسيط (utm_medium)">
                <select className={x.input} aria-label="الوسيط (utm_medium)" value={form.medium} onChange={(e) => set('medium', e.target.value)}>
                  {mediums.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </td>
              <td colSpan={3}>
                <button type="submit" className={x.btnMain}>
                  حفظ
                </button>
                <button type="button" className={x.textBtn} disabled={!ready} onClick={() => message(clean)}>
                  نسخ رسالة واتساب
                </button>
              </td>
            </tr>
            {links.length === 0 && <EmptyRow span={8} text="لا توجد روابط محفوظة." action={<button type="button" className={x.textBtn} onClick={() => campaignRef.current?.focus()}>أنشئ أول رابط</button>} />}
            {links.map((l, i) => (
              <tr
                key={l.id}
                className={picked === l.id ? x.picked : undefined}
                onClick={() => {
                  setPicked(l.id);
                  onSelect(l);
                }}
              >
                <td className={x.rowNo}>{i + 1}</td>
                <td data-label="الحملة" className={x.long}>
                  <button type="button" className={x.cellBtn}>
                    <bdi dir="ltr">{l.campaign}</bdi>
                  </button>
                </td>
                <td data-label="الصفحة">
                  <bdi className={x.path} dir="ltr">
                    {l.path}
                  </bdi>
                </td>
                <td data-label="المصدر">
                  <bdi className={x.path}>{l.source}</bdi>
                </td>
                <td data-label="الوسيط">{mediums.find((m) => m.id === l.medium)?.label ?? l.medium}</td>
                <td data-label="الزيارات" className={x.n}>
                  {fmt(l.base + l.hits)}
                </td>
                <td data-label="تاريخ الإنشاء">{gDate(l.created)}</td>
                <td>
                  <button type="button" className={x.textBtn} onClick={() => onTest(l)}>
                    زيارة اختبار
                  </button>
                  <button type="button" className={x.textBtn} aria-label={`نسخ رابط ${l.campaign}`} onClick={() => onCopy(urlOf(l, store))}>
                    نسخ
                  </button>
                  <button type="button" className={x.textBtn} onClick={() => message(l)}>
                    رسالة واتساب
                  </button>
                  <button type="button" className={x.textBtn} aria-label={`حذف رابط ${l.campaign}`} onClick={() => onDelete(l)}>
                    حذف
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className={x.rowNo} />
              <td colSpan={4}>المجموع: {links.length}</td>
              <td className={x.n}>{fmt(sum(links.map((l) => l.base + l.hits)))}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        <datalist id="mu-paths">
          {sitePages.map((p) => (
            <option key={p.id} value={p.path}>
              {p.title}
            </option>
          ))}
        </datalist>
      </form>
      <div className={x.actions}>
        {links.some((l) => l.hits > 0) && (
          <Link to={href('live')} go={() => go('live')} className={x.textBtn}>
            زيارات الاختبار في صفحة الآن
          </Link>
        )}
      </div>
    </>
  );
}

/* ───────── التطبيق ───────── */
export default function Muashshir() {
  const { page, param, go, href } = useRoute('muashshir', pages, pages[0]);
  const [links, setLinks] = usePersisted<UtmLink[]>('muashshir:links2', seedLinks);
  const [goals, setGoals] = usePersisted<Goal[]>('muashshir:goals2', seedGoals);
  const [store, setStore] = usePersisted('muashshir:store', '');
  const [imported, setImported] = usePersisted<Day[] | null>('muashshir:import', null);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [undo, setUndo] = useState<{ text: string; restore: () => void; n: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);
  const [toast, show] = useToast();
  // Seconds since the epoch, so the simulated feed differs on every visit.
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000));
  const [running, setRunning] = useState(true);
  const [tests, setTests] = useState<TestHit[]>([]);
  const [adding, setAdding] = useState(false);
  // The row chosen for the address bar; it only applies to the view it was chosen on.
  const [selected, setSelected] = useState<{ at: string; addr: Addr } | null>(null);
  const here = `${page}/${param}`;
  const select: Select = (addr) => setSelected({ at: here, addr });
  const addr: Addr = selected?.at === here ? selected.addr : { path: (page === 'content' && sitePages.find((p) => p.id === param)?.path) || '/' };
  useTitle(`${nav.find((n) => n.id === page)?.label} · ${APP}`);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const online = visitsBetween(tick - (WINDOW - 1), tick, tests, links).length;
  const clock = new Date(tick * 1000);

  const test = (link: UtmLink) => {
    setTests((list) => [...list.filter((h) => tick - h.t < WINDOW), { key: uid(), t: tick, linkId: link.id }]);
    setLinks((list) => list.map((l) => (l.id === link.id ? { ...l, hits: l.hits + 1 } : l)));
    show('سُجلت زيارة اختبار');
  };
  const copy = (text: string, done = 'نُسخ الرابط') => {
    if (!navigator.clipboard) return show('تعذر النسخ', 'err');
    navigator.clipboard.writeText(text).then(
      () => show(done),
      () => show('تعذر النسخ', 'err'),
    );
  };
  /** Delete at once and offer to restore the previous list. */
  function remove<T extends { id: string }>(list: T[], set: (update: (current: T[]) => T[]) => void, ids: string[], text: string) {
    set((current) => current.filter((i) => !ids.includes(i.id)));
    // Put back only what was deleted, keeping anything added or changed since.
    const restore = () =>
      set((current) => [
        ...current.filter((c) => !list.some((i) => i.id === c.id)),
        ...list.flatMap((i) => (ids.includes(i.id) ? [i] : current.filter((c) => c.id === i.id))),
      ]);
    setUndo({ text, restore, n: Date.now() });
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <strong className={x.brand}>{APP}</strong>
        <span className={x.storeName}>متجر رِمال</span>
        <Link to={href('live')} go={() => go('live')} className={x.chip}>
          {running ? 'في المتجر الآن' : 'متوقف'} <bdi className={x.ltr}>{online}</bdi>
          <bdi className={x.clock}>{timeLabel(clock.getHours() * 60 + clock.getMinutes())}</bdi>
        </Link>
      </header>
      <AddressBar addr={addr} store={store} onCopy={copy} />

      <main className={x.main} key={here}>
        {page === 'live' && <LiveView onSelect={select} tick={tick} running={running} toggle={() => setRunning((r) => !r)} tests={tests} links={links} goals={goals} href={href} go={go} />}
        {page === 'traffic' && <TrafficView onSelect={select} imported={imported} onImport={() => setImporting(true)} onCopy={copy} href={href} go={go} />}
        {page === 'content' && <ContentView onSelect={select} param={param} href={href} go={go} />}
        {page === 'goals' && <GoalsView goals={goals} onSave={(g) => setGoals((list) => list.map((i) => (i.id === g.id ? g : i)))} onAdd={() => setAdding(true)} onEdit={(g) => {
          setEditing(g);
          setAdding(true);
        }} onDelete={(g) => remove(goals, setGoals, [g.id], 'حُذف الهدف')} />}
        {page === 'links' && (
          <LinksView
            onSelect={select}
            links={links}
            store={store}
            setStore={setStore}
            onSave={(l) => {
              setLinks((list) => [l, ...list]);
              show('حُفظ الرابط');
            }}
            onDelete={(l) => remove(links, setLinks, [l.id], 'حُذف الرابط')}
            onTest={test}
            onCopy={copy}
            href={href}
            go={go}
          />
        )}
      </main>

      <nav className={x.tabs} aria-label="أقسام مؤشر">
        {nav.map((n) => (
          <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={x.tab}>
            {n.label}
          </Link>
        ))}
      </nav>

      {adding && (
        <GoalDialog
          goal={editing}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
          onSave={(g) => {
            setGoals((list) => (list.some((i) => i.id === g.id) ? list.map((i) => (i.id === g.id ? g : i)) : [...list, g]));
            setAdding(false);
            setEditing(null);
            show('حُفظ الهدف');
          }}
        />
      )}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onSave={(days) => {
            setImported(days);
            setImporting(false);
            show(`تم استيراد ${arCount(days.length, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`);
          }}
        />
      )}
      {undo && (
        <div key={undo.n} className={x.undo} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            className={x.undoBtn}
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
