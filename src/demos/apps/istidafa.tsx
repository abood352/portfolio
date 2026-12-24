import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/600.css';
import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './istidafa.module.css';

const PAGES = ['servers', 'create', 'dns', 'domains', 'billing'] as const;
type Page = (typeof PAGES)[number];
const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'servers', label: 'الخوادم', icon: 'layers' },
  { id: 'create', label: 'خادم جديد', icon: 'plus' },
  { id: 'dns', label: 'سجلات DNS', icon: 'sliders' },
  { id: 'domains', label: 'النطاقات', icon: 'globe' },
  { id: 'billing', label: 'الفوترة', icon: 'receipt' },
];

const REGIONS = [
  { id: 'ruh', name: 'الرياض', code: 'ruh-1', ping: 8, factor: 1 },
  { id: 'jed', name: 'جدة', code: 'jed-1', ping: 14, factor: 1 },
  { id: 'dmm', name: 'الدمام', code: 'dmm-1', ping: 17, factor: 0.95 },
  { id: 'fra', name: 'فرانكفورت', code: 'fra-1', ping: 92, factor: 0.85 },
];
const SIZES = [
  { id: 's1', name: 'c1-2g', cpu: 1, ram: 2, disk: 40, price: 45 },
  { id: 's2', name: 'c2-4g', cpu: 2, ram: 4, disk: 80, price: 90 },
  { id: 's3', name: 'c4-8g', cpu: 4, ram: 8, disk: 160, price: 180 },
  { id: 's4', name: 'c8-16g', cpu: 8, ram: 16, disk: 320, price: 360 },
];
const IMAGES = [
  { id: 'ubuntu', name: 'Ubuntu 24.04', note: 'LTS' },
  { id: 'debian', name: 'Debian 12', note: 'LTS' },
  { id: 'alma', name: 'AlmaLinux 9', note: 'LTS' },
  { id: 'docker', name: 'Docker', note: 'مع Docker Engine' },
];
const SNAP_RATE = 0.4; // SAR per GB per month
const BACKUP_SHARE = 0.2;

type Status = 'running' | 'stopped' | 'provisioning' | 'rebooting' | 'starting';
interface Server {
  id: string;
  name: string;
  region: string;
  size: string;
  image: string;
  ip: string;
  status: Status;
  backups: boolean;
  created: string;
  owner?: string;
  notes?: string;
}
interface Snapshot {
  id: string;
  server: string;
  label: string;
  gb: number;
  date: string;
}
type RType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT';
interface Rec {
  id: string;
  domain: string;
  type: RType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}
interface Domain {
  name: string;
  expires: string;
  auto: boolean;
  price: number;
  registrar: string;
}
interface Invoice {
  id: string;
  label: string;
  date: string;
  amount: number; // pre-tax
  paid: boolean;
  due: string;
  renews?: string; // domain extended when this invoice is paid
}

const seedServers = (): Server[] => [
  { id: 'srv-1', name: 'rimal-shop-prod-01', region: 'ruh', size: 's3', image: 'ubuntu', ip: '203.0.113.14', status: 'running', backups: true, created: addDays(todayIso(), -210), owner: 'فهد العتيبي', notes: 'واجهة المتجر والدفع' },
  { id: 'srv-2', name: 'rimal-db-01', region: 'ruh', size: 's4', image: 'debian', ip: '203.0.113.37', status: 'running', backups: true, created: addDays(todayIso(), -185), owner: 'فهد العتيبي', notes: 'PostgreSQL، لا يعاد تشغيله وقت الذروة' },
  { id: 'srv-3', name: 'jobs-jed-2', region: 'jed', size: 's2', image: 'docker', ip: '198.51.100.62', status: 'running', backups: false, created: addDays(todayIso(), -74), owner: 'سارة القحطاني', notes: 'طوابير الفواتير والإشعارات' },
  { id: 'srv-4', name: 'alnakheel-clinic-appointments-prod', region: 'dmm', size: 's2', image: 'ubuntu', ip: '198.51.100.109', status: 'running', backups: true, created: addDays(todayIso(), -128), owner: 'عيادة النخيل', notes: 'نظام المواعيد' },
  { id: 'srv-5', name: 'wp-old-test', region: 'fra', size: 's1', image: 'ubuntu', ip: '192.0.2.173', status: 'stopped', backups: false, created: addDays(todayIso(), -301) },
];
const seedSnaps = (): Snapshot[] => [
  { id: 'sn-1', server: 'srv-1', label: 'قبل تحديث سلة المنتجات', gb: 23.7, date: addDays(todayIso(), -6) },
  { id: 'sn-2', server: 'srv-2', label: 'auto-weekly', gb: 128.6, date: addDays(todayIso(), -2) },
];
const seedRecords = (): Rec[] => [
  { id: 'r1', domain: 'rimalstore.example', type: 'A', name: '@', value: '203.0.113.14', ttl: 3600 },
  { id: 'r2', domain: 'rimalstore.example', type: 'CNAME', name: 'www', value: 'rimalstore.example', ttl: 3600 },
  { id: 'r3', domain: 'rimalstore.example', type: 'MX', name: '@', value: 'mail.rimalstore.example', ttl: 14400, priority: 10 },
  { id: 'r4', domain: 'rimalstore.example', type: 'TXT', name: '@', value: 'v=spf1 ip4:203.0.113.14 -all', ttl: 3600 },
  { id: 'r5', domain: 'rimalstore.example', type: 'A', name: 'jobs', value: '198.51.100.62', ttl: 300 },
  { id: 'r6', domain: 'alnakheel-clinic.example', type: 'A', name: '@', value: '198.51.100.109', ttl: 3600 },
  { id: 'r7', domain: 'alnakheel-clinic.example', type: 'AAAA', name: '@', value: '2001:db8::31', ttl: 3600 },
];
const seedDomains = (): Domain[] => [
  { name: 'rimalstore.example', expires: addDays(todayIso(), 212), auto: true, price: 75, registrar: 'نجد للنطاقات' },
  { name: 'alnakheel-clinic.example', expires: addDays(todayIso(), 19), auto: false, price: 86.5, registrar: 'نجد للنطاقات' },
  { name: 'sahl-logistics.example', expires: addDays(todayIso(), -3), auto: false, price: 49, registrar: 'مسجل الساحل' },
  { name: 'sahl-track.example', expires: addDays(todayIso(), 96), auto: true, price: 112, registrar: 'مسجل الساحل' },
];
const invoiceId = (date: string, n: number) => `INV-${date.slice(0, 4)}-${String(n).padStart(4, '0')}`;
const nextInvoiceId = (all: Invoice[]) => invoiceId(todayIso(), Math.max(417, ...all.map((i) => Number(i.id.split('-')[2]) || 0)) + 1);
const seedInvoices = (): Invoice[] => {
  const make = (n: number, age: number, label: string, amount: number, paid: boolean): Invoice => {
    const date = addDays(todayIso(), -age);
    return { id: invoiceId(date, n), label, date, due: addDays(date, 14), amount, paid };
  };
  return [
    { ...make(418, 5, 'تجديد النطاق sahl-track.example', 112, false), renews: 'sahl-track.example' },
    make(402, 26, 'استهلاك الخوادم واللقطات', 971.44, false),
    make(377, 57, 'استهلاك الخوادم واللقطات', 934.26, true),
    make(351, 88, 'استهلاك الخوادم واللقطات', 918.7, true),
    make(329, 118, 'استهلاك الخوادم واللقطات', 861.35, true),
    make(306, 150, 'تجديد النطاق rimalstore.example', 75, true),
  ];
};

