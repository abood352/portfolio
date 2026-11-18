import { USE_MOCK } from '@pf/core/env';
import { readMockSettings, writeMockSettings } from '@pf/core/mock';
import { useI18n } from '@pf/core/react/i18n';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { readDev, writeDev } from '../api/dev';
import { api } from '../api/services';
import { session } from '../state/session';
import { Icon } from './Icon';
import { Button } from './ui';
import s from './dev.module.css';

/**
 * Lets a reviewer reach every state on purpose: slow the "network", make calls fail, slow or cut the
 * typing stream, or use up today's quota to see the 429 screen. Only rendered in mock mode.
 */
export function DevPanel() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(readMockSettings);
  const [dev, setDev] = useState(readDev);
  if (!USE_MOCK) return null;

  const update = (patch: Partial<typeof settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    writeMockSettings(next);
  };
  const updateDev = (patch: Partial<typeof dev>) => {
    setDev({ ...dev, ...patch });
    writeDev(patch);
  };

  return (
    <div className={s.dev}>
      {open && (
        <div className={s.devPanel} role="dialog" aria-label={t('dev.title')}>
          <div>
            <h2>{t('dev.title')}</h2>
            <p>{t('dev.mock')}</p>
          </div>
          <div className={s.devRow}>
            <label htmlFor="dev-latency">
              {t('dev.latency')} <span className="num ltr">{settings.latency} ms</span>
            </label>
            <input id="dev-latency" type="range" min={0} max={2500} step={50} value={settings.latency} onChange={(e) => update({ latency: +e.target.value })} />
          </div>
          <div className={s.devRow}>
            <label htmlFor="dev-pace">
              {t('dev.pace')} <span className="num ltr">{dev.paceMs} ms</span>
            </label>
            <input id="dev-pace" type="range" min={0} max={200} step={5} value={dev.paceMs} onChange={(e) => updateDev({ paceMs: +e.target.value })} />
          </div>
          <label className={s.devSwitch}>
            {t('dev.fail')} <span className="num ltr">{Math.round(settings.failRate * 100)}%</span>
            <input type="checkbox" checked={settings.failRate > 0} onChange={(e) => update({ failRate: e.target.checked ? 0.35 : 0 })} />
          </label>
          <label className={s.devSwitch}>
            {t('dev.streamFail')}
            <input type="checkbox" checked={dev.streamFail} onChange={(e) => updateDev({ streamFail: e.target.checked })} />
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const plan = (await api.usage.get()).limit;
                await api.usage.setUsed(plan);
                toast(t('dev.quotaDone'));
              } catch {
                toast(t('err.UNAUTHENTICATED'), { tone: 'err' });
              }
            }}
          >
            {t('dev.quota')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              (await import('@backend')).resetMidadDb();
              await session.logout();
              toast(t('dev.resetDone'));
              setTimeout(() => location.reload(), 400);
            }}
          >
            <Icon name="refresh" size={16} /> {t('dev.reset')}
          </Button>
        </div>
      )}
      <button className={s.devToggle} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Mock API — ${t('dev.title')}`}>
        <i aria-hidden="true" /> <Icon name="code" size={14} /> <span>Mock API</span>
      </button>
    </div>
  );
}
