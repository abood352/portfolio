import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { useState } from 'react';
import { api } from '../api/services';
import type { FamilyMember, Gender, Relation } from '../api/types';
import { RadioGroup } from './Radio';
import { Button, Field, SelectField } from './ui';
import s from './memberform.module.css';

const RELATIONS: Exclude<Relation, 'self'>[] = ['child', 'parent', 'spouse'];

/** Adds a family member (name, relation, birth year, gender). */
export function MemberForm({ onAdded, onCancel }: { onAdded: (m: FamilyMember) => void; onCancel?: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<Exclude<Relation, 'self'>>('child');
  const [year, setYear] = useState('');
  const [gender, setGender] = useState<Gender>('female');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const submit = async () => {
    const e: Record<string, string> = {};
    const y = Number(year);
    if (!name.trim()) e.name = t('v.REQUIRED');
    if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) e.birthYear = t('v.year');
    setErrors(e);
    setFailure('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const m = await api.me.addMember({ name: name.trim(), relation, birthYear: y, gender });
      invalidate('members');
      onAdded(m);
    } catch (err) {
      const ae = err as ApiError;
      if (ae.details) setErrors(Object.fromEntries(Object.keys(ae.details).map((k) => [k, t('v.INVALID')])));
      setFailure(ae.code === 'MEMBER_LIMIT' ? t('family.limit') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
    >
      <Field label={t('family.name')} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={60} autoComplete="off" />
      <div className={s.two}>
        <SelectField label={t('family.relation')} value={relation} onChange={(e) => setRelation(e.target.value as typeof relation)}>
          {RELATIONS.map((r) => (
            <option key={r} value={r}>
              {t(`rel.${r}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('family.birthYear')} inputMode="numeric" placeholder="2015" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} error={errors.birthYear} className="num" />
      </div>
      <div className={s.gender}>
        <span>{t('family.gender')}</span>
        <RadioGroup
          label={t('family.gender')}
          value={gender}
          onChange={setGender}
          className={s.seg}
          options={(['female', 'male'] as const).map((g) => ({ value: g, node: t(`gender.${g}`) }))}
        />
      </div>
      {failure && (
        <p className={s.err} role="alert">
          {failure}
        </p>
      )}
      <div className={s.actions}>
        <Button type="submit" loading={busy}>
          {t('family.add.submit')}
        </Button>
        {onCancel && (
          <Button type="button" variant="quiet" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}
