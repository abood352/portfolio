import { useI18n } from '@pf/core/react/i18n';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { ProductArt } from '../components/ProductArt';
import { Button, EmptyState } from '../components/ui';

export default function NotFound() {
  const { t } = useI18n();
  usePageMeta(t('error.404.title'), t('app.name'));
  return (
    <div className="container" style={{ paddingBlock: '64px' }}>
      <EmptyState
        art={<ProductArt kind="jar" color="#b4532c" style={{ transform: 'rotate(-14deg)' }} />}
        title={t('error.404.title')}
        body={t('error.404.body')}
        action={<Button onClick={() => navigate('/shop')}>{t('error.404.cta')}</Button>}
      />
    </div>
  );
}
