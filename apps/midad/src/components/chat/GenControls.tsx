import { useI18n } from '@pf/core/react/i18n';
import { DIALECTS, LENGTHS, TONES, type GenSettings } from '../../api/types';
import { prefs } from '../../state/prefs';
import s from './chat.module.css';

function Group<T extends string>({ name, legend, items, value, label, onChange }: { name: string; legend: string; items: T[]; value: T; label: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <fieldset className={s.group}>
      <legend>{legend}</legend>
      <div className={s.segs}>
        {items.map((v) => (
          <label key={v} className={s.seg}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{label(v)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Tone / length / dialect as three radio groups, bound to the browser's writing preferences. */
export function GenControls({ idPrefix = 'gen' }: { idPrefix?: string }) {
  const { t } = useI18n();
  const p = prefs.use();
  const set = (patch: Partial<GenSettings>) => prefs.set(patch);
  return (
    <div className={s.controls}>
      <Group name={`${idPrefix}-tone`} legend={t('tone.label')} items={TONES} value={p.tone} label={(v) => t(`tone.${v}`)} onChange={(tone) => set({ tone })} />
      <Group name={`${idPrefix}-length`} legend={t('length.label')} items={LENGTHS} value={p.length} label={(v) => t(`length.${v}`)} onChange={(length) => set({ length })} />
      <Group name={`${idPrefix}-dialect`} legend={t('dialect.label')} items={DIALECTS} value={p.dialect} label={(v) => t(`dialect.${v}`)} onChange={(dialect) => set({ dialect })} />
    </div>
  );
}
