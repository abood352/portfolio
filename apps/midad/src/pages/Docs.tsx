import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { api } from '../api/services';
import { normalize } from '../api/text';
import type { Doc } from '../api/types';
import { errText, relTime } from '../components/docs/lib';
import { Icon } from '../components/Icon';
import { Button, Dialog, EmptyState, ErrorState, SelectField, Skeleton } from '../components/ui';
import { useRequireUser } from '../state/guard';
import s from './Docs.module.css';

type Sort = 'updated' | 'created' | 'title' | 'words';

export default function Docs(_props: { params: Record<string, string> }) {
  const { t, lang } = useI18n();
  usePageMeta(t('docs.title'), t('app.name'));
  const user = useRequireUser('/docs');
  const q = useQuery(user ? 'docs' : null, () => api.docs.list(), { staleMs: 0 });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('updated');
  const [creating, setCreating] = useState(false);
  const [del, setDel] = useState<Doc | null>(null);
  /** ids hidden while their delete can still be undone */
  const [gone, setGone] = useState<string[]>([]);

  const list = useMemo(() => {
    const tokens = normalize(search).split(' ').filter(Boolean);
    const items = (q.data ?? []).filter((d) => {
      if (gone.includes(d.id)) return false;
      const hay = normalize(d.title + ' ' + d.content);
      return tokens.every((x) => hay.includes(x));
    });
    const cmp: Record<Sort, (a: Doc, b: Doc) => number> = {
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      created: (a, b) => b.createdAt.localeCompare(a.createdAt),
      title: (a, b) => a.title.localeCompare(b.title, lang),
      words: (a, b) => b.words - a.words,
    };
    return [...items].sort(cmp[sort]);
  }, [q.data, search, sort, lang, gone]);

  async function create() {
    setCreating(true);
    try {
      const d = await api.docs.create({ title: t('docs.untitled') });
      navigate(`/docs/${d.id}`);
    } catch (e) {
      toast(errText(t, e, lang), { tone: 'err' });
      setCreating(false);
    }
  }

  function remove() {
    if (!del) return;
    const { id } = del;
    setGone((x) => [...x, id]);
    setDel(null);
    const timer = setTimeout(() => {
      api.docs.remove(id).then(
        () => q.refetch(),
        (e) => {
          setGone((x) => x.filter((y) => y !== id));
          toast(errText(t, e, lang), { tone: 'err' });
        },
      );
    }, 6000);
    toast(t('docs.deleted'), {
      action: {
        label: t('docs.undoDelete'),
        run: () => {
          clearTimeout(timer);
          setGone((x) => x.filter((y) => y !== id));
        },
      },
    });
  }

  if (!user) return null;
  const empty = q.status === 'success' && !q.data?.some((d) => !gone.includes(d.id));

  return (
    <div className="container">
      <header className={s.head}>
        <h1>{t('docs.title')}</h1>
        <Button onClick={create} loading={creating}>
          <Icon name="plus" size={18} /> {t('docs.new')}
        </Button>
      </header>

      {!empty && (
        <div className={s.tools}>
          <label className={s.search}>
            <span className="sr-only">{t('docs.search')}</span>
            <Icon name="search" size={18} />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('docs.search')} enterKeyHint="search" />
          </label>
          <SelectField label={t('docs.sort')} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={s.sort}>
            {(['updated', 'created', 'title', 'words'] as Sort[]).map((k) => (
              <option key={k} value={k}>
                {t(`docs.sort.${k}`)}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      {q.status === 'loading' && (
        <div aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={48} r={0} />
          ))}
        </div>
      )}
      {q.status === 'error' && <ErrorState error={q.error} onRetry={q.refetch} />}
      {empty && (
        <EmptyState
          art={<Icon name="file" size={40} />}
          title={t('docs.empty')}
          body={t('docs.emptyBody')}
          action={
            <Button onClick={create} loading={creating}>
              <Icon name="plus" size={18} /> {t('docs.new')}
            </Button>
          }
        />
      )}
      {q.status === 'success' && !empty && !list.length && <EmptyState art={<Icon name="search" size={40} />} title={t('docs.noResults')} />}

      {list.length > 0 && (
        <>
          <p className="sr-only" role="status">
            {t('docs.count', { n: list.length })}
          </p>
          <div className={s.wrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t('docs.sort.title')}</th>
                  <th scope="col">{t('docs.sort.words')}</th>
                  <th scope="col">{t('docs.history')}</th>
                  <th scope="col">{t('docs.sort.updated')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('common.delete')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    <td className={s.name}>
                      <Link to={`/docs/${d.id}`}>
                        <b dir="auto">{d.title || t('docs.untitled')}</b>
                        <span dir="auto">{d.content.replace(/\s+/g, ' ').slice(0, 120) || t('docs.blank')}</span>
                      </Link>
                    </td>
                    <td className="num">{d.words}</td>
                    <td className="num">{d.versions}</td>
                    <td>{relTime(d.updatedAt, lang)}</td>
                    <td>
                      <button className={s.del} onClick={() => setDel(d)} aria-label={`${t('common.delete')}: ${d.title || t('docs.untitled')}`}>
                        <Icon name="trash" size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{t('docs.count', { n: list.length })}</th>
                  <td className="num">{list.reduce((a, x) => a + x.words, 0)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      <Dialog open={!!del} onClose={() => setDel(null)} title={t('common.delete')}>
        <div className={s.confirm}>
          <p>{t('docs.deleteAsk')}</p>
          <b dir="auto">{del?.title}</b>
          <div className={s.confirmRow}>
            <Button variant="ghost" onClick={() => setDel(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={remove}>
              <Icon name="trash" size={18} /> {t('common.delete')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
