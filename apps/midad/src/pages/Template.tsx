import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { toPlain } from '../api/blocks';
import { api } from '../api/services';
import type { StreamHandle, Template, TemplateField } from '../api/types';
import { GenControls } from '../components/chat/GenControls';
import { Rich } from '../components/chat/Rich';
import { classify, LimitNotice, useCopy, type Problem } from '../components/chat/util';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState, Field, SelectField, Skeleton, ui } from '../components/ui';
import { chatRun } from '../state/chat';
import { prefs } from '../state/prefs';
import { profile } from '../state/profile';
import c from '../components/chat/chat.module.css';
import s from './templates.module.css';

type Values = Record<string, string>;
/** fields that mean "about me"; in other templates the same key can mean a product or a target employer */
const mine = (id: string): Values => {
  const p = profile.get();
  return {
    sender: p.name,
    ...(['bio-short', 'cv', 'cover-letter', 'resignation'].includes(id) ? { name: p.name } : {}),
    ...(['bio-short', 'cv', 'resignation'].includes(id) ? { job: p.job } : {}),
    ...(id === 'resignation' ? { company: p.company } : {}),
    contact: p.mobile,
  };
};
const initial = (tpl: Template): Values => {
  const me = mine(tpl.id);
  return Object.fromEntries(tpl.fields.map((f) => [f.key, me[f.key] || (f.default ?? '')]));
};

function TextArea({ f, label, value, error, onChange }: { f: TemplateField; label: string; value: string; error?: string; onChange: (v: string) => void }) {
  const { t, l } = useI18n();
  const id = useId();
  const max = f.max ?? 2000;
  return (
    <label className={`${ui.field} ${error ? ui.fieldError : ''}`} htmlFor={id}>
      <span className={ui.fieldLabel}>{label}</span>
      <textarea
        id={id}
        name={f.key}
        className={`${ui.textarea} ${s.ta}`}
        value={value}
        rows={4}
        placeholder={f.placeholder ? l(f.placeholder) : undefined}
        aria-invalid={!!error || undefined}
        aria-required={f.required || undefined}
        aria-describedby={`${id}m`}
        onChange={(e) => onChange(e.target.value)}
      />
      <span id={`${id}m`} className={s.taMeta}>
        <span className={error ? ui.fieldMsgError : ui.fieldMsg}>{error}</span>
        <span className={`${value.length > max ? ui.fieldMsgError : ui.fieldMsg} num`}>{t('chat.counter', { n: value.length, max })}</span>
      </span>
    </label>
  );
}

function Form({ tpl, values, errors, set, onSubmit, running, problem, retry }: { tpl: Template; values: Values; errors: Values; set: (k: string, v: string) => void; onSubmit: (e: FormEvent) => void; running: boolean; problem: Problem | null; retry: () => void }) {
  const { t, l } = useI18n();
  const p = prefs.use();
  const err = (k: string, f: TemplateField) => (errors[k] ? t(`err.${errors[k]}`, { max: f.max ?? 300 }) : undefined);
  return (
    <form className={s.form} onSubmit={onSubmit} noValidate aria-label={t('tpl.form')}>
      <h2>{t('tpl.form')}</h2>
      <p className={s.reqNote}>{t('tpl.requiredNote')}</p>
      {Object.keys(errors).length > 0 && (
        <p className={s.formErr} role="alert">
          <Icon name="alert" size={18} /> {t('tpl.fixErrors')}
        </p>
      )}
      {tpl.fields.map((f) => {
        const label = l(f.label) + (f.required ? ' *' : '');
        if (f.type === 'textarea') return <TextArea key={f.key} f={f} label={label} value={values[f.key] ?? ''} error={err(f.key, f)} onChange={(v) => set(f.key, v)} />;
        if (f.type === 'select')
          return (
            <SelectField key={f.key} label={label} name={f.key} value={values[f.key] ?? ''} error={err(f.key, f)} aria-required={f.required || undefined} aria-invalid={!!errors[f.key] || undefined} onChange={(e) => set(f.key, e.target.value)}>
              {!f.required && <option value="">—</option>}
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {l(o.label)}
                </option>
              ))}
            </SelectField>
          );
        return (
          <Field
            key={f.key}
            label={label}
            name={f.key}
            type={f.type === 'number' ? 'number' : 'text'}
            inputMode={f.type === 'number' ? 'numeric' : undefined}
            value={values[f.key] ?? ''}
            maxLength={f.type === 'number' ? undefined : (f.max ?? 300)}
            placeholder={f.placeholder ? l(f.placeholder) : undefined}
            aria-required={f.required || undefined}
            error={err(f.key, f)}
            onChange={(e) => set(f.key, e.target.value)}
          />
        );
      })}
      <details className={s.style}>
        <summary>
          <Icon name="sliders" size={18} /> {t('tpl.style')}: {t(`tone.${p.tone}`)} · {t(`length.${p.length}`)} · {t(`dialect.${p.dialect}`)}
        </summary>
        <GenControls idPrefix="tpl" />
      </details>
      {problem && <LimitNotice problem={problem} onRetry={retry} />}
      <Button type="submit" size="lg" block loading={running} disabled={problem?.kind === 'quota' || problem?.kind === 'guest'}>
        {t('templates.run')}
      </Button>
    </form>
  );
}

