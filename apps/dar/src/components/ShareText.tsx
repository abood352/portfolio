import { useI18n } from '@pf/core/react/i18n';
import { toast } from '@pf/core/react/toast';
import { Icon } from './Icon';

/** WhatsApp without a recipient (the sender picks one) plus copy of the same text. */
export function ShareText({ text }: { text: string }) {
  const { t } = useI18n();
  return (
    <div className="share-text">
      <a className="share-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        <Icon name="chat" size={16} /> {t('l.whatsapp')}
      </a>
      <button
        type="button"
        className="share-copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            toast(t('share.copied'), { tone: 'info' });
          } catch {
            toast(t('share.failed'), { tone: 'err' });
          }
        }}
      >
        <Icon name="share" size={16} /> {t('share.copy')}
      </button>
    </div>
  );
}
