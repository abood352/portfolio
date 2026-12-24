import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { useMemo } from 'react';
import { api } from '../api/services';
import { TEMPLATE_CATEGORIES } from '../api/types';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, Skeleton } from '../components/ui';
import s from './templates.module.css';

/** #/templates — the library: category filters, search and grouped rows. Filtering happens in the browser (17 templates). */
export default function Templates() {
  const { t, l } = useI18n();
  usePageMeta(t('templates.title'), t('app.name'));
  const { query } = useLocation();
  const cat = query.get('cat') ?? '';
  const term = query.get('q') ?? '';
  const list = useQuery('tpl:all', () => api.templates.list(), { staleMs: 600_000 });

  const shown = useMemo(() => {
    const k = term.trim().toLowerCase();
    return (list.data ?? []).filter((x) => (!cat || x.category === cat) && (!k || `${x.name.ar} ${x.name.en} ${x.description.ar} ${x.description.en}`.toLowerCase().includes(k)));
  }, [list.data, cat, term]);

  return (
    <div className={`container ${s.page}`}>
      <header className={s.head}>
        <h1>{t('templates.title')}</h1>
      </header>

      <div className={s.tools}>
        <div className={s.search}>
          <Icon name="search" size={18} />
          <input type="search" value={term} onChange={(e) => setQuery({ q: e.target.value })} placeholder={t('templates.search')} aria-label={t('templates.search')} />
        </div>
        <div className={s.cats} role="group" aria-label={t('templates.title')}>
          {['', ...TEMPLATE_CATEGORIES].map((c) => (
            <button key={c || 'all'} type="button" className={s.cat} aria-pressed={cat === c} onClick={() => setQuery({ cat: c || null })}>
              {c ? t(`templates.cat.${c}`) : t('templates.all')}
            </button>
          ))}
        </div>
      </div>

      <p className={s.count} role="status" aria-live="polite">
        {list.data ? t('tpl.count', { n: shown.length }) : ''}
      </p>

      {list.status === 'error' && <ErrorState error={list.error} onRetry={list.refetch} />}
      {list.status === 'loading' && (
        <div className={s.rows} aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} h={48} r={0} />
          ))}
        </div>
      )}
      {list.data && shown.length === 0 && <EmptyState title={t('templates.empty')} />}
      {TEMPLATE_CATEGORIES.map((group) => {
        const items = shown.filter((x) => x.category === group);
        if (!items.length) return null;
        return (
          <section key={group} className={s.group}>
            <h2>{t(`templates.cat.${group}`)}</h2>
            <ul className={s.rows}>
              {items.map((x) => (
                <li key={x.id}>
                  <Link to={`/templates/${x.id}`} className={s.item}>
                    <b>{l(x.name)}</b>
                    <span>{l(x.description)}</span>
                    <small className="num">{t('tpl.fields', { n: x.fields.length })}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
