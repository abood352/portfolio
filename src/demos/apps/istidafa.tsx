import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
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
  { id: 's1', name: 'صغير', cpu: 1, ram: 2, disk: 40, price: 45 },
  { id: 's2', name: 'متوسط', cpu: 2, ram: 4, disk: 80, price: 90 },
  { id: 's3', name: 'كبير', cpu: 4, ram: 8, disk: 160, price: 180 },
  { id: 's4', name: 'ضخم', cpu: 8, ram: 16, disk: 320, price: 360 },
];
const IMAGES = [
  { id: 'ubuntu', name: 'Ubuntu 24.04', note: 'توزيعة عامة للويب والتطبيقات' },
  { id: 'debian', name: 'Debian 12', note: 'مستقرة وخفيفة' },
  { id: 'alma', name: 'AlmaLinux 9', note: 'متوافقة مع بيئات المؤسسات' },
  { id: 'docker', name: 'Docker جاهز', note: 'محرك الحاويات مثبت مسبقا' },
];
const SNAP_RATE = 0.4; // SAR per GB per month
const BACKUP_SHARE = 0.2;

type Status = 'running' | 'stopped' | 'provisioning' | 'rebooting';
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
}
interface Invoice {
  id: string;
  label: string;
  date: string;
  amount: number;
  paid: boolean;
}

const seedServers = (): Server[] => [
  { id: 'srv-1', name: 'web-riyadh', region: 'ruh', size: 's3', image: 'ubuntu', ip: '203.0.113.10', status: 'running', backups: true, created: addDays(todayIso(), -210) },
  { id: 'srv-2', name: 'db-primary', region: 'ruh', size: 's4', image: 'debian', ip: '203.0.113.11', status: 'running', backups: true, created: addDays(todayIso(), -185) },
  { id: 'srv-3', name: 'worker-queue', region: 'jed', size: 's2', image: 'docker', ip: '198.51.100.24', status: 'running', backups: false, created: addDays(todayIso(), -74) },
  { id: 'srv-4', name: 'staging', region: 'fra', size: 's1', image: 'ubuntu', ip: '192.0.2.48', status: 'stopped', backups: false, created: addDays(todayIso(), -31) },
];
const seedSnaps = (): Snapshot[] => [
  { id: 'sn-1', server: 'srv-1', label: 'قبل تحديث المتجر', gb: 38, date: addDays(todayIso(), -6) },
  { id: 'sn-2', server: 'srv-2', label: 'نسخة أسبوعية', gb: 112, date: addDays(todayIso(), -2) },
];
const seedRecords = (): Rec[] => [
  { id: 'r1', domain: 'example.com', type: 'A', name: '@', value: '203.0.113.10', ttl: 3600 },
  { id: 'r2', domain: 'example.com', type: 'CNAME', name: 'www', value: 'example.com', ttl: 3600 },
  { id: 'r3', domain: 'example.com', type: 'MX', name: '@', value: 'mail.example.net', ttl: 14400, priority: 10 },
  { id: 'r4', domain: 'example.com', type: 'TXT', name: '@', value: 'v=spf1 include:example.net -all', ttl: 3600 },
  { id: 'r5', domain: 'example.net', type: 'A', name: '@', value: '198.51.100.24', ttl: 300 },
  { id: 'r6', domain: 'example.net', type: 'AAAA', name: '@', value: '2001:db8::24', ttl: 300 },
];
const seedDomains = (): Domain[] => [
  { name: 'example.com', expires: addDays(todayIso(), 212), auto: true, price: 58 },
  { name: 'example.net', expires: addDays(todayIso(), 19), auto: false, price: 64 },
  { name: 'example.org', expires: addDays(todayIso(), 5), auto: false, price: 61 },
  { name: 'rimal-store.example', expires: addDays(todayIso(), 96), auto: true, price: 75 },
];
const seedInvoices = (): Invoice[] => [
  { id: 'INV-2041', label: 'استهلاك الخوادم للدورة السابقة', date: addDays(todayIso(), -9), amount: 678, paid: false },
  { id: 'INV-1987', label: 'استهلاك الخوادم', date: addDays(todayIso(), -40), amount: 642.5, paid: true },
  { id: 'INV-1930', label: 'تجديد النطاق example.com', date: addDays(todayIso(), -153), amount: 58, paid: true },
];

