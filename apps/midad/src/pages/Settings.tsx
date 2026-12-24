import { useI18n } from '@pf/core/react/i18n';
import { Link, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useTheme } from '@pf/core/react/theme';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import { DIALECTS, LENGTHS, TONES, type Conversation, type UserSettings } from '../api/types';
import { download, errText } from '../components/docs/lib';
import { Icon } from '../components/Icon';
import { Button, Dialog, Field } from '../components/ui';
import { prefs } from '../state/prefs';
import { profile, type Profile } from '../state/profile';
import { session, useUser } from '../state/session';
import s from './Settings.module.css';

type ThemeMode = UserSettings['theme'];
const THEME_KEY = 'midad-theme';
const THEME_COLOR = { light: '#F6F1E6', dark: '#171512' };

function Seg<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <fieldset className={s.seg}>
      <legend>{label}</legend>
      <div>
        {options.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={label} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

async function allConversations(archived: boolean): Promise<Conversation[]> {
  const first = await api.conversations.list({ archived, page: 1, limit: 100 });
  const out = [...first.items];
  for (let p = 2; p <= first.pages; p++) out.push(...(await api.conversations.list({ archived, page: p, limit: 100 })).items);
  return out;
}

export default function Settings(_props: { params: Record<string, string> }) {
  const { t, lang, setLang } = useI18n();
  usePageMeta(t('settings.title'), t('app.name'));
  const user = useUser();
  const gen = prefs.use();
  const { setTheme } = useTheme(THEME_KEY, THEME_COLOR);
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  });
  const [confirm, setConfirm] = useState<'chats' | 'all' | null>(null);
  const [me, setMe] = useState<Profile>(() => profile.get());
  const [busy, setBusy] = useState<'clear' | 'export' | null>(null);

  /** signed-in users keep the account copy and this browser in step */
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api.settings
      .get()
      .then((r) => alive && prefs.set({ tone: r.tone, length: r.length, dialect: r.dialect }))
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const sync = (patch: Partial<UserSettings>) => {
    if (!user) return;
    api.settings.update(patch).then(
      () => toast(t('settings.saved')),
      (e) => toast(errText(t, e, lang), { tone: 'err' }),
    );
  };
  const guestNote = () => !user && toast(t('settings.savedLocal'), { tone: 'info' });

  function pickTheme(m: ThemeMode) {
    setMode(m);
    if (m === 'system') {
      setTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      try {
        localStorage.removeItem(THEME_KEY);
      } catch {
        /* ignore */
      }
    } else setTheme(m);
    sync({ theme: m });
    guestNote();
  }

  async function clearAll() {
    setBusy('clear');
    try {
      const list = [...(await allConversations(false)), ...(await allConversations(true))];
      for (const c of list) await api.conversations.remove(c.id);
      if (confirm === 'all' && user) for (const d of await api.docs.list()) await api.docs.remove(d.id);
      toast(confirm === 'all' ? t('settings.emptied') : t('settings.cleared', { n: list.length }));
      setConfirm(null);
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  }

  async function exportAll() {
    setBusy('export');
    try {
      const list = [...(await allConversations(false)), ...(await allConversations(true))];
      const conversations = await Promise.all(list.map((c) => api.conversations.get(c.id)));
      const docs = user ? await Promise.all((await api.docs.list()).map((d) => api.docs.get(d.id))) : [];
      const json = JSON.stringify({ exportedAt: new Date().toISOString(), app: 'midad', user: user ? { name: user.name, plan: user.plan } : null, preferences: gen, conversations, documents: docs }, null, 2);
      download(`midad-export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8', json);
      toast(t('settings.exported'));
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="container">
      <header className={s.head}>
        <h1>{t('settings.title')}</h1>
      </header>
      <div className={s.stack}>
        <section className={`${s.card} profile-card`} aria-labelledby="s-me">
          <h2 id="s-me">{t('me.title')}</h2>
          <p className={s.sub}>{t('me.note')}</p>
          <form
            className="profile-form"
            onSubmit={(e) => {
              e.preventDefault();
              profile.set(me);
              toast(t('settings.saved'));
            }}
          >
            {(['name', 'job', 'company', 'mobile'] as const).map((k) => (
              <Field key={k} label={t(`me.${k}`)} name={k} type={k === 'mobile' ? 'tel' : 'text'} maxLength={120} value={me[k]} onChange={(e) => setMe((x) => ({ ...x, [k]: e.target.value }))} />
            ))}
            <Button type="submit">{t('me.save')}</Button>
          </form>
        </section>

        <section className={s.card} aria-labelledby="s-look">
          <h2 id="s-look">{t('settings.appearance')}</h2>
          <Seg
            label={t('settings.language')}
            value={lang}
            options={[
              ['ar', 'العربية'],
              ['en', 'English'],
            ]}
            onChange={(v) => {
              setLang(v);
              sync({ language: v });
              guestNote();
            }}
          />
          <Seg
            label={t('settings.theme')}
            value={mode}
            options={[
              ['light', t('settings.theme.light')],
              ['dark', t('settings.theme.dark')],
              ['system', t('settings.theme.system')],
            ]}
            onChange={pickTheme}
          />
        </section>

        <section className={s.card} aria-labelledby="s-gen">
          <h2 id="s-gen">{t('settings.defaults')}</h2>
          <Seg
            label={t('tone.label')}
            value={gen.tone}
            options={TONES.map((k) => [k, t(`tone.${k}`)])}
            onChange={(v) => (prefs.set({ tone: v }), sync({ tone: v }), guestNote())}
          />
          <Seg
            label={t('length.label')}
            value={gen.length}
            options={LENGTHS.map((k) => [k, t(`length.${k}`)])}
            onChange={(v) => (prefs.set({ length: v }), sync({ length: v }), guestNote())}
          />
          <Seg
            label={t('dialect.label')}
            value={gen.dialect}
            options={DIALECTS.map((k) => [k, t(`dialect.${k}`)])}
            onChange={(v) => (prefs.set({ dialect: v }), sync({ dialect: v }), guestNote())}
          />
        </section>

        <section className={s.card} aria-labelledby="s-acc">
          <h2 id="s-acc">{t('nav.account')}</h2>
          {user ? (
            <div className={s.row}>
              <p>
                <b dir="auto">{user.name}</b>
                <small>{t(`usage.plan.${user.plan}`)}</small>
              </p>
              <Button variant="ghost" size="sm" onClick={() => void session.logout().then(() => toast(t('settings.signedOut')))}>
                {t('login.logout')}
              </Button>
            </div>
          ) : (
            <div className={s.row}>
              <p>{t('settings.guestNote')}</p>
              <Link to="/login?next=%2Fsettings" className={s.cta}>
                {t('nav.login')}
              </Link>
            </div>
          )}
        </section>

        <section className={s.card} aria-labelledby="s-data">
          <h2 id="s-data">{t('settings.data')}</h2>
          <div className={s.row}>
            <p>
              <b>{t('settings.export')}</b>
              <small>{t('settings.exportNote')}</small>
            </p>
            <Button variant="outline" size="sm" loading={busy === 'export'} onClick={() => void exportAll()}>
              <Icon name="download" size={16} /> {t('settings.exportBtn')}
            </Button>
          </div>
          <div className={s.row}>
            <p>
              <b>{t('settings.clear')}</b>
              <small>{t('settings.clearNote')}</small>
            </p>
            <Button variant="danger" size="sm" onClick={() => setConfirm('chats')}>
              <Icon name="trash" size={16} /> {t('settings.clearBtn')}
            </Button>
          </div>
          {user && (
            <div className={s.row}>
              <p>
                <b>{t('settings.empty')}</b>
                <small>{t('settings.emptyNote')}</small>
              </p>
              <Button variant="danger" size="sm" onClick={() => setConfirm('all')}>
                <Icon name="trash" size={16} /> {t('settings.emptyBtn')}
              </Button>
            </div>
          )}
        </section>

        <section className={s.card} aria-labelledby="s-about">
          <h2 id="s-about">{t('settings.about')}</h2>
          <p>{t('footer.about')}</p>
          <ul className={s.notes}>
            <li>{t('settings.note2')}</li>
            <li>{t('settings.note3')}</li>
          </ul>
        </section>
      </div>

      <Dialog open={!!confirm} onClose={() => busy !== 'clear' && setConfirm(null)} title={t(confirm === 'all' ? 'settings.empty' : 'settings.clear')}>
        <div className={s.confirm}>
          <p>{t(confirm === 'all' ? 'settings.emptyAsk' : 'settings.clearAsk')}</p>
          <div className={s.confirmRow}>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy === 'clear'}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={busy === 'clear'} onClick={() => void clearAll()}>
              <Icon name="trash" size={18} /> {t(confirm === 'all' ? 'settings.emptyBtn' : 'settings.clearBtn')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
