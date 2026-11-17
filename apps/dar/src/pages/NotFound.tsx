import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { PropertyArt } from '../components/PropertyArt';
import { Button, EmptyState } from '../components/ui';

export default function NotFound() {
  const { t } = useI18n();
  usePageMeta(t('error.404.title'), t('app.name'));
  return (
    <div className="container" style={{ paddingBlock: 56 }}>
      <EmptyState
        art={<PropertyArt type="land" palette={['#c9b48a', '#8a6a3a']} seed="404" style={{ width: 220, borderRadius: 16 }} />}
        title={t('error.404.title')}
        body={t('error.404.body')}
        action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>}
      />
    </div>
  );
}