const region = (id: string) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
const size = (id: string) => SIZES.find((z) => z.id === id) ?? SIZES[0];
const image = (id: string) => IMAGES.find((i) => i.id === id) ?? IMAGES[0];
const monthly = (regionId: string, sizeId: string, backups: boolean) =>
  Math.round(size(sizeId).price * region(regionId).factor * (backups ? 1 + BACKUP_SHARE : 1) * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

const STATUS: Record<Status, { label: string; mark: string; cls: string }> = {
  running: { label: 'يعمل', mark: '●', cls: x.on },
  stopped: { label: 'متوقف', mark: '■', cls: x.off },
  provisioning: { label: 'قيد التجهيز', mark: '◌', cls: x.wait },
  rebooting: { label: 'يعيد التشغيل', mark: '↻', cls: x.wait },
};

/* Deterministic fake load so sparklines stay stable between renders. */
function load(seed: number, t: number, base: number) {
  const v = base + 14 * Math.sin(t * 0.55 + seed) + 8 * Math.sin(t * 1.7 + seed * 3) + 4 * Math.sin(t * 3.1 + seed * 7);
  return Math.max(2, Math.min(98, Math.round(v)));
}
const seedOf = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 29;
const series = (server: Server, t: number, metric: number) =>
  Array.from({ length: 28 }, (_, i) => (server.status === 'running' ? load(seedOf(server.id) + metric * 5, t + i, [38, 61, 22][metric]) : 0));

function Spark({ data, label, big }: { data: number[]; label: string; big?: boolean }) {
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - (v / 100) * 28}`).join(' ');
  return (
    <svg className={big ? x.sparkBig : x.spark} viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={`${label}: ${data[data.length - 1]}%`}>
      {big && <path className={x.gridLine} d="M0 2H100M0 16H100M0 30H100" />}
      <polygon points={`0,32 ${pts} 100,32`} />
      <polyline points={pts} />
    </svg>
  );
}

function StatusTag({ status }: { status: Status }) {
  const st = STATUS[status];
  return (
    <span className={`${x.status} ${st.cls}`}>
      <i aria-hidden="true">{st.mark}</i>
      {st.label}
    </span>
  );
}

function Missing({ text, to, go, back }: { text: string; to: string; go: () => void; back: string }) {
  return (
    <div className={`${s.empty} ${x.missing}`}>
      <code dir="ltr">404: not found</code>
      <h1>{text}</h1>
      <Link className={s.btn} to={to} go={go}>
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
interface Ask {
  title: string;
  body: string;
  action: string;
  run: () => void;
}

/* ───────── servers ───────── */
function Servers({ servers, tick, go, href }: Nav & { servers: Server[]; tick: number }) {
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<'all' | 'running' | 'stopped'>('all');
  const list = servers.filter(
    (v) => (only === 'all' || v.status === only) && `${v.name} ${v.ip} ${region(v.region).name} ${region(v.region).code}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const running = servers.filter((v) => v.status === 'running').length;
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الخوادم</h1>
          <p>
            {arCount(running, 'خادم واحد يعمل', 'خادمان يعملان', 'خوادم تعمل', 'خادما يعمل')} من أصل <span className={s.num}>{servers.length}</span>
          </p>
        </div>
        <Link className={s.btnPrimary} to={href('create')} go={() => go('create')}>
          <Icon name="plus" size={16} /> إنشاء خادم
        </Link>
      </div>
      <div className={x.tools}>
        <label className={x.search}>
          <span aria-hidden="true" dir="ltr">
            $ grep
          </span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو العنوان أو المنطقة" aria-label="بحث في الخوادم" />
        </label>
        <div className={s.segmented}>
          {(['all', 'running', 'stopped'] as const).map((k) => (
            <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>
              {k === 'all' ? 'الكل' : STATUS[k].label}
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <div className={s.empty}>
          <p>{servers.length ? 'لا يوجد خادم يطابق البحث.' : 'لا توجد خوادم بعد. أنشئ أول خادم لتبدأ.'}</p>
          {servers.length > 0 && (
            <button className={s.btn} onClick={() => (setQ(''), setOnly('all'))}>
              مسح البحث
            </button>
          )}
        </div>
      ) : (
        <ul className={x.term}>
          {list.map((v) => {
            const cpu = series(v, tick, 0);
            const ram = series(v, tick, 1);
            return (
              <li key={v.id}>
                <Link className={x.line} to={href('servers', v.id)} go={() => go('servers', v.id)}>
                  <span className={x.host} dir="ltr">
                    <b>
                      <em aria-hidden="true">$</em> {v.name}
                    </b>
                    <small>
                      {v.ip} @{region(v.region).code}
                    </small>
                  </span>
                  <StatusTag status={v.status} />
                  <span className={x.meter}>
                    <small>
                      المعالج <span className={s.num}>{cpu[cpu.length - 1]}%</span>
                    </small>
                    <Spark data={cpu} label="استخدام المعالج" />
                  </span>
                  <span className={x.meter}>
                    <small>
                      الذاكرة <span className={s.num}>{ram[ram.length - 1]}%</span>
                    </small>
                    <Spark data={ram} label="استخدام الذاكرة" />
                  </span>
                  <Icon name="chevL" size={16} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
interface DetailProps extends Nav {
  server: Server;
  tick: number;
  snaps: Snapshot[];
  setSnaps: Set<Snapshot[]>;
  setServers: Set<Server[]>;
  ask: (a: Ask) => void;
  say: Say;
}
function Detail({ server, tick, snaps, setSnaps, setServers, ask, say, go, href }: DetailProps) {
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const spec = size(server.size);
  const mine = snaps.filter((n) => n.server === server.id);
  const busy = server.status === 'provisioning' || server.status === 'rebooting';
  const patch = (p: Partial<Server>) => setServers((all) => all.map((v) => (v.id === server.id ? { ...v, ...p } : v)));
  const take = (e: FormEvent) => {
    e.preventDefault();
    if (label.trim().length < 3) return setError('اكتب وصفا من 3 أحرف على الأقل.');
    setError('');
    run(() => {
      setSnaps((all) => [{ id: `sn-${uid()}`, server: server.id, label: label.trim(), gb: Math.round(spec.disk * 0.45), date: todayIso() }, ...all]);
      setLabel('');
      say('حفظت اللقطة وأضيفت تكلفتها إلى تقدير الشهر');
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
        <div className={s.row}>
          <button className={s.btn} disabled={server.status !== 'running'} onClick={() => (patch({ status: 'rebooting' }), say('أرسل أمر إعادة التشغيل'))}>
            <Icon name="refresh" size={15} /> إعادة تشغيل
          </button>
          {server.status === 'stopped' ? (
            <button className={s.btnPrimary} onClick={() => patch({ status: 'rebooting' })}>
              <Icon name="play" size={15} /> تشغيل
            </button>
          ) : (
            <button
              className={s.btn}
              disabled={busy}
              onClick={() =>
                ask({ title: 'إيقاف الخادم', body: `ستتوقف الخدمات على ${server.name}. تستمر الفوترة حتى تحذف الخادم.`, action: 'إيقاف', run: () => patch({ status: 'stopped' }) })
              }
            >
              <Icon name="stop" size={14} /> إيقاف
            </button>
          )}
        </div>
      </div>
      <pre className={x.console} dir="ltr">
        <span>$ describe {server.name}</span>
        {`\nipv4     ${server.ip}\nregion   ${region(server.region).code}\nimage    ${image(server.image).name.replace(' جاهز', '')}\nplan     ${spec.cpu} vCPU / ${spec.ram} GB / ${spec.disk} GB SSD\nbackups  ${server.backups ? 'daily' : 'off'}`}
      </pre>
      <p className={x.meta}>
        أنشئ في {longDate(server.created)}، وتكلفته الشهرية <b>{money(monthly(server.region, server.size, server.backups))}</b> قبل الضريبة.
      </p>
      <div className={x.charts}>
        {['المعالج', 'الذاكرة', 'الشبكة'].map((name, i) => {
          const data = series(server, tick, i);
          return (
            <section key={name} className={x.chart}>
              <div className={s.spread}>
                <h2>{name}</h2>
                <strong className={s.num}>{data[data.length - 1]}%</strong>
              </div>
              <Spark big data={data} label={`استخدام ${name}`} />
            </section>
          );
        })}
      </div>
      <section className={x.panel}>
        <h2>اللقطات</h2>
        <form className={x.inline} onSubmit={take} noValidate>
          <label className={`${s.field} ${s.grow}`}>
            <span>وصف اللقطة</span>
            <input className={s.input} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="مثال: قبل ترقية قاعدة البيانات" aria-invalid={!!error} />
          </label>
          <button className={s.btnPrimary} disabled={pending || busy}>
            {pending ? 'يجري الحفظ...' : 'أخذ لقطة'}
          </button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}
        {mine.length === 0 ? (
          <p className={s.empty}>لا توجد لقطات لهذا الخادم بعد.</p>
        ) : (
          <ul className={x.snaps}>
            {mine.map((n) => (
              <li key={n.id}>
                <div className={s.grow}>
                  <b>{n.label}</b>
                  <small>
                    {longDate(n.date)}، <span className={s.num}>{n.gb}</span> جيجابايت، {money(n.gb * SNAP_RATE)} شهريا
                  </small>
                </div>
                <button
                  className={`${s.btn} ${x.touch}`}
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: 'استعادة اللقطة',
                      body: `ستستبدل بيانات القرص الحالية بمحتوى «${n.label}» ثم يعاد تشغيل الخادم.`,
                      action: 'استعادة',
                      run: () => (patch({ status: 'rebooting' }), say('بدأت استعادة اللقطة')),
                    })
                  }
                >
                  استعادة
                </button>
                <button
                  className={`${s.btnDanger} ${x.touch}`}
                  aria-label={`حذف اللقطة ${n.label}`}
                  onClick={() => ask({ title: 'حذف اللقطة', body: `لن يمكن استرجاع «${n.label}» بعد حذفها.`, action: 'حذف', run: () => setSnaps((all) => all.filter((z) => z.id !== n.id)) })}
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
          <p>يحذف القرص ولقطاته وتتوقف فوترته.</p>
        </div>
        <button
          className={s.btnDanger}
          onClick={() =>
            ask({
              title: `حذف ${server.name}`,
              body: 'هذا الإجراء نهائي. سيحذف الخادم وجميع لقطاته.',
              action: 'حذف نهائي',
              run: () => {
                setServers((all) => all.filter((v) => v.id !== server.id));
                setSnaps((all) => all.filter((n) => n.server !== server.id));
                say(`حذف الخادم ${server.name}`);
                go('servers');
              },
            })
          }
        >
          حذف الخادم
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
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const price = monthly(reg, plan, backups);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step < 2) return setStep(step + 1);
    const clean = name.trim();
    if (!/^[a-z][a-z0-9-]{1,22}[a-z0-9]$/.test(clean)) return setError('من 3 إلى 24 خانة: حروف إنجليزية صغيرة وأرقام وشرطة، ويبدأ بحرف.');
    if (servers.some((v) => v.name === clean)) return setError('يوجد خادم بهذا الاسم، اختر اسما آخر.');
    let n = 20;
    while (servers.some((v) => v.ip === `203.0.113.${n}`)) n++;
    setError('');
    run(() => {
      const id = `srv-${uid()}`;
      setServers((all) => [...all, { id, name: clean, region: reg, size: plan, image: img, ip: `203.0.113.${n}`, status: 'provisioning', backups, created: todayIso() }]);
      say(`بدأ تجهيز ${clean}`);
      go('servers', id);
    }, 900);
  };
  return (
    <>
      <div className={x.head}>
        <div><h1>خادم جديد</h1><p>ثلاث خطوات، والسعر يتحدث مع كل اختيار.</p></div>
      </div>
      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} data-done={i < step || undefined}>
            <button type="button" disabled={i > step} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>
              <span className={s.num}>{i < step ? '✓' : i + 1}</span>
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
                    <span className={s.num}>{r.code}</span>، زمن استجابة تقريبي <span className={s.num}>{r.ping}</span> ملي ثانية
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
                    <strong>{money(monthly(reg, z.id, false))}</strong>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {step === 2 && (
            <div className={s.stack}>
              <label className={s.field}>
                <span>اسم الخادم</span>
                <input className={`${s.input} ${x.mono}`} dir="ltr" value={name} onChange={(e) => (setName(e.target.value), setError(''))} placeholder="api-riyadh" aria-invalid={!!error} autoComplete="off" />
              </label>
              {error && <p className={x.error} role="alert">{error}</p>}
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
          <pre dir="ltr">
            <span>$ create-server</span>
            {`\n  --region ${region(reg).code}\n  --image  ${img}\n  --plan   ${size(plan).cpu}c-${size(plan).ram}g\n  --name   ${name.trim() || '?'}`}
          </pre>
          <dl>
            <div>
              <dt>شهريا</dt>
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
          <div className={s.row}>
            {step > 0 && (
              <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => setStep(step - 1)}>
                السابق
              </button>
            )}
            <button className={`${s.btnPrimary} ${s.grow} ${x.touch}`} disabled={pending}>
              {step < 2 ? 'التالي' : pending ? 'يجري الإنشاء...' : 'إنشاء الخادم'}
            </button>
          </div>
        </aside>
      </form>
    </>
  );
}

/* ───────── DNS ───────── */
const IPV4 = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const HOST = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)*(example\.(com|net|org)|[a-z0-9-]+\.example)\.?$/i;
interface Draft {
  id: string;
  type: RType;
  name: string;
  value: string;
  ttl: number;
  priority: string;
}
const blank: Draft = { id: '', type: 'A', name: '', value: '', ttl: 3600, priority: '10' };
const HINT: Record<RType, string> = { A: '203.0.113.25', AAAA: '2001:db8::25', CNAME: 'app.example.net', MX: 'mail.example.net', TXT: 'v=spf1 -all' };

function validate(d: Draft, others: Rec[]) {
  const e: { name?: string; value?: string; priority?: string } = {};
  const name = d.name.trim().toLowerCase();
  const value = d.value.trim();
  if (!/^(@|\*|[a-z0-9_]([a-z0-9_.-]{0,60}[a-z0-9_])?)$/.test(name)) e.name = 'استخدم @ للنطاق نفسه، أو حروفا إنجليزية وأرقاما وشرطات.';
  else if (d.type === 'CNAME' && name === '@') e.name = 'لا يوضع CNAME على النطاق الجذر.';
  else if (others.some((r) => r.name === name && (r.type === 'CNAME' || d.type === 'CNAME'))) e.name = 'سجل CNAME لا يجتمع مع سجل آخر بالاسم نفسه.';
  if (!value) e.value = 'أدخل قيمة السجل.';
  else if (d.type === 'A' && !IPV4.test(value)) e.value = 'أدخل عنوان IPv4 من نطاقات التوثيق، مثل 203.0.113.25.';
  else if (d.type === 'AAAA' && !/^2001:db8:(:|[0-9a-f]{1,4})(:[0-9a-f]{0,4}){0,6}$/i.test(value)) e.value = 'أدخل عنوان IPv6 يبدأ بـ 2001:db8';
  else if ((d.type === 'CNAME' || d.type === 'MX') && !HOST.test(value)) e.value = 'أدخل اسم مضيف تحت نطاق محجوز مثل example.net';
  else if (d.type === 'TXT' && value.length > 255) e.value = 'النص أطول من 255 خانة.';
  else if (others.some((r) => r.type === d.type && r.name === name && r.value === value)) e.value = 'هذا السجل موجود مسبقا.';
  if (d.type === 'MX' && !(/^\d{1,5}$/.test(d.priority) && Number(d.priority) <= 65535)) e.priority = 'رقم من 0 إلى 65535.';
  return e;
}
interface DnsProps extends Nav {
  domain: string;
  domains: Domain[];
  servers: Server[];
  records: Rec[];
  setRecords: Set<Rec[]>;
  ask: (a: Ask) => void;
  say: Say;
}
function Dns({ domain, domains, servers, records, setRecords, ask, say, go, href }: DnsProps) {
  const [draft, setDraft] = useState<Draft>(blank);
  const [tried, setTried] = useState(false);
  const [filter, setFilter] = useState<RType | 'all'>('all');
  const [pending, run] = usePending();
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
      say(draft.id ? 'حدث السجل' : 'أضيف السجل');
      reset();
    }, 600);
  };
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>سجلات DNS</h1>
          <p>
            منطقة <span className={s.num}>{domain}</span>
          </p>
        </div>
        <nav className={x.zones} aria-label="اختيار النطاق">
          {domains.map((d) => (
            <Link key={d.name} to={href('dns', d.name)} go={() => (reset(), go('dns', d.name))} current={d.name === domain}>
              {d.name}
            </Link>
          ))}
        </nav>
      </div>
      <form className={x.editor} onSubmit={save} noValidate>
        <h2>{draft.id ? 'تعديل سجل' : 'إضافة سجل'}</h2>
        <div className={x.editorGrid}>
          <label className={s.field}>
            <span>النوع</span>
            <select className={s.input} value={draft.type} onChange={(e) => set({ type: e.target.value as RType })}>
              {(Object.keys(HINT) as RType[]).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>الاسم</span>
            <input className={`${s.input} ${x.mono}`} dir="ltr" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="@ / www" aria-invalid={!!errors.name} />
            {errors.name && <em className={x.error}>{errors.name}</em>}
          </label>
          <label className={`${s.field} ${x.wide}`}>
            <span>القيمة</span>
            <input className={`${s.input} ${x.mono}`} dir="ltr" value={draft.value} onChange={(e) => set({ value: e.target.value })} placeholder={HINT[draft.type]} aria-invalid={!!errors.value} />
            {errors.value && <em className={x.error}>{errors.value}</em>}
          </label>
          {draft.type === 'MX' && (
            <label className={s.field}>
              <span>الأولوية</span>
              <input className={s.input} inputMode="numeric" value={draft.priority} onChange={(e) => set({ priority: e.target.value })} aria-invalid={!!errors.priority} />
              {errors.priority && <em className={x.error}>{errors.priority}</em>}
            </label>
          )}
          <label className={s.field}>
            <span>مدة التخزين TTL</span>
            <select className={s.input} value={draft.ttl} onChange={(e) => set({ ttl: Number(e.target.value) })}>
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
        <div className={s.row}>
          <button className={`${s.btnPrimary} ${x.touch}`} disabled={pending}>
            {pending ? 'يجري الحفظ...' : draft.id ? 'حفظ التعديل' : 'إضافة السجل'}
          </button>
          {(draft.id || draft.name || draft.value) && (
            <button type="button" className={`${s.btn} ${x.touch}`} onClick={reset}>
              إلغاء
            </button>
          )}
        </div>
      </form>
      <div className={x.chips} role="group" aria-label="تصفية حسب النوع">
        {(['all', 'A', 'AAAA', 'CNAME', 'MX', 'TXT'] as const).map((t) => (
          <button key={t} className={t === 'all' ? x.all : undefined} aria-pressed={filter === t} onClick={() => setFilter(t)}>
            {t === 'all' ? 'الكل' : t}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className={s.empty}>
          <p>{zone.length ? 'لا توجد سجلات من هذا النوع.' : 'لا توجد سجلات لهذا النطاق. أضف أول سجل من النموذج أعلاه.'}</p>
          {zone.length > 0 && (
            <button className={s.btn} onClick={() => setFilter('all')}>
              عرض الكل
            </button>
          )}
        </div>
      ) : (
        <ul className={x.records}>
          {shown.map((r) => (
            <li key={r.id} className={draft.id === r.id ? x.editing : ''}>
              <b>{r.type}</b>
              <code dir="ltr">
                <span>{r.name}</span>
                <span>
                  {r.priority !== undefined && `${r.priority} `}
                  {r.value}
                </span>
                <small>ttl={r.ttl}</small>
              </code>
              <button
                aria-label={`تعديل سجل ${r.type} ${r.name}`}
                onClick={() => (setDraft({ id: r.id, type: r.type, name: r.name, value: r.value, ttl: r.ttl, priority: String(r.priority ?? 10) }), setTried(false))}
              >
                <Icon name="edit" size={16} />
              </button>
              <button
                aria-label={`حذف سجل ${r.type} ${r.name}`}
                onClick={() =>
                  ask({ title: 'حذف السجل', body: `حذف سجل ${r.type} للاسم ${r.name} من ${domain}؟`, action: 'حذف', run: () => (setRecords((all) => all.filter((z) => z.id !== r.id)), reset()) })
                }
              >
                <Icon name="trash" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── domains ───────── */
const arPlural = new Intl.PluralRules('ar');
const DAYS_LEFT: Record<Intl.LDMLPluralRule, string> = {
  zero: 'يوم متبقٍ',
  one: 'يوم متبقٍ',
  two: 'يومان متبقيان',
  few: 'أيام متبقية',
  many: 'يوما متبقيا',
  other: 'يوم متبقٍ',
};
function Domains({ domains, setDomains, setInvoices, ask, say, go, href }: Nav & { domains: Domain[]; setDomains: Set<Domain[]>; setInvoices: Set<Invoice[]>; ask: (a: Ask) => void; say: Say }) {
  const sorted = [...domains].sort((a, b) => a.expires.localeCompare(b.expires));
  const renew = (d: Domain) =>
    ask({
      title: `تجديد ${d.name}`,
      body: `سنة إضافية مقابل ${money(d.price)} قبل الضريبة. تضاف فاتورة جديدة إلى صفحة الفوترة.`,
      action: 'تأكيد التجديد',
      run: () => {
        setDomains((all) => all.map((z) => (z.name === d.name ? { ...z, expires: addDays(z.expires, 365) } : z)));
        setInvoices((all) => [{ id: `INV-${uid().toUpperCase()}`, label: `تجديد النطاق ${d.name}`, date: todayIso(), amount: d.price, paid: false }, ...all]);
        say(`جدد النطاق ${d.name} لسنة`);
      },
    });
  return (
    <>
      <div className={x.head}>
        <div><h1>النطاقات</h1><p>مرتبة حسب أقرب موعد انتهاء.</p></div>
      </div>
      {sorted.length === 0 ? (
        <p className={s.empty}>لا توجد نطاقات مسجلة.</p>
      ) : (
        <ul className={x.domains}>
          {sorted.map((d) => {
            const left = daysBetween(todayIso(), d.expires);
            const urgency = left <= 30 ? (left <= 7 ? x.bad : x.warn) : x.fine;
            return (
              <li key={d.name} className={urgency}>
                <div className={x.days}>
                  <b className={s.num}>{left}</b>
                  <small>{DAYS_LEFT[arPlural.select(left)]}</small>
                </div>
                <div className={s.grow}>
                  <h2 dir="ltr">{d.name}</h2>
                  <p>
                    ينتهي في {longDate(d.expires)}
                    {left <= 30 && <strong> {left <= 7 ? 'عاجل' : 'قريب الانتهاء'}</strong>}
                  </p>
                </div>
                <label className={x.switch}>
                  <input
                    type="checkbox"
                    checked={d.auto}
                    onChange={(e) => {
                      const auto = e.target.checked;
                      setDomains((all) => all.map((z) => (z.name === d.name ? { ...z, auto } : z)));
                      say(auto ? 'فعل التجديد التلقائي' : 'أوقف التجديد التلقائي');
                    }}
                  />
                  <span aria-hidden="true" />
                  تجديد تلقائي
                </label>
                <Link className={`${s.btn} ${x.touch}`} to={href('dns', d.name)} go={() => go('dns', d.name)}>
                  السجلات
                </Link>
                <button className={`${left <= 30 ? s.btnPrimary : s.btn} ${x.touch}`} onClick={() => renew(d)}>
                  تجديد
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── billing ───────── */
function Billing({ servers, snaps, invoices, setInvoices, say }: { servers: Server[]; snaps: Snapshot[]; invoices: Invoice[]; setInvoices: Set<Invoice[]>; say: Say }) {
  const [paying, setPaying] = useState('');
  const [, run] = usePending();
  const lines = [
    ...servers.map((v) => ({ id: v.id, label: v.name, note: `${size(v.size).name}، ${region(v.region).name}${v.backups ? '، مع نسخ يومي' : ''}`, amount: monthly(v.region, v.size, v.backups) })),
    ...snaps.map((n) => ({ id: n.id, label: n.label, note: `لقطة ${n.gb} جيجابايت`, amount: n.gb * SNAP_RATE })),
  ];
  const sub = lines.reduce((a, l) => a + l.amount, 0);
  const max = Math.max(1, ...lines.map((l) => l.amount));
  const due = invoices.filter((i) => !i.paid).reduce((a, i) => a + i.amount * 1.15, 0);
  const pay = (inv: Invoice) => {
    setPaying(inv.id);
    run(() => {
      setInvoices((all) => all.map((i) => (i.id === inv.id ? { ...i, paid: true } : i)));
      setPaying('');
      say(`سجل سداد ${inv.id} تجريبيا`);
    }, 900);
  };
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الفوترة</h1>
          <p>{due > 0 ? `المستحق الآن ${sar(due, 2)} شامل الضريبة` : 'لا توجد مبالغ مستحقة.'}</p>
        </div>
      </div>
      <section className={x.panel}>
        <div className={s.spread}>
          <h2>تقدير الشهر الحالي</h2>
          <strong className={x.big}>{sar(sub * 1.15, 2)}</strong>
        </div>
        <p className={x.meta}>
          {money(Math.round(sub * 100) / 100)} قبل الضريبة، و{sar(sub * 0.15, 2)} ضريبة 15%.
        </p>
        {lines.length === 0 ? (
          <p className={s.empty}>لا توجد موارد مفوترة هذا الشهر.</p>
        ) : (
          <ul className={x.lines}>
            {lines.map((l) => (
              <li key={l.id}>
                <div>
                  <b>{l.label}</b>
                  <small>{l.note}</small>
                </div>
                <span>{money(Math.round(l.amount * 100) / 100)}</span>
                <i aria-hidden="true" style={{ transform: `scaleX(${l.amount / max})` }} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={x.panel}>
        <h2>الفواتير</h2>
        {invoices.length === 0 ? (
          <p className={s.empty}>لا توجد فواتير بعد.</p>
        ) : (
          <ul className={x.invoices}>
            {invoices.map((i) => (
              <li key={i.id}>
                <code dir="ltr">{i.id}</code>
                <div className={s.grow}>
                  <b>{i.label}</b>
                  <small>{longDate(i.date)}</small>
                </div>
                <span>{sar(i.amount * 1.15, 2)}</span>
                {i.paid ? (
                  <span className={`${x.status} ${x.on}`}>
                    <i aria-hidden="true">✓</i>مسددة
                  </span>
                ) : (
                  <button className={`${s.btnPrimary} ${x.touch}`} disabled={!!paying} onClick={() => pay(i)}>
                    {paying === i.id ? 'يجري السداد...' : 'سداد'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── app ───────── */
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Istidafa() {
  const { page, param, go, href } = useRoute('istidafa', PAGES, PAGES[0]);
  const [servers, setServers] = usePersisted<Server[]>('istidafa:servers', seedServers);
  const [snaps, setSnaps] = usePersisted<Snapshot[]>('istidafa:snapshots', seedSnaps);
  const [records, setRecords] = usePersisted<Rec[]>('istidafa:records', seedRecords);
  const [domains, setDomains] = usePersisted<Domain[]>('istidafa:domains', seedDomains);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('istidafa:invoices', seedInvoices);
  const [toast, say] = useToast();
  const [asking, setAsking] = useState<Ask | null>(null);
  const [live, setLive] = useState(() => !reducedMotion());
  const [tick, setTick] = useState(0);
  const nav: Nav = { go, href };
  useTitle(`${NAV.find((n) => n.id === page)?.label} — استضافة`);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setTick((n) => n + 1), 1600);
    return () => clearInterval(t);
  }, [live]);

  const busy = servers.some((v) => v.status === 'provisioning' || v.status === 'rebooting');
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setServers((all) => all.map((v) => (v.status === 'provisioning' || v.status === 'rebooting' ? { ...v, status: 'running' } : v))), 4000);
    return () => clearTimeout(t);
  }, [busy, setServers]);

  const server = servers.find((v) => v.id === param);
  const zoneName = param || domains[0]?.name || '';
  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <i aria-hidden="true">&gt;_</i>
          استضافة
        </span>
        <nav className={x.nav} aria-label="أقسام لوحة التحكم">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <button className={x.live} aria-pressed={live} onClick={() => setLive(!live)}>
          <Icon name={live ? 'pause' : 'play'} size={13} />
          {live ? 'إيقاف المحاكاة' : 'تشغيل المحاكاة'}
        </button>
      </header>
      <main className={x.main} key={page + param}>
        {page === 'servers' &&
          (!param ? (
            <Servers servers={servers} tick={tick} {...nav} />
          ) : server ? (
            <Detail server={server} tick={tick} snaps={snaps} setSnaps={setSnaps} setServers={setServers} ask={setAsking} say={say} {...nav} />
          ) : (
            <Missing text="هذا الخادم غير موجود أو حذف." to={href('servers')} go={() => go('servers')} back="العودة إلى الخوادم" />
          ))}
        {page === 'create' && <Create servers={servers} setServers={setServers} say={say} go={go} />}
        {page === 'dns' &&
          (domains.some((d) => d.name === zoneName) ? (
            <Dns key={zoneName} domain={zoneName} domains={domains} servers={servers} records={records} setRecords={setRecords} ask={setAsking} say={say} {...nav} />
          ) : (
            <Missing text="لا توجد منطقة DNS بهذا الاسم." to={href('domains')} go={() => go('domains')} back="العودة إلى النطاقات" />
          ))}
        {page === 'domains' && <Domains domains={domains} setDomains={setDomains} setInvoices={setInvoices} ask={setAsking} say={say} {...nav} />}
        {page === 'billing' && <Billing servers={servers} snaps={snaps} invoices={invoices} setInvoices={setInvoices} say={say} />}
      </main>
      {asking && (
        <Dialog title={asking.title} onClose={() => setAsking(null)}>
          <p className={x.ask}>{asking.body}</p>
          <div className={s.row}>
            <button className={`${s.btn} ${x.touch}`} onClick={() => setAsking(null)}>
              تراجع
            </button>
            <button className={`${s.btnPrimary} ${x.touch}`} onClick={() => (asking.run(), setAsking(null))}>
              {asking.action}
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
