import { useI18n } from '@pf/core/react/i18n';
import { usePageMeta } from '@pf/core/react/router';
import { EmptyState } from '../components/ui';

/** Phase 1 stand-in for every route that is not built yet: the mock API behind it is complete. */
export function Placeholder({ page, title }: { page: string; title: string }) {
  const { t } = useI18n();
  usePageMeta(t(title), t('app.name'));
  return (
    <div className="container" style={{ paddingBlock: 56 }}>
      <EmptyState title={t('placeholder.title')} body={`${t(title)} — ${t('placeholder.' + page)} ${t('placeholder.body')}`} />
    </div>
  );
}
