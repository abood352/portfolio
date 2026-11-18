import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { Button, Skeleton } from '../components/ui';
import s from './home.module.css';

// everything below the first screen is its own chunk, requested after mount
const HomeSections = lazy(() => import('./HomeSections'));

const SUGGESTIONS = ['home.try.s1', 'home.try.s2', 'home.try.s3'];
const MAX = 4000;

/** Reserves the height of each real section (see home.module.css) so nothing jumps when they arrive. */
function SectionsPlaceholder() {
  return (
    <div className={s.sections} aria-hidden="true">
      {[s.phShortcuts, s.phFeatures, s.phHow, s.phPlans, s.phCta].map((c) => (
        <div key={c} className={`container ${c}`}>
          <Skeleton h="100%" r={20} className={s.phBlock} />
        </div>
      ))}
    </div>
  );
}

/** Landing: the first screen is only the hero and the quick-try box (nothing here needs data). */
export default function Home() {
  const { t } = useI18n();
  usePageMeta('', t('app.name'));
  // the sections below the fold render after hydration, so the prerendered HTML matches the first client render
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [text, setText] = useState('');
  const go = (q: string) => navigate(`/chat${q.trim() ? `?q=${encodeURIComponent(q.trim().slice(0, MAX))}` : ''}`);
  return (
    <>
      <div className="container">
        <section className={s.hero} aria-labelledby="home-h">
          <h1 id="home-h">{t('home.title')}</h1>
          <p className={s.lead}>{t('home.lead')}</p>
          <form
            className={s.try}
            onSubmit={(e) => {
              e.preventDefault();
              go(text);
            }}
          >
            <label htmlFor="try" className={s.tryLabel}>
              {t('home.try.label')}
            </label>
            <textarea
              id="try"
              rows={3}
              maxLength={MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  go(text);
                }
              }}
              placeholder={t('home.try.placeholder')}
            />
            <div className={s.tryRow}>
              <small>{t('home.try.note')}</small>
              <Button type="submit">
                <Icon name="send" size={18} /> {t('home.try.cta')}
              </Button>
            </div>
            <div className={s.chips}>
              {SUGGESTIONS.map((k) => (
                <button type="button" key={k} onClick={() => go(t(k))}>
                  {t(k)}
                </button>
              ))}
            </div>
          </form>
        </section>
      </div>
      {mounted ? (
        <Suspense fallback={<SectionsPlaceholder />}>
          <HomeSections />
        </Suspense>
      ) : (
        <SectionsPlaceholder />
      )}
    </>
  );
}