const region = (id: string) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
const size = (id: string) => SIZES.find((z) => z.id === id) ?? SIZES[0];
const image = (id: string) => IMAGES.find((i) => i.id === id) ?? IMAGES[0];
const monthly = (regionId: string, sizeId: string, backups: boolean) =>
  Math.round(size(sizeId).price * region(regionId).factor * (backups ? 1 + BACKUP_SHARE : 1) * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const round2 = (n: number) => Math.round(n * 100) / 100;
const vatOf = (n: number) => round2(n * 0.15);
const withVat = (n: number) => round2(n + vatOf(n));
const daysText = (n: number) => (n >= 100 && n % 100 <= 2 ? `${n} يوم` : arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوما'));
const recordsText = (n: number) => arCount(n, 'سجل واحد يشير', 'سجلان يشيران', 'سجلات تشير', 'سجلا يشير');
const snapsText = (n: number) => (n === 0 ? '' : ` و${arCount(n, 'لقطة واحدة', 'لقطتين', 'لقطات', 'لقطة')}`);
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

const STATUS: Record<Status, { label: string; cls: string }> = {
  running: { label: 'يعمل', cls: x.on },
  stopped: { label: 'متوقف', cls: x.off },
  provisioning: { label: 'قيد التجهيز', cls: x.wait },
  rebooting: { label: 'يعيد التشغيل', cls: x.wait },
  starting: { label: 'يجري التشغيل', cls: x.wait },
};

/* Deterministic fake load so sparklines stay stable between renders. */
function load(seed: number, t: number, base: number) {
  const v = base + 14 * Math.sin(t * 0.55 + seed) + 8 * Math.sin(t * 1.7 + seed * 3) + 4 * Math.sin(t * 3.1 + seed * 7);
  return Math.max(2, Math.min(98, Math.round(v)));
}
const seedOf = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 29;
const series = (server: Server, t: number, metric: number) =>
  Array.from({ length: 28 }, (_, i) => (server.status === 'running' ? load(seedOf(server.id) + metric * 5, t + i, [38, 61, 22][metric]) : 0));

type Unit = '%' | 'Mbps';
const reading = (v: number, unit: Unit) => (unit === '%' ? `${v}%` : `${(v * 0.56).toFixed(1)} Mbps`);

function Spark({ data, label, big, unit = '%' }: { data: number[]; label: string; big?: boolean; unit?: Unit }) {
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - (v / 100) * 28}`).join(' ');
  return (
    <svg className={big ? x.sparkBig : x.spark} viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={`${label}: ${reading(data[data.length - 1], unit)}`}>
      <polyline points={pts} />
    </svg>
  );
}

function StatusTag({ status }: { status: Status }) {
  const st = STATUS[status];
  return <span className={`${x.status} ${st.cls}`}>{st.label}</span>;
}

function Missing({ text, to, go, back }: { text: string; to: string; go: () => void; back: string }) {
  return (
    <div className={`${x.empty} ${x.missing}`}>
      <h1>{text}</h1>
      <Link className={x.btn} to={to} go={go}>
        {back}
      </Link>
    </div>
  );
}
type Say = (text: string, tone?: 'ok' | 'err') => void;
type Set<T> = Dispatch<SetStateAction<T>>;
interface Nav {
  go: (p: Page, param?: string) => void;
  href: (p: Page, param?: string) => string;
}
interface Undo {
  text: string;
  run: () => void;
}
interface Ask {
  title: string;
  body: string;
  action: string;
  run: () => void;
}

/* ───────── servers ───────── */
type SortKey = 'name' | 'region' | 'status' | 'cpu' | 'ram' | 'price';
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'الاسم وIPv4' },
  { key: 'region', label: 'المنطقة' },
  { key: 'status', label: 'الحالة' },
  { key: 'cpu', label: 'المعالج' },
  { key: 'ram', label: 'الذاكرة' },
  { key: 'price', label: 'ر.س/شهر' },
];
const isBusy = (st: Status) => st === 'provisioning' || st === 'rebooting' || st === 'starting';

function Servers({ servers, tick, go, href }: Nav & { servers: Server[]; tick: number }) {
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<'all' | 'running' | 'stopped' | 'busy'>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const last = (v: Server, metric: number) => series(v, tick, metric)[27];
  const value = (v: Server, key: SortKey) =>
    ({ name: v.name, region: region(v.region).name, status: STATUS[v.status].label, cpu: last(v, 0), ram: last(v, 1), price: monthly(v.region, v.size, v.backups) })[key];
  const list = servers
    .filter(
      (v) =>
        (only === 'all' || (only === 'busy' ? isBusy(v.status) : v.status === only)) &&
        `${v.name} ${v.ip} ${region(v.region).name} ${region(v.region).code} ${v.owner ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => sort.dir * String(value(a, sort.key)).localeCompare(String(value(b, sort.key)), 'en', { numeric: true }));
  const running = servers.filter((v) => v.status === 'running').length;
  const total = list.reduce((a, v) => a + monthly(v.region, v.size, v.backups), 0);
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الخوادم</h1>
        </div>
        <Link className={x.btnPrimary} to={href('create')} go={() => go('create')}>
          <Icon name="plus" size={16} /> خادم جديد
        </Link>
      </div>
      <div className={x.tools}>
        <label className={x.search}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو IPv4 أو المنطقة" aria-label="بحث في الخوادم" />
        </label>
        <div className={x.tabs} role="group" aria-label="تصفية حسب الحالة">
          {(['all', 'running', 'stopped', 'busy'] as const).map((k) => (
            <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>
              {k === 'all' ? 'الكل' : k === 'busy' ? 'قيد التنفيذ' : STATUS[k].label}
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <div className={x.empty}>
          <p>{servers.length ? 'لا يوجد خادم يطابق البحث.' : 'لا توجد خوادم.'}</p>
          {servers.length > 0 && (
            <button className={x.btn} onClick={() => (setQ(''), setOnly('all'))}>
              مسح البحث
            </button>
          )}
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    <button onClick={() => setSort({ key: c.key, dir: sort.key === c.key && sort.dir === 1 ? -1 : 1 })}>
                      {c.label}
                      {sort.key === c.key && <span aria-hidden="true">{sort.dir === 1 ? ' ↑' : ' ↓'}</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.id}>
                  <td className={x.nameCell}>
                    <Link className={x.hostLink} to={href('servers', v.id)} go={() => go('servers', v.id)}>
                      <span dir="ltr">{v.name}</span>
                    </Link>
                    <span className={x.mono} dir="ltr">{v.ip}</span>
                  </td>
                  <td className={x.regionCell}>{region(v.region).name}</td>
                  <td className={x.statusCell}>
                    <StatusTag status={v.status} />
                  </td>
                  {v.status === 'running' ? (
                    ['المعالج', 'الذاكرة'].map((label, i) => (
                      <td key={label} className={x.meter} data-label={label}>
                        <span className={x.num}>{last(v, i)}%</span>
                        <Spark data={series(v, tick, i)} label={label} />
                      </td>
                    ))
                  ) : (
                    <td className={x.idle} colSpan={2}>
                      {STATUS[v.status].label}
                    </td>
                  )}
                  <td className={x.cost}>
                    <span className={x.num}>{monthly(v.region, v.size, v.backups).toFixed(2)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  {running === 0 ? 'لا يوجد خادم يعمل' : arCount(running, 'خادم واحد يعمل', 'خادمان يعملان', 'خوادم تعمل', 'خادما يعمل')} من أصل <span className={x.num}>{servers.length}</span>، والإجمالي الشهري قبل الضريبة
                </td>
                <td className={x.cost}>
                  <span className={x.num}>{total.toFixed(2)}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
interface DetailProps extends Nav {
  server: Server;
  tick: number;
  snaps: Snapshot[];
  setSnaps: Set<Snapshot[]>;
  records: Rec[];
  setServers: Set<Server[]>;
  ask: (a: Ask) => void;
  say: Say;
}
function Detail({ server, tick, records, snaps, setSnaps, setServers, ask, say, go, href }: DetailProps) {
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const spec = size(server.size);
  const mine = snaps.filter((n) => n.server === server.id);
  const busy = isBusy(server.status);
  const pointing = records.filter((r) => r.value === server.ip).length;
  const patch = (p: Partial<Server>) => setServers((all) => all.map((v) => (v.id === server.id ? { ...v, ...p } : v)));
  const take = (e: FormEvent) => {
    e.preventDefault();
    if (label.trim().length < 3) return setError('اكتب وصفا من 3 أحرف على الأقل.');
    setError('');
    run(() => {
      setSnaps((all) => [{ id: `sn-${uid()}`, server: server.id, label: label.trim(), gb: Math.round(spec.disk * 0.45), date: todayIso() }, ...all]);
      setLabel('');
      say(`حُفظت اللقطة، ${money(round2(Math.round(spec.disk * 0.45) * SNAP_RATE))}/شهر`);
    }, 1100);
  };
  return (
    <>
      <Link className={x.back} to={href('servers')} go={() => go('servers')}>
        <Icon name="arrowR" size={16} /> كل الخوادم
      </Link>
      <div className={x.head}>
        <div>
          <h1 dir="ltr">{server.name}</h1>
          <p>
            <StatusTag status={server.status} />
          </p>
        </div>
        <div className={x.row}>
          <button className={x.btn} disabled={server.status !== 'running'} onClick={() => (patch({ status: 'rebooting' }), say(`يعاد تشغيل ${server.name}`))}>
            <Icon name="refresh" size={15} /> أعد التشغيل
          </button>
          {server.status === 'stopped' ? (
            <button className={x.btnPrimary} onClick={() => (patch({ status: 'starting' }), say(`يجري تشغيل ${server.name}`))}>
              <Icon name="play" size={15} /> شغّل
            </button>
          ) : (
            <button
              className={x.btn}
              disabled={busy}
              onClick={() =>
                ask({ title: 'إيقاف الخادم', body: `تتوقف الخدمات على ${server.name}. تستمر الفوترة حتى تحذف الخادم.`, action: 'أوقف', run: () => patch({ status: 'stopped' }) })
              }
            >
              <Icon name="stop" size={14} /> أوقف
            </button>
          )}
        </div>
      </div>
      <dl className={x.spec}>
        {[
          ['IPv4', server.ip],
          ['المنطقة', `${region(server.region).name} (${region(server.region).code})`],
          ['صورة النظام', image(server.image).name],
          ['المواصفات', `${spec.cpu} vCPU / ${spec.ram} GB / ${spec.disk} GB SSD`],
          ['النسخ الاحتياطي', server.backups ? 'يومي' : 'متوقف'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd dir="auto">{v}</dd>
          </div>
        ))}
      </dl>
      <p className={x.meta}>
        أنشئ في {longDate(server.created)}. تكلفة شهرية <b>{money(monthly(server.region, server.size, server.backups))}</b> قبل الضريبة.
      </p>
      {(server.owner || server.notes) && (
        <p className={x.meta}>
          {server.owner && <>المسؤول: <b>{server.owner}</b>. </>}
          {server.notes}
        </p>
      )}
      <section className={x.charts}>
        <h2>الاستهلاك الآن</h2>
        {['المعالج', 'الذاكرة', 'الشبكة'].map((name, i) => {
          const data = series(server, tick, i);
          const unit: Unit = i === 2 ? 'Mbps' : '%';
          return (
            <div key={name} className={x.chart}>
              <span>{name}</span>
              <strong className={x.num}>{server.status === 'running' ? reading(data[data.length - 1], unit) : STATUS[server.status].label}</strong>
              {server.status === 'running' && <Spark big data={data} label={name} unit={unit} />}
            </div>
          );
        })}
      </section>
      <section className={x.panel}>
        <h2>اللقطات</h2>
        <form className={x.inline} onSubmit={take} noValidate>
          <label className={`${x.field} ${x.grow}`}>
            <span>وصف اللقطة</span>
            <input className={x.input} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="مثال: قبل ترقية قاعدة البيانات" aria-invalid={!!error} />
          </label>
          <button className={x.btnPrimary} disabled={pending || busy}>
            {pending ? 'يجري الحفظ...' : 'خذ لقطة'}
          </button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}
        {mine.length === 0 ? (
          <p className={x.empty}>لا توجد لقطات لهذا الخادم بعد.</p>
        ) : (
          <ul className={x.snaps}>
            {mine.map((n) => (
              <li key={n.id}>
                <div className={x.grow}>
                  <b>{n.label}</b>
                  <small>
                    {longDate(n.date)}، <span className={x.num}>{n.gb} GB</span>، {money(round2(n.gb * SNAP_RATE))}/شهر
                  </small>
                </div>
                <button
                  className={`${x.btn} ${x.touch}`}
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: 'استعادة اللقطة',
                      body: `يُستبدل القرص بمحتوى «${n.label}» ثم يعاد تشغيل الخادم.`,
                      action: 'استعد',
                      run: () => (patch({ status: 'rebooting' }), say('بدأت استعادة اللقطة')),
                    })
                  }
                >
                  استعد
                </button>
                <button
                  className={`${x.btnDanger} ${x.touch}`}
                  aria-label={`حذف اللقطة ${n.label}`}
                  onClick={() => ask({ title: 'حذف اللقطة', body: `لا يمكن استرجاع «${n.label}» بعد الحذف.`, action: 'احذف', run: () => setSnaps((all) => all.filter((z) => z.id !== n.id)) })}
                >
                  <Icon name="trash" size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={`${x.panel} ${x.zone}`}>
        <div>
          <h2>حذف الخادم</h2>
          <p>
            يحذف القرص{snapsText(mine.length)}.{pointing > 0 && ` ${recordsText(pointing)} إلى ${server.ip}.`}
          </p>
        </div>
        <button
          className={x.btnDanger}
          onClick={() =>
            ask({
              title: `حذف ${server.name}`,
              body: `يحذف القرص${snapsText(mine.length)} نهائيا.${pointing ? ` ${recordsText(pointing)} إلى ${server.ip}. الحذف لا يشمل سجلات DNS.` : ''}`,
              action: 'احذف الخادم',
              run: () => {
                setServers((all) => all.filter((v) => v.id !== server.id));
                setSnaps((all) => all.filter((n) => n.server !== server.id));
                say(`حُذف الخادم ${server.name}`);
                go('servers');
              },
            })
          }
        >
          احذف الخادم
        </button>
      </section>
    </>
  );
}

/* ───────── create wizard ───────── */
const STEPS = ['المنطقة', 'الصورة والحجم', 'الاسم والمراجعة'];
function Create({ servers, setServers, say, go }: { servers: Server[]; setServers: Set<Server[]>; say: Say; go: Nav['go'] }) {
  const [step, setStep] = useState(0);
  const [reg, setReg] = useState('ruh');
  const [img, setImg] = useState('ubuntu');
  const [plan, setPlan] = useState('s2');
  const [name, setName] = useState('');
  const [backups, setBackups] = useState(true);
  const [owner, setOwner] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const price = monthly(reg, plan, backups);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step < 2) return setStep(step + 1);
    const clean = name.trim();
    if (!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(clean)) return setError('من 3 إلى 40 خانة: حروف إنجليزية صغيرة وأرقام وشرطة، ويبدأ بحرف.');
    if (servers.some((v) => v.name === clean)) return setError('يوجد خادم بهذا الاسم، اختر اسما آخر.');
    let n = 20;
    while (servers.some((v) => v.ip === `203.0.113.${n}`)) n++;
    setError('');
    run(() => {
      const id = `srv-${uid()}`;
      setServers((all) => [...all, { id, name: clean, region: reg, size: plan, image: img, ip: `203.0.113.${n}`, status: 'provisioning', backups, created: todayIso(), owner: owner.trim() || undefined, notes: notes.trim() || undefined }]);
      say(`بدأ تجهيز ${clean}`);
      go('servers', id);
    }, 900);
  };
  return (
    <>
      <div className={x.head}>
        <div><h1>خادم جديد</h1></div>
      </div>
      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} data-done={i < step || undefined}>
            <button type="button" disabled={i > step} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>
              <span className={x.num}>{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>
      <form className={x.wizard} onSubmit={submit} noValidate>
        <div className={x.stepBody}>
          {step === 0 && (
            <fieldset className={x.choices}>
              <legend>أين يعمل الخادم؟</legend>
              {REGIONS.map((r) => (
                <label key={r.id} className={x.choice}>
                  <input type="radio" name="region" checked={reg === r.id} onChange={() => setReg(r.id)} />
                  <b>{r.name}</b>
                  <small>
                    <span className={x.num}>{r.code}</span>، زمن استجابة تقريبي <span className={x.num}>{r.ping} ms</span>
                  </small>
                </label>
              ))}
            </fieldset>
          )}
          {step === 1 && (
            <>
              <fieldset className={x.choices}>
                <legend>صورة النظام</legend>
                {IMAGES.map((i) => (
                  <label key={i.id} className={x.choice}>
                    <input type="radio" name="image" checked={img === i.id} onChange={() => setImg(i.id)} />
                    <b>{i.name}</b>
                    <small>{i.note}</small>
                  </label>
                ))}
              </fieldset>
              <fieldset className={x.sizes}>
                <legend>الحجم</legend>
                {SIZES.map((z) => (
                  <label key={z.id} className={x.choice}>
                    <input type="radio" name="size" checked={plan === z.id} onChange={() => setPlan(z.id)} />
                    <b>{z.name}</b>
                    <small dir="ltr">
                      {z.cpu} vCPU · {z.ram} GB · {z.disk} GB
                    </small>
                    <strong>{money(monthly(reg, z.id, false))}/شهر</strong>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {step === 2 && (
            <div className={x.stack}>
              <label className={x.field}>
                <span>اسم الخادم</span>
                <input className={`${x.input} ${x.mono}`} dir="ltr" value={name} onChange={(e) => (setName(e.target.value), setError(''))} placeholder="rimal-api-01" aria-invalid={!!error} autoComplete="off" />
              </label>
              {error && <p className={x.error} role="alert">{error}</p>}
              <label className={x.field}>
                <span>المسؤول (اختياري)</span>
                <input className={x.input} value={owner} onChange={(e) => setOwner(e.target.value)} />
              </label>
              <label className={x.field}>
                <span>ملاحظات (اختياري)</span>
                <input className={x.input} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <label className={x.check}>
                <input type="checkbox" checked={backups} onChange={(e) => setBackups(e.target.checked)} />
                <span>
                  نسخ احتياطي يومي
                  <small>يضيف 20% على سعر الخادم</small>
                </span>
              </label>
            </div>
          )}
        </div>
        <aside className={x.summary} aria-label="ملخص الطلب">
          <dl className={x.slip}>
            {[
              ['المنطقة', region(reg).name],
              ['صورة النظام', image(img).name],
              ['الحجم', size(plan).name],
              ['الاسم', name.trim() || 'لم يحدد'],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd dir="auto">{v}</dd>
              </div>
            ))}
          </dl>
          <dl>
            <div>
              <dt>تكلفة شهرية</dt>
              <dd>{money(price)}</dd>
            </div>
            <div>
              <dt>ضريبة 15%</dt>
              <dd>{money(Math.round(price * 15) / 100)}</dd>
            </div>
            <div className={x.total}>
              <dt>الإجمالي</dt>
              <dd>{money(Math.round(price * 115) / 100)}</dd>
            </div>
          </dl>
          <div className={x.row}>
            {step > 0 && (
              <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => setStep(step - 1)}>
                السابق
              </button>
            )}
            <button className={`${x.btnPrimary} ${x.grow} ${x.touch}`} disabled={pending}>
              {step < 2 ? 'التالي' : pending ? 'يجري الإنشاء...' : 'أنشئ الخادم'}
            </button>
          </div>
        </aside>
      </form>
    </>
  );
}

/* ───────── DNS ───────── */
const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const HOST = /^(?=.{1,253}\.?$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]\.?$/i;
function isIpv6(v: string) {
  if (!v.includes(':') || !/^[0-9a-f:.]+$/i.test(v)) return false;
  try {
    return new URL(`http://[${v}]/`).hostname.length > 0;
  } catch {
    return false;
  }
}
interface Draft {
  id: string;
  type: RType;
  name: string;
  value: string;
  ttl: number;
  priority: string;
}
const blank: Draft = { id: '', type: 'A', name: '', value: '', ttl: 3600, priority: '10' };
const HINT: Record<RType, string> = { A: '203.0.113.25', AAAA: '2001:db8::25', CNAME: 'app.rimalstore.example', MX: 'mail.rimalstore.example', TXT: 'v=spf1 -all' };

function validate(d: Draft, others: Rec[]) {
  const e: { name?: string; value?: string; priority?: string } = {};
  const name = d.name.trim().toLowerCase();
  const value = d.value.trim();
  if (!/^(@|\*|[a-z0-9_]([a-z0-9_.-]{0,60}[a-z0-9_])?)$/.test(name)) e.name = 'استخدم @ للنطاق نفسه، أو حروفا إنجليزية وأرقاما وشرطات.';
  else if (d.type === 'CNAME' && name === '@') e.name = 'لا يوضع CNAME على النطاق الجذر.';
  else if (others.some((r) => r.name === name && (r.type === 'CNAME' || d.type === 'CNAME'))) e.name = 'سجل CNAME لا يجتمع مع سجل آخر بالاسم نفسه.';
  if (!value) e.value = 'أدخل قيمة السجل.';
  else if (d.type === 'A' && !IPV4.test(value)) e.value = 'عنوان IPv4 غير صالح، مثل 203.0.113.25.';
  else if (d.type === 'AAAA' && !isIpv6(value)) e.value = 'عنوان IPv6 غير صالح، مثل 2001:db8::25.';
  else if ((d.type === 'CNAME' || d.type === 'MX') && !HOST.test(value)) e.value = 'اسم مضيف غير صالح، مثل mail.rimalstore.example.';
  else if (d.type === 'TXT' && value.length > 255) e.value = 'النص أطول من 255 خانة.';
  else if (others.some((r) => r.type === d.type && r.name === name && r.value === value)) e.value = 'هذا السجل موجود مسبقا.';
  if (d.type === 'MX' && !(/^\d{1,5}$/.test(d.priority) && Number(d.priority) <= 65535)) e.priority = 'رقم من 0 إلى 65535.';
  return e;
}
const dot = (h: string) => (h.endsWith('.') ? h : `${h}.`);
const quoteTxt = (v: string) => `"${v.replace(/["\\]/g, '\\$&')}"`;
function zoneFile(domain: string, recs: Rec[]) {
  const lines = recs.map((r) => {
    const value = r.type === 'TXT' ? quoteTxt(r.value) : r.type === 'CNAME' ? dot(r.value) : r.type === 'MX' ? `${r.priority ?? 10} ${dot(r.value)}` : r.value;
    return `${r.name}\t${r.ttl}\tIN\t${r.type}\t${value}`;
  });
  return [`$ORIGIN ${domain}.`, '$TTL 3600', ...lines, ''].join('\n');
}
function parseZone(text: string, domain: string, existing: Rec[]) {
  const added: Rec[] = [];
  const rejected: string[] = [];
  let ttl = 3600;
  let last = '@';
  for (const raw of text.split(/\r?\n/)) {
    // drop comments but keep semicolons inside quoted text
    const line = raw.replace(/("(?:\\.|[^"\\])*")|;.*$/g, '$1').trimEnd();
    if (!line.trim()) continue;
    const def = line.match(/^\$TTL\s+(\d+)/i);
    if (def) ttl = Number(def[1]);
    if (def || /^\$ORIGIN\s/i.test(line)) continue;
    const m = line.match(/^(\S*)\s+(?:(\d+)\s+)?(?:IN\s+)?(A|AAAA|CNAME|MX|TXT)\s+(.+)$/i);
    if (!m) {
      rejected.push(`${raw.trim()} : صيغة غير مفهومة أو نوع غير مدعوم`);
      continue;
    }
    const type = m[3].toUpperCase() as RType;
    let name = (m[1] || last).toLowerCase();
    if (name === `${domain}.`) name = '@';
    else if (name.endsWith(`.${domain}.`)) name = name.slice(0, -(domain.length + 2));
    last = name;
    let value = m[4].trim();
    let priority = '10';
    if (type === 'MX') {
      const mx = value.match(/^(\d+)\s+(\S+)$/);
      priority = mx?.[1] ?? '';
      value = mx?.[2] ?? value;
    }
    if (type === 'TXT') value = value.match(/"(?:\\.|[^"\\])*"/g)?.map((p) => p.slice(1, -1).replace(/\\(.)/g, '$1')).join('') ?? value;
    if (type === 'CNAME' || type === 'MX') value = value === '@' ? domain : value.endsWith('.') ? value.slice(0, -1) : value.includes('.') ? value : `${value}.${domain}`;
    const draft: Draft = { id: '', type, name, value, ttl: Number(m[2] ?? ttl), priority };
    const problem = Object.values(validate(draft, [...existing, ...added]))[0];
    if (problem) rejected.push(`${raw.trim()} : ${problem}`);
    else added.push({ id: `r-${uid()}`, domain, type, name, value, ttl: draft.ttl, priority: type === 'MX' ? Number(priority) : undefined });
  }
  return { added, rejected };
}
function download(name: string, content: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const copy = (text: string, done: string, say: Say) =>
  Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(
    () => say(done),
    () => say('تعذر النسخ من هذا المتصفح', 'err'),
  );
interface DnsProps extends Nav {
  domain: string;
  domains: Domain[];
  servers: Server[];
  records: Rec[];
  setRecords: Set<Rec[]>;
  offerUndo: (u: Undo) => void;
  say: Say;
}
function Dns({ domain, domains, servers, records, setRecords, offerUndo, say, go, href }: DnsProps) {
  const [draft, setDraft] = useState<Draft>(blank);
  const [tried, setTried] = useState(false);
  const [filter, setFilter] = useState<RType | 'all'>('all');
  const [pending, run] = usePending();
  const [importing, setImporting] = useState(false);
  const [text, setText] = useState('');
  const [rejected, setRejected] = useState<string[]>([]);
  const zone = records.filter((r) => r.domain === domain);
  const shown = zone.filter((r) => filter === 'all' || r.type === filter);
  const errors = tried ? validate(draft, zone.filter((r) => r.id !== draft.id)) : {};
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const reset = () => (setDraft(blank), setTried(false));
  const save = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(validate(draft, zone.filter((r) => r.id !== draft.id))).length) return;
    run(() => {
      const rec: Rec = {
        id: draft.id || `r-${uid()}`,
        domain,
        type: draft.type,
        name: draft.name.trim().toLowerCase(),
        value: draft.value.trim(),
        ttl: draft.ttl,
        priority: draft.type === 'MX' ? Number(draft.priority) : undefined,
      };
      setRecords((all) => (draft.id ? all.map((r) => (r.id === rec.id ? rec : r)) : [...all, rec]));
      say(draft.id ? 'حُدّث السجل' : 'أضيف السجل');
      reset();
    }, 600);
  };
  const importLines = () => {
    const result = parseZone(text, domain, zone);
    setRecords((all) => [...all, ...result.added]);
    setRejected(result.rejected);
    say(`أضيف ${result.added.length}، رُفض ${result.rejected.length}`, result.added.length ? 'ok' : 'err');
    if (!result.rejected.length) (setText(''), setImporting(false));
  };
  const remove = (r: Rec) => {
    setRecords((all) => all.filter((z) => z.id !== r.id));
    reset();
    offerUndo({ text: `حُذف سجل ${r.type} ${r.name}`, run: () => setRecords((all) => [...all, r]) });
  };
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>سجلات DNS</h1>
          <p>
            منطقة <span className={x.num}>{domain}</span>
          </p>
          <p className={x.draftNote}>مسودة محلية، غير منشورة</p>
        </div>
        <nav className={x.zones} aria-label="اختيار النطاق">
          {domains.map((d) => (
            <Link key={d.name} to={href('dns', d.name)} go={() => (reset(), go('dns', d.name))} current={d.name === domain}>
              {d.name}
            </Link>
          ))}
        </nav>
      </div>
      <div className={x.zoneBar}>
        <button className={`${x.btn} ${x.touch}`} disabled={!zone.length} onClick={() => copy(zoneFile(domain, zone), 'نُسخ ملف المنطقة', say)}>
          انسخ
        </button>
        <button className={`${x.btn} ${x.touch}`} disabled={!zone.length} onClick={() => download(`${domain}.zone`, zoneFile(domain, zone), 'text/plain')}>
          نزّل .zone
        </button>
        <button className={`${x.btn} ${x.touch}`} aria-expanded={importing} onClick={() => (setImporting(!importing), setRejected([]))}>
          استيراد
        </button>
      </div>
      {importing && (
        <div className={x.panel}>
          <label className={x.field}>
            <span>أسطر ملف المنطقة</span>
            <textarea className={`${x.input} ${x.mono} ${x.importText}`} dir="ltr" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="www 3600 IN A 203.0.113.14" />
          </label>
          <button className={`${x.btnPrimary} ${x.touch}`} disabled={!text.trim()} onClick={importLines}>
            أضف السجلات
          </button>
          {rejected.length > 0 && (
            <ul className={x.rejected} role="alert">
              {rejected.map((line, i) => (
                <li key={i} dir="auto">{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <form className={x.editor} onSubmit={save} noValidate>
        <h2>{draft.id ? 'تعديل سجل' : 'إضافة سجل'}</h2>
        <div className={x.editorGrid}>
          <label className={x.field}>
            <span>النوع</span>
            <select className={x.input} value={draft.type} onChange={(e) => set({ type: e.target.value as RType })}>
              {(Object.keys(HINT) as RType[]).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>الاسم</span>
            <input className={`${x.input} ${x.mono}`} dir="ltr" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="@ / www" aria-invalid={!!errors.name} />
            {errors.name && <em className={x.error}>{errors.name}</em>}
          </label>
          <label className={`${x.field} ${x.wide}`}>
            <span>القيمة</span>
            <input className={`${x.input} ${x.mono}`} dir="ltr" value={draft.value} onChange={(e) => set({ value: e.target.value })} placeholder={HINT[draft.type]} aria-invalid={!!errors.value} />
            {errors.value && <em className={x.error}>{errors.value}</em>}
          </label>
          {draft.type === 'MX' && (
            <label className={x.field}>
              <span>الأولوية</span>
              <input className={x.input} inputMode="numeric" value={draft.priority} onChange={(e) => set({ priority: e.target.value })} aria-invalid={!!errors.priority} />
              {errors.priority && <em className={x.error}>{errors.priority}</em>}
            </label>
          )}
          <label className={x.field}>
            <span>مدة التخزين TTL</span>
            <select className={x.input} value={draft.ttl} onChange={(e) => set({ ttl: Number(e.target.value) })}>
              <option value={300}>5 دقائق</option>
              <option value={3600}>ساعة</option>
              <option value={14400}>4 ساعات</option>
              <option value={86400}>يوم</option>
            </select>
          </label>
        </div>
        {draft.type === 'A' && servers.length > 0 && (
          <div className={x.quick}>
            <span>وجّه إلى خادم:</span>
            {servers.map((v) => (
              <button type="button" key={v.id} aria-pressed={draft.value === v.ip} onClick={() => set({ value: v.ip })}>
                {v.name}
              </button>
            ))}
          </div>
        )}
        <div className={x.row}>
          <button className={`${x.btnPrimary} ${x.touch}`} disabled={pending}>
            {pending ? 'يجري الحفظ...' : draft.id ? 'احفظ' : 'أضف السجل'}
          </button>
          {(draft.id || draft.name || draft.value) && (
            <button type="button" className={`${x.btn} ${x.touch}`} onClick={reset}>
              إلغاء
            </button>
          )}
        </div>
      </form>
      <div className={`${x.tabs} ${x.types}`} role="group" aria-label="تصفية حسب النوع">
        {(['all', 'A', 'AAAA', 'CNAME', 'MX', 'TXT'] as const).map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => setFilter(t)}>
            {t === 'all' ? 'الكل' : t}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className={x.empty}>
          <p>{zone.length ? 'لا توجد سجلات من هذا النوع.' : 'لا توجد سجلات في هذه المنطقة.'}</p>
          {zone.length > 0 && (
            <button className={x.btn} onClick={() => setFilter('all')}>
              عرض الكل
            </button>
          )}
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.records}`}>
            <thead>
              <tr>
                <th>النوع</th>
                <th>الاسم</th>
                <th>القيمة</th>
                <th>TTL</th>
                <th>
                  <span className={x.srOnly}>إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className={draft.id === r.id ? x.editing : undefined}>
                  <td className={x.rtype}>{r.type}</td>
                  <td className={x.rname} dir="ltr">{r.name}</td>
                  <td className={x.rvalue} dir="ltr">
                    {r.priority !== undefined && `${r.priority} `}
                    {r.value}
                  </td>
                  <td className={x.rttl}>
                    <span className={x.num}>{r.ttl}</span>
                  </td>
                  <td className={x.ractions}>
                    <button
                      aria-label={`تعديل سجل ${r.type} ${r.name}`}
                      onClick={() => (setDraft({ id: r.id, type: r.type, name: r.name, value: r.value, ttl: r.ttl, priority: String(r.priority ?? 10) }), setTried(false))}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button aria-label={`حذف سجل ${r.type} ${r.name}`} onClick={() => remove(r)}>
                      <Icon name="trash" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── domains ───────── */
interface DomainsProps extends Nav {
  domains: Domain[];
  setDomains: Set<Domain[]>;
  records: Rec[];
  setRecords: Set<Rec[]>;
  invoices: Invoice[];
  setInvoices: Set<Invoice[]>;
  ask: (a: Ask) => void;
  say: Say;
  offerUndo: (u: Undo) => void;
}
/* One 12-month scale starting today; positions are day offsets on a 365-day axis. */
const YEAR = 365;
const RENEW_WINDOW = 30;
const onScale = (days: number) => `${(Math.max(0, Math.min(YEAR, days)) / YEAR) * 100}%`;
const monthTicks = () => {
  const today = todayIso();
  const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + i + 1);
    const iso = d.toISOString().slice(0, 10);
    return { iso, at: daysBetween(today, iso), label: String(d.getUTCMonth() + 1) };
  }).filter((m) => m.at <= YEAR);
};

function Ruler({ left, months }: { left?: number; months: ReturnType<typeof monthTicks> }) {
  return (
    <div className={left === undefined ? x.scale : x.ruler} aria-hidden="true">
      <i className={x.window} style={{ width: onScale(RENEW_WINDOW) }} />
      {months.map((m) => (
        <i key={m.iso} className={x.tick} style={{ insetInlineStart: onScale(m.at) }}>
          {left === undefined && <span>{m.label}</span>}
        </i>
      ))}
      {left !== undefined && <b className={x.span} style={{ width: onScale(left) }} />}
    </div>
  );
}

const emptyDomain = { name: '', registrar: '', expires: '', price: '', auto: true };
function Domains({ domains, setDomains, records, setRecords, invoices, setInvoices, ask, say, offerUndo, go, href }: DomainsProps) {
  const sorted = [...domains].sort((a, b) => a.expires.localeCompare(b.expires));
  const [form, setForm] = useState(emptyDomain);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const set = (p: Partial<typeof emptyDomain>) => (setForm((f) => ({ ...f, ...p })), setError(''));
  const add = (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim().toLowerCase().replace(/\.$/, '');
    const price = Number(form.price);
    if (!HOST.test(name)) return setError('اسم نطاق غير صالح، مثل rimalstore.example.');
    if (domains.some((d) => d.name === name)) return setError('هذا النطاق مضاف مسبقا.');
    if (!form.expires) return setError('اختر تاريخ الانتهاء.');
    if (!form.price.trim() || !(price >= 0)) return setError('أدخل سعر التجديد بالريال.');
    setDomains((all) => [...all, { name, registrar: form.registrar.trim(), expires: form.expires, price: round2(price), auto: form.auto }]);
    setForm(emptyDomain);
    setAdding(false);
    say(`أضيف ${name}`);
  };
  const remove = (d: Domain) => {
    const zone = records.filter((r) => r.domain === d.name);
    setDomains((all) => all.filter((z) => z.name !== d.name));
    setRecords((all) => all.filter((r) => r.domain !== d.name));
    offerUndo({
      text: `حُذف ${d.name}${zone.length ? ` ومعه سجلاته (${zone.length})` : ''}`,
      run: () => (setDomains((all) => [...all, d]), setRecords((all) => [...all, ...zone])),
    });
  };
  const renew = (d: Domain) =>
    ask({
      title: `تجديد ${d.name}`,
      body: `فاتورة بمبلغ ${money(withVat(d.price))} شاملة الضريبة. يمتد الانتهاء سنة بعد سدادها.`,
      action: 'أصدر الفاتورة',
      run: () => {
        const id = nextInvoiceId(invoices);
        setInvoices((all) => [{ id, label: `تجديد النطاق ${d.name}`, date: todayIso(), due: addDays(todayIso(), 14), amount: d.price, paid: false, renews: d.name }, ...all]);
        say(`صدرت الفاتورة ${id}`);
      },
    });
  const months = monthTicks();
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>النطاقات</h1>
          {domains.length > 0 && <p>{arCount(domains.length, 'نطاق واحد', 'نطاقان', 'نطاقات', 'نطاقا')}</p>}
        </div>
        <div className={x.row}>
          <button className={`${x.btnPrimary} ${x.touch}`} aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <Icon name="plus" size={16} /> أضف نطاقا
          </button>
        </div>
      </div>
      {adding && (
        <form className={x.editor} onSubmit={add} noValidate>
          <div className={x.editorGrid}>
            <label className={`${x.field} ${x.wide}`}>
              <span>اسم النطاق</span>
              <input className={`${x.input} ${x.mono}`} dir="ltr" value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
            </label>
            <label className={x.field}>
              <span>المسجل</span>
              <input className={x.input} value={form.registrar} onChange={(e) => set({ registrar: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>تاريخ الانتهاء</span>
              <input className={x.input} type="date" value={form.expires} onChange={(e) => set({ expires: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>سعر التجديد (ر.س/سنة)</span>
              <input className={x.input} inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} />
            </label>
          </div>
          <label className={x.check}>
            <input type="checkbox" checked={form.auto} onChange={(e) => set({ auto: e.target.checked })} />
            <span>تجديد تلقائي</span>
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button className={`${x.btnPrimary} ${x.touch}`}>احفظ النطاق</button>
        </form>
      )}
      {sorted.length === 0 ? (
        <p className={x.empty}>لا توجد نطاقات. أضف نطاقك لتتابع تجديده وتكتب منطقة DNS له.</p>
      ) : (
        <>
          <div className={x.axis}>
            <p>مسطرة التجديد لسنة من اليوم، بأرقام الأشهر. المساحة المظللة أول 30 يوما.</p>
            <Ruler months={months} />
          </div>
          <ul className={x.domains}>
          {sorted.map((d) => {
            const left = daysBetween(todayIso(), d.expires);
            const urgency = left <= 7 ? x.bad : left <= 30 ? x.warn : x.fine;
            const open = invoices.find((i) => i.renews === d.name && !i.paid);
            return (
              <li key={d.name} className={urgency}>
                <div className={x.domainName}>
                  <h2 dir="ltr">{d.name}</h2>
                  <p>
                    {left < 0 ? 'انتهى' : 'ينتهي'} في {longDate(d.expires)}، {money(d.price)}/سنة{d.registrar && `، ${d.registrar}`}
                  </p>
                </div>
                <div className={x.term}>
                  <Ruler left={left} months={months} />
                  <b className={x.days}>
                    {left < 0 ? `منتهٍ منذ ${daysText(-left)}` : left === 0 ? 'ينتهي اليوم' : `باقي ${daysText(left)}`}
                    {left > YEAR && `، خارج المسطرة: ${longDate(d.expires)}`}
                  </b>
                </div>
                <div className={x.actions}>
                <label className={x.switch}>
                  <input
                    type="checkbox"
                    checked={d.auto}
                    onChange={(e) => {
                      const auto = e.target.checked;
                      setDomains((all) => all.map((z) => (z.name === d.name ? { ...z, auto } : z)));
                      say(auto ? 'فُعّل التجديد التلقائي' : 'أُوقف التجديد التلقائي');
                    }}
                  />
                  <span aria-hidden="true" />
                  تجديد تلقائي
                </label>
                <Link className={`${x.btn} ${x.touch}`} to={href('dns', d.name)} go={() => go('dns', d.name)}>
                  السجلات
                </Link>
                {open ? (
                  <Link className={`${x.btn} ${x.touch}`} to={href('billing', open.id)} go={() => go('billing', open.id)}>
                    سدّد {open.id}
                  </Link>
                ) : (
                  <button className={`${left <= 30 ? x.btnPrimary : x.btn} ${x.touch}`} onClick={() => renew(d)}>
                    جدّد
                  </button>
                )}
                <button className={`${x.btnDanger} ${x.touch}`} aria-label={`حذف النطاق ${d.name}`} onClick={() => remove(d)}>
                  <Icon name="trash" size={15} />
                </button>
                </div>
              </li>
            );
          })}
          </ul>
        </>
      )}
    </>
  );
}

/* ───────── billing ───────── */
const invoiceState = (i: Invoice) => (i.paid ? 'مسددة' : i.due < todayIso() ? 'متأخرة' : 'مستحقة');
interface BillingProps extends Nav {
  open: string;
  servers: Server[];
  snaps: Snapshot[];
  domains: Domain[];
  setDomains: Set<Domain[]>;
  invoices: Invoice[];
  setInvoices: Set<Invoice[]>;
  say: Say;
}
function Billing({ open, servers, snaps, domains, setDomains, invoices, setInvoices, say, go, href }: BillingProps) {
  const [paying, setPaying] = useState('');
  const [, run] = usePending();
  const lines = [
    ...servers.map((v) => ({ id: v.id, label: v.name, note: `${size(v.size).name}، ${region(v.region).name}${v.backups ? '، مع نسخ يومي' : ''}`, amount: monthly(v.region, v.size, v.backups) })),
    ...snaps.map((n) => ({ id: n.id, label: n.label, note: `لقطة ${n.gb} GB`, amount: n.gb * SNAP_RATE })),
  ];
  const sub = round2(lines.reduce((a, l) => a + round2(l.amount), 0));
  const due = invoices.filter((i) => !i.paid).reduce((a, i) => a + withVat(i.amount), 0);
  const expiring = domains.filter((d) => daysBetween(todayIso(), d.expires) <= 30);
  const pay = (inv: Invoice) => {
    setPaying(inv.id);
    run(() => {
      setInvoices((all) => all.map((i) => (i.id === inv.id ? { ...i, paid: true } : i)));
      const domain = inv.renews;
      if (domain) setDomains((all) => all.map((d) => (d.name === domain ? { ...d, expires: addDays(d.expires, 365) } : d)));
      setPaying('');
      say(`سُددت ${inv.id}`);
    }, 900);
  };
  const exportCsv = () => {
    const rows = [
      ['رقم الفاتورة', 'التاريخ', 'الاستحقاق', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'الحالة'],
      ...invoices.map((i) => [i.id, i.date, i.due, i.amount.toFixed(2), vatOf(i.amount).toFixed(2), withVat(i.amount).toFixed(2), invoiceState(i)]),
    ];
    download('invoices.csv', `\uFEFF${rows.map((row) => row.join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
  };
  const whatsapp = () =>
    copy(
      ['نطاقات تحتاج تجديدا:', ...expiring.map((d) => `${d.name}: ${d.expires < todayIso() ? 'انتهى' : 'ينتهي'} في ${longDate(d.expires)}، التجديد ${money(withVat(d.price))} شامل الضريبة`)].join('\n'),
      'نُسخت الرسالة',
      say,
    );
  const payButton = (i: Invoice) => (
    <button className={`${x.btnPrimary} ${x.touch} ${x.noPrint}`} disabled={!!paying} onClick={() => pay(i)}>
      {paying === i.id ? 'يجري السداد...' : 'سدّد'}
    </button>
  );
  if (open) {
    const inv = invoices.find((i) => i.id === open);
    if (!inv) return <Missing text="لا توجد فاتورة بهذا الرقم." to={href('billing')} go={() => go('billing')} back="العودة إلى الفوترة" />;
    return (
      <>
        <Link className={`${x.back} ${x.noPrint}`} to={href('billing')} go={() => go('billing')}>
          <Icon name="arrowR" size={16} /> كل الفواتير
        </Link>
        <article className={`${x.panel} ${x.invoiceDoc}`}>
          <h1>
            فاتورة <span dir="ltr" className={x.num}>{inv.id}</span>
          </h1>
          <p>{inv.label}</p>
          <dl>
            {[
              ['التاريخ', longDate(inv.date)],
              ['الاستحقاق', longDate(inv.due)],
              ['قبل الضريبة', sar(inv.amount, 2)],
              ['ضريبة 15%', sar(vatOf(inv.amount), 2)],
              ['الإجمالي', sar(withVat(inv.amount), 2)],
              ['الحالة', invoiceState(inv)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className={`${x.row} ${x.noPrint}`}>
            <button className={`${x.btn} ${x.touch}`} onClick={() => window.print()}>
              اطبع
            </button>
            {!inv.paid && payButton(inv)}
          </div>
        </article>
      </>
    );
  }
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الفوترة</h1>
          <p>{due > 0 ? `المستحق الآن ${sar(due, 2)} شامل الضريبة` : 'لا توجد مبالغ مستحقة.'}</p>
        </div>
      </div>
      <section className={x.panel}>
        <h2>تكلفة شهرية</h2>
        {lines.length === 0 ? (
          <p className={x.empty}>لا توجد موارد مفوترة هذا الشهر.</p>
        ) : (
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.estimate}`}>
              <thead>
                <tr>
                  <th>البند</th>
                  <th className={x.cost}>المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <b dir="auto">{l.label}</b>
                      <small>{l.note}</small>
                    </td>
                    <td className={x.cost}>{money(round2(l.amount))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>المجموع قبل الضريبة</td>
                  <td className={x.cost}>{sar(sub, 2)}</td>
                </tr>
                <tr>
                  <td>ضريبة 15%</td>
                  <td className={x.cost}>{sar(vatOf(sub), 2)}</td>
                </tr>
                <tr className={x.grand}>
                  <td>الإجمالي الشهري</td>
                  <td className={x.cost}>{sar(withVat(sub), 2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
      <section className={x.panel}>
        <div className={x.spread}>
          <h2>الفواتير</h2>
          <div className={x.row}>
            <button className={`${x.btn} ${x.touch}`} disabled={!invoices.length} onClick={exportCsv}>
              تصدير CSV
            </button>
            <button className={`${x.btn} ${x.touch}`} disabled={!expiring.length} onClick={whatsapp}>
              انسخ للواتساب
            </button>
          </div>
        </div>
        {invoices.length === 0 ? (
          <p className={x.empty}>لا توجد فواتير بعد.</p>
        ) : (
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.invoices}`}>
              <thead>
                <tr>
                  <th>الرقم</th>
                  <th>البيان</th>
                  <th>الإجمالي</th>
                  <th>الحالة</th>
                  <th>
                    <span className={x.srOnly}>السداد</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td className={x.invNo}>
                      <Link className={x.invLink} to={href('billing', i.id)} go={() => go('billing', i.id)}>
                        <span dir="ltr">{i.id}</span>
                      </Link>
                    </td>
                    <td className={x.invLabel}>
                      <b>{i.label}</b>
                      <small>
                        {longDate(i.date)}، الاستحقاق {longDate(i.due)}
                      </small>
                    </td>
                    <td className={x.invSum}>{sar(withVat(i.amount), 2)}</td>
                    <td className={x.invState}>
                      <span className={`${x.status} ${i.paid ? x.on : i.due < todayIso() ? x.overdue : x.off}`}>{invoiceState(i)}</span>
                    </td>
                    <td className={x.invPay}>{!i.paid && payButton(i)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── app ───────── */
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Istidafa() {
  const { page, param, go, href } = useRoute('istidafa', PAGES, PAGES[0]);
  const [servers, setServers] = usePersisted<Server[]>('istidafa:v2:servers', seedServers);
  const [snaps, setSnaps] = usePersisted<Snapshot[]>('istidafa:v2:snapshots', seedSnaps);
  const [records, setRecords] = usePersisted<Rec[]>('istidafa:v2:records', seedRecords);
  const [domains, setDomains] = usePersisted<Domain[]>('istidafa:v2:domains', seedDomains);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('istidafa:v2:invoices', seedInvoices);
  const [toast, say] = useToast();
  const [asking, setAsking] = useState<Ask | null>(null);
  const [live, setLive] = useState(() => !reducedMotion());
  const [tick, setTick] = useState(0);
  const nav: Nav = { go, href };
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);
  useStartBlank(() => {
    const seededServers = new Set(seedServers().map((v) => v.id));
    const seededSnaps = new Set(seedSnaps().map((s) => s.id));
    const seededRecords = new Set(seedRecords().map((r) => r.id));
    const seededDomains = new Set(seedDomains().map((d) => d.name));
    // Seeded invoice ids carry the date they were created on, so match on the serial and the label
    const invoiceKey = (i: Invoice) => `${i.id.split('-')[2]} ${i.label}`;
    const seededInvoices = new Set(seedInvoices().map(invoiceKey));
    // What the visitor added stays, unless it hangs off a seeded server or domain
    setServers((all) => all.filter((v) => !seededServers.has(v.id)));
    setSnaps((all) => all.filter((s) => !seededSnaps.has(s.id) && !seededServers.has(s.server)));
    setDomains((all) => all.filter((d) => !seededDomains.has(d.name)));
    setRecords((all) => all.filter((r) => !seededRecords.has(r.id) && !seededDomains.has(r.domain)));
    setInvoices((all) => all.filter((i) => !seededInvoices.has(invoiceKey(i))));
    setAsking(null);
    setUndo(null);
  });
  useTitle(`${NAV.find((n) => n.id === page)?.label} | استضافة`);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setTick((n) => n + 1), 1600);
    return () => clearInterval(t);
  }, [live]);

  const busy = servers.some((v) => isBusy(v.status));
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setServers((all) => all.map((v) => (isBusy(v.status) ? { ...v, status: 'running' } : v))), 4000);
    return () => clearTimeout(t);
  }, [busy, setServers]);

  const server = servers.find((v) => v.id === param);
  const zoneName = param || domains[0]?.name || '';
  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>استضافة</span>
        <nav className={x.nav} aria-label="أقسام لوحة التحكم">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <button className={x.live} onClick={() => setLive(!live)}>
          {live ? 'إيقاف التحديث' : 'تشغيل التحديث'}
        </button>
      </header>
      <main className={x.main} key={page + param}>
        {page === 'servers' &&
          (!param ? (
            <Servers servers={servers} tick={tick} {...nav} />
          ) : server ? (
            <Detail server={server} tick={tick} records={records} snaps={snaps} setSnaps={setSnaps} setServers={setServers} ask={setAsking} say={say} {...nav} />
          ) : (
            <Missing text="هذا الخادم غير موجود أو حذف." to={href('servers')} go={() => go('servers')} back="العودة إلى الخوادم" />
          ))}
        {page === 'create' && <Create servers={servers} setServers={setServers} say={say} go={go} />}
        {page === 'dns' &&
          (domains.some((d) => d.name === zoneName) ? (
            <Dns key={zoneName} domain={zoneName} domains={domains} servers={servers} records={records} setRecords={setRecords} offerUndo={setUndo} say={say} {...nav} />
          ) : (
            <Missing text={domains.length ? 'لا توجد منطقة DNS بهذا الاسم.' : 'أضف نطاقا لإنشاء منطقة DNS.'} to={href('domains')} go={() => go('domains')} back={domains.length ? 'العودة إلى النطاقات' : 'أضف نطاقا'} />
          ))}
        {page === 'domains' && <Domains domains={domains} setDomains={setDomains} records={records} setRecords={setRecords} invoices={invoices} setInvoices={setInvoices} ask={setAsking} say={say} offerUndo={setUndo} {...nav} />}
        {page === 'billing' && <Billing open={param} servers={servers} snaps={snaps} domains={domains} setDomains={setDomains} invoices={invoices} setInvoices={setInvoices} say={say} {...nav} />}
      </main>
      {asking && (
        <Dialog title={asking.title} onClose={() => setAsking(null)}>
          <p className={x.ask}>{asking.body}</p>
          <div className={x.row}>
            <button className={`${x.btn} ${x.touch}`} onClick={() => setAsking(null)}>
              إلغاء
            </button>
            <button className={`${x.btnPrimary} ${x.touch}`} onClick={() => (asking.run(), setAsking(null))}>
              {asking.action}
            </button>
          </div>
        </Dialog>
      )}
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button onClick={() => (undo.run(), setUndo(null))}>تراجع</button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