function Result({ tpl, handle, onAgain }: { tpl: Template; handle: StreamHandle | null; onAgain: () => void }) {
  const { t, l } = useI18n();
  const run = chatRun.use();
  const { copied, copy } = useCopy();
  const [saving, setSaving] = useState(false);
  const text = run.text;
  const started = !!handle;
  const streaming = started && (run.status === 'streaming' || run.status === 'idle');
  const finished = started && (run.status === 'done' || run.status === 'stopped');

  const save = async () => {
    setSaving(true);
    try {
      const d = await api.docs.create({ title: l(tpl.name), content: text });
      toast(t('tpl.saved'), { action: { label: t('tpl.open'), run: () => navigate(`/docs/${d.id}`) } });
    } catch {
      toast(t('error.title'), { tone: 'err' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={s.result} aria-labelledby="tpl-result-h" aria-busy={streaming || undefined}>
      <header>
        <h2 id="tpl-result-h">{t('tpl.result')}</h2>
        {streaming && (
          <Button variant="outline" size="sm" onClick={() => chatRun.stop()}>
            <Icon name="stop" size={16} /> {t('chat.stop')}
          </Button>
        )}
      </header>
      <div className={s.resultBody}>
        {!started && <p className={s.placeholder}>{t('tpl.resultEmpty')}</p>}
        {streaming && !text && (
          <p className={c.thinking}>
            <span className={c.dots} aria-hidden="true" /> {t('tpl.writing')}
          </p>
        )}
        {text && <Rich md={text} live={streaming} />}
        {run.status === 'stopped' && <p className={c.note}>{t('chat.stopped')}</p>}
        {run.status === 'interrupted' && (
          <div className={`${c.note} ${c.noteWarn}`} role="alert">
            <Icon name="cloud-off" size={18} />
            <span>{t('chat.interrupted')}</span>
            <button type="button" className={c.btnSolid} onClick={() => void chatRun.resume()}>
              <Icon name="play" size={16} /> {t('chat.resume')}
            </button>
          </div>
        )}
        {run.status === 'error' && handle && (
          <div className={`${c.note} ${c.noteWarn}`} role="alert">
            <Icon name="alert" size={18} />
            <span>{t('chat.errored')}</span>
            <button type="button" className={c.btnSolid} onClick={() => void chatRun.start(handle)}>
              <Icon name="refresh" size={16} /> {t('chat.retryStream')}
            </button>
          </div>
        )}
        {finished && handle?.refused && <p className={c.note}>{t('tpl.refused')}</p>}
      </div>
      {finished && !handle?.refused && text && (
        <div className={s.resultBtns}>
          <Button size="sm" onClick={() => copy(toPlain(text))}>
            <Icon name={copied ? 'check' : 'copy'} size={16} /> {t('tpl.copy')}
          </Button>
          <a className="share-link" href={`https://wa.me/?text=${encodeURIComponent(toPlain(text))}`} target="_blank" rel="noopener noreferrer">
            {t('tpl.whatsapp')}
          </a>
          <a className="share-link" href={`mailto:?subject=${encodeURIComponent(text.match(/الموضوع:\**\s*(.+)/)?.[1].replace(/\*/g, '') ?? l(tpl.name))}&body=${encodeURIComponent(toPlain(text))}`}>
            {t('tpl.mail')}
          </a>
          <Button variant="outline" size="sm" onClick={() => navigate(`/chat/${handle!.conversationId}`)}>
            <Icon name="chat" size={16} /> {t('tpl.openChat')}
          </Button>
          <Button variant="outline" size="sm" loading={saving} onClick={save}>
            <Icon name="file" size={16} /> {t('tpl.saveDoc')}
          </Button>
          <Button variant="quiet" size="sm" onClick={onAgain}>
            <Icon name="refresh" size={16} /> {t('tpl.again')}
          </Button>
        </div>
      )}
      <div className="sr-only" role="status" aria-live="polite">
        {streaming ? t('tpl.writing') : finished ? t('tpl.done') : ''}
      </div>
    </section>
  );
}

/** #/templates/:id — a typed form that validates, then streams the result into a panel beside it. */
export default function TemplatePage({ params }: { params: { id: string } }) {
  const { t, l } = useI18n();
  const q = useQuery(`tpl:${params.id}`, () => api.templates.get(params.id), { staleMs: 600_000 });
  const tpl = q.data;
  usePageMeta(tpl ? l(tpl.name) : t('nav.templates'), t('app.name'));
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Values>({});
  const [handle, setHandle] = useState<StreamHandle | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [running, setRunning] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tpl) setValues(initial(tpl));
  }, [tpl]);
  useEffect(() => () => chatRun.reset(), []);

  const launch = async (start: () => Promise<StreamHandle>) => {
    setProblem(null);
    setRunning(true);
    try {
      const h = await start();
      setHandle(h);
      void chatRun.start(h);
      // on phones the result sits below the form
      if (matchMedia('(max-width: 899px)').matches) resultRef.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } catch (e) {
      const p = classify(e);
      if (p.kind === 'fields') {
        setErrors(p.details);
        focusFirst();
      } else setProblem(p);
    } finally {
      setRunning(false);
    }
  };
  const focusFirst = () => requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!tpl) return;
    const bad: Values = {};
    for (const f of tpl.fields) {
      const v = values[f.key] ?? '';
      if (f.required && !v.trim()) bad[f.key] = 'REQUIRED';
      else if (v.length > (f.max ?? 300)) bad[f.key] = 'TOO_LONG';
      else if (f.type === 'select' && v && !f.options?.some((o) => o.value === v)) bad[f.key] = 'INVALID';
    }
    setErrors(bad);
    if (Object.keys(bad).length) return focusFirst();
    void launch(() => api.templates.run(tpl.id, values, { settings: prefs.get() }));
  };
  const again = () => {
    if (handle) void launch(() => api.chat.regenerate(handle.message.id));
  };

  if (q.status === 'error' && q.error?.status === 404)
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState title={t('tpl.notFound')} action={<Button onClick={() => navigate('/templates')}>{t('tpl.back')}</Button>} />
      </div>
    );
  if (q.status === 'error')
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <ErrorState error={q.error} onRetry={q.refetch} />
      </div>
    );

  return (
    <div className={`container ${s.page}`}>
      <Link to="/templates" className={s.back}>
        <Icon name="arrow-start" size={18} /> {t('tpl.back')}
      </Link>
      {!tpl ? (
        <div className={s.detail} aria-hidden="true">
          <Skeleton h={420} r={0} />
          <Skeleton h={420} r={0} />
        </div>
      ) : (
        <>
          <header className={s.head}>
            <h1>{l(tpl.name)}</h1>
            <p>{l(tpl.description)}</p>
          </header>
          <div className={s.detail}>
            <div ref={form}>
              <Form tpl={tpl} values={values} errors={errors} set={(k, v) => (setValues((x) => ({ ...x, [k]: v })), setErrors(({ [k]: _drop, ...r }) => r))} onSubmit={submit} running={running} problem={problem} retry={() => void launch(() => api.templates.run(tpl.id, values, { settings: prefs.get() }))} />
            </div>
            <div ref={resultRef} className={s.resultCol}>
              <Result tpl={tpl} handle={handle} onAgain={again} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
