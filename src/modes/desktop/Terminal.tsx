import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type MutableRefObject, type SetStateAction } from 'react';
import { contactLinks, profile } from '../../data/profile';
import { findProject, projects } from '../../data/projects';
import { categoryLabels, skills } from '../../data/skills';
import { toggleTheme, useStore } from '../../store/useStore';
import styles from './desktop.module.css';

export interface Line {
  t: 'in' | 'out' | 'err' | 'fetch';
  s: string;
}

export interface TerminalApi {
  lines: Line[];
  setLines: Dispatch<SetStateAction<Line[]>>;
  history: MutableRefObject<string[]>;
  /** type a `fetch` greeting when the terminal is first shown empty */
  greet: boolean;
  onGreeted: () => void;
  /** show the quick-command chip row (mobile) */
  chips: boolean;
}

export const PROMPT = 'abdulhadi@damascus:~$';
const COMMANDS = ['help', 'whoami', 'projects', 'open', 'skills', 'contact', 'theme', 'clear', 'fetch'];
const OPEN_EXTRA = ['about', 'skills', 'terminal', 'contact'];
const CHIPS = ['help', 'projects', 'fetch', 'contact'];

const STAR = [
  '      /\\      ',
  '  ___/  \\___  ',
  '  \\        /  ',
  '  /        \\  ',
  '  \\___  ___/  ',
  '      \\/      ',
];

function out(...s: string[]): Line[] {
  return s.map((x) => ({ t: 'out', s: x }));
}

function run(raw: string, openApp: (key: string) => void): Line[] | 'clear' {
  const [cmd, ...rest] = raw.trim().split(/\s+/);
  const arg = rest.join(' ').toLowerCase();
  switch (cmd.toLowerCase()) {
    case 'help':
      return out(
        'الأوامر المتاحة:',
        '  help          عرض هذه القائمة',
        '  whoami        من أنا',
        '  projects      قائمة المشاريع ومعرّفاتها',
        '  open ID       فتح نافذة مشروع (أو about / skills / contact)',
        '  skills        المهارات حسب المجال',
        '  contact       روابط التواصل',
        '  theme         تبديل الثيم',
        '  fetch         ملخص سريع',
        '  clear         مسح الشاشة',
      );
    case 'whoami':
      return out(profile.name, `${profile.role} — ${profile.location}`, profile.tagline);
    case 'projects':
      return out(...projects.map((p) => `  ${p.id.padEnd(12)} ${p.name} · ${p.category}`), '', 'اكتب: open ID لفتح مشروع.');
    case 'open': {
      if (!arg) return [{ t: 'err', s: 'الاستخدام: open ID' }];
      if (OPEN_EXTRA.includes(arg)) {
        openApp(arg);
        return out(`جارٍ فتح ${arg}…`);
      }
      const p = findProject(arg);
      if (!p || !projects.some((x) => x.id === p.id)) return [{ t: 'err', s: `لا يوجد مشروع بالمعرّف «${arg}». جرّب: projects` }];
      openApp(`p:${p.id}`);
      return out(`جارٍ فتح ${p.name}…`);
    }
    case 'skills': {
      const lines: string[] = [];
      for (const [c, label] of Object.entries(categoryLabels)) {
        const names = skills.filter((s) => s.category === c).map((s) => s.name);
        if (names.length) lines.push(`${label}: ${names.join('، ')}`);
      }
      return out(...lines);
    }
    case 'contact':
      return out(...contactLinks.map((l) => `${l.label}: ${l.value}`));
    case 'theme': {
      toggleTheme();
      return out(`تم التبديل إلى الثيم ${useStore.getState().theme === 'dark' ? 'الداكن' : 'الفاتح'}.`);
    }
    case 'clear':
      return 'clear';
    case 'fetch':
      return [{ t: 'fetch', s: '' }];
    default:
      return [{ t: 'err', s: `أمر غير معروف: ${cmd}. اكتب help للمساعدة.` }];
  }
}

