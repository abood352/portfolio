import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { UnitArt } from '../components/UnitArt';
import { Button, EmptyState } from '../components/ui';

export default function NotFound() {
  const { t } = useI18n();
  usePageMeta(t('error.404.title'), t('app.name'));
  return (
    <div className="container" style={{ paddingBlock: 56 }}>
      <EmptyState
        art={<UnitArt category="camp" palette={['#2fa7a0', '#e2643a']} seed="404" style={{ width: 240, borderRadius: 22 }} />}
        title={t('error.404.title')}
        body={t('error.404.body')}
        action={<Button onClick={() => navigate('/search')}>{t('error.404.cta')}</Button>}
      />
    </div>
  );
}
