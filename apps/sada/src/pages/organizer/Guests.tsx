import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { downloadCsv } from '../../lib/files';
import p from '../pages.module.css';
import './guests.css';

interface Guest {
  id: string;
  name: string;
  phone: string;
  count: number;
  arrived: boolean;
}

const KEY = 'sada-guests';

function load(): Guest[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as Guest[]) : [];
  } catch {
    return [];
  }
}

/** Arabic-Indic digits typed on an Arabic keyboard read as Latin ones */
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/** one guest per line: name, phone, count (comma, Arabic comma or tab; phone and count are optional) */
function parse(text: string): Guest[] {
  return text.split('\n').flatMap((line) => {
    const [name = '', phone = '', count = ''] = line.split(/[,،\t]/).map((x) => x.trim());
    if (!name) return [];
    const n = parseInt(latin(count), 10);
    return [{ id: crypto.randomUUID(), name, phone: latin(phone), count: n > 0 ? n : 1, arrived: false }];
  });
}

/** The organizer's own door list, kept in this browser. Counters are in people, not rows. */
export default function Guests() {
  const { t } = useI18n();
  const [list, setList] = useState(load);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [err, setErr] = useState(false);
  const [removed, setRemoved] = useState<{ guest: Guest; at: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage blocked or full: the list lasts for this visit */
    }
  }, [list]);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const next = parse(text);
    setErr(!next.length);
    if (!next.length) return;
    setList((old) => [...old, ...next]);
    setText('');
  };
  const remove = (guest: Guest) => {
    setRemoved({ guest, at: list.indexOf(guest) });
    setList((old) => old.filter((g) => g.id !== guest.id));
  };
  const undo = () => {
    if (!removed) return;
    setList((old) => [...old.slice(0, removed.at), removed.guest, ...old.slice(removed.at)]);
    setRemoved(null);
  };
  const people = (rows: Guest[]) => rows.reduce((a, g) => a + g.count, 0);
  const needle = latin(q.trim());
  const shown = list.filter((g) => g.name.includes(needle) || g.phone.includes(needle));

  return (
    <div className={`${p.stack} guests`}>
      <div className={p.head}>
        <h1>{t('guests.title')}</h1>
        <p role="status">{t('guests.arrived', { n: people(list.filter((g) => g.arrived)), total: people(list) })}</p>
      </div>

      <form className="guests-add" onSubmit={add}>
        <label htmlFor="guests-paste">{t('guests.paste')}</label>
        <textarea id="guests-paste" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('guests.hint')} aria-invalid={err} />
        {err && (
          <p className={p.formError} role="alert">
            {t('guests.bad')}
          </p>
        )}
        <Button type="submit" disabled={!text.trim()}>
          {t('guests.add')}
        </Button>
      </form>

      {removed && (
        <p className="guests-undo" role="status">
          {t('guests.deleted', { name: removed.guest.name })}
          <Button variant="quiet" size="sm" onClick={undo}>
            {t('guests.undo')}
          </Button>
        </p>
      )}

      {list.length === 0 ? (
        <p className={p.muted}>{t('guests.empty')}</p>
      ) : (
        <>
          <div className="guests-tools">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('guests.search')} aria-label={t('guests.search')} />
            <Button variant="outline" size="sm" onClick={() => downloadCsv('guests.csv', [[t('guests.name'), t('guests.phone'), t('guests.count'), t('guests.status')], ...list.map((g) => [g.name, g.phone, g.count, g.arrived ? t('guests.in') : ''])])}>
              {t('org.export')}
            </Button>
          </div>
          {shown.length === 0 && <p className={p.muted}>{t('guests.none')}</p>}
          <ul className="guests-list">
            {shown.map((g) => (
              <li key={g.id} className={g.arrived ? 'guest is-in' : 'guest'}>
                <span className="guest-name">
                  <b>{g.name}</b>
                  <small>
                    <bdi className="num">{g.phone}</bdi> · <span className="num">{g.count}</span>
                  </small>
                </span>
                <Button variant={g.arrived ? 'quiet' : 'primary'} size="sm" onClick={() => setList((old) => old.map((x) => (x.id === g.id ? { ...x, arrived: !x.arrived } : x)))}>
                  {t(g.arrived ? 'guests.undoIn' : 'guests.in')}
                </Button>
                <Button variant="quiet" size="sm" onClick={() => remove(g)} aria-label={`${t('guests.delete')} ${g.name}`}>
                  {t('guests.delete')}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