function FetchBlock() {
  const colors = Array.from(new Set(projects.flatMap((p) => p.colors))).slice(0, 8);
  const rows: [string, string][] = [
    ['الدور', profile.role],
    ['الموقع', profile.location],
    ['المشاريع', String(projects.length)],
    ['المهارات', String(skills.length)],
    ['المجالات', String(Object.keys(categoryLabels).length)],
  ];
  return (
    <div className={styles.fetch}>
      <pre dir="ltr" aria-hidden="true">
        {STAR.join('\n')}
      </pre>
      <div>
        <strong>{profile.name}</strong>
        <div className={styles.fetchRule} />
        {rows.map(([k, v]) => (
          <div key={k}>
            <span className={styles.fetchKey}>{k}</span> {v}
          </div>
        ))}
        <div className={styles.swatches} aria-hidden="true">
          {colors.map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function Terminal({ api, onOpen }: { api: TerminalApi; onOpen: (key: string) => void }) {
  const { lines, setLines, history, greet, onGreeted, chips } = api;
  const calm = useStore((s) => s.reducedMotion || s.reduceEffects);
  const [value, setValue] = useState('');
  const [typing, setTyping] = useState<string | null>(null);
  const cursor = useRef(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const greeted = useRef(false);

  const exec = (raw: string) => {
    const text = raw.trim();
    if (!text) {
      setLines((l) => [...l, { t: 'in', s: '' }]);
      return;
    }
    history.current.push(text);
    cursor.current = -1;
    const res = run(text, onOpen);
    setLines((l) => (res === 'clear' ? [] : [...l, { t: 'in', s: text }, ...res]));
  };

  // typed greeting on first visit
  useEffect(() => {
    if (!greet || lines.length || greeted.current) return;
    greeted.current = true;
    const word = 'fetch';
    let completed = false;
    const finish = () => {
      completed = true;
      setTyping(null);
      setLines([{ t: 'in', s: word }, { t: 'fetch', s: '' }]);
      onGreeted();
    };
    if (calm) {
      finish();
      return;
    }
    let i = 0;
    let done: number | undefined;
    setTyping('');
    const id = window.setInterval(() => {
      i += 1;
      if (i > word.length) {
        window.clearInterval(id);
        done = window.setTimeout(finish, 260);
      } else setTyping(word.slice(0, i));
    }, 130);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(done);
      // Interrupted before finishing (StrictMode's dev remount, or a fast close): let the next mount
      // greet again — otherwise `typing` stays '' and the input never renders.
      if (!completed) {
        greeted.current = false;
        setTyping(null);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, typing]);

  const complete = () => {
    const parts = value.split(/\s+/);
    let pool: string[];
    let prefix: string;
    if (parts.length <= 1) {
      pool = COMMANDS;
      prefix = parts[0] ?? '';
    } else if (parts[0].toLowerCase() === 'open' && parts.length === 2) {
      pool = [...projects.map((p) => p.id), ...OPEN_EXTRA];
      prefix = parts[1];
    } else return;
    const m = pool.filter((c) => c.startsWith(prefix.toLowerCase()));
    if (!m.length) return;
    let common = m[0];
    for (const x of m) while (!x.startsWith(common)) common = common.slice(0, -1);
    if (m.length > 1 && common.length === prefix.length) {
      setLines((l) => [...l, { t: 'in', s: value }, { t: 'out', s: m.join('   ') }]);
      return;
    }
    setValue(parts.length <= 1 ? (m.length === 1 ? `${common} ` : common) : `${parts[0]} ${common}`);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      exec(value);
      setValue('');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const h = history.current;
      if (!h.length) return;
      cursor.current = cursor.current < 0 ? h.length - 1 : Math.max(0, cursor.current - 1);
      setValue(h[cursor.current]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const h = history.current;
      if (cursor.current < 0) return;
      cursor.current += 1;
      if (cursor.current >= h.length) {
        cursor.current = -1;
        setValue('');
      } else setValue(h[cursor.current]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      complete();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setValue('');
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  return (
    <div className={styles.term} onClick={() => !window.getSelection()?.toString() && inputRef.current?.focus()}>
      <div className={styles.termBody} ref={bodyRef} role="log" aria-live="polite">
        {!lines.length && typing === null && <div className={styles.termHint}>اكتب help لعرض الأوامر.</div>}
        {lines.map((l, i) =>
          l.t === 'fetch' ? (
            <FetchBlock key={i} />
          ) : l.t === 'in' ? (
            <div key={i} className={styles.termIn}>
              <span className={styles.prompt} dir="ltr">
                {PROMPT}
              </span>{' '}
              <span dir="ltr">{l.s}</span>
            </div>
          ) : (
            <div key={i} dir="auto" className={l.t === 'err' ? styles.termErr : styles.termOut}>
              {l.s}
            </div>
          ),
        )}
        {typing !== null && (
          <div className={styles.termIn}>
            <span className={styles.prompt} dir="ltr">
              {PROMPT}
            </span>{' '}
            <span dir="ltr">{typing}</span>
            <span className={styles.caret} aria-hidden="true" />
          </div>
        )}
        {typing === null && (
          <label className={styles.termIn}>
            <span className={styles.prompt} dir="ltr">
              {PROMPT}
            </span>{' '}
            <input
              ref={inputRef}
              className={styles.termInput}
              dir="ltr"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={onKey}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="أدخل أمراً"
            />
          </label>
        )}
      </div>
      {chips && (
        <div className={styles.chips}>
          {CHIPS.map((c) => (
            <button
              key={c}
              dir="ltr"
              onClick={() => {
                exec(c);
              }}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
