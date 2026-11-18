import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { today } from '../api/clinic';
import { api } from '../api/services';
import type { FamilyMember } from '../api/types';
import { Icon } from '../components/Icon';
import { MemberForm } from '../components/MemberForm';
import { Badge, Button, Dialog, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { ageOf } from '../lib/fmt';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';

export default function Family() {
  const { t } = useI18n();
  usePageMeta(t('nav.family'), t('app.name'));
  const user = useRequireUser('/family');
  const members = useQuery(user ? 'members' : null, api.me.members);
  const appts = useQuery(user ? 'appointments' : null, api.appointments.mine);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<FamilyMember | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const t0 = today();
  const upcoming = (id: string) => (appts.data ?? []).filter((a) => a.patient.id === id && ['booked', 'checked_in', 'in_progress'].includes(a.status) && a.date >= t0).length;

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.me.removeMember(removing.id);
      invalidate('members');
      toast(t('family.removed', { name: removing.name }));
      setRemoving(null);
    } catch (e) {
      const ae = e as ApiError;
      toast(ae.code === 'MEMBER_HAS_APPOINTMENTS' ? t('family.hasAppts') : t('error.generic'), { tone: 'err' });
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`container ${p.page}`} style={{ maxWidth: 760 }}>
      <div className={p.headRow}>
        <div>
          <h1 className={p.pageTitle} style={{ marginBottom: 4 }}>
            {t('nav.family')}
          </h1>
          <p className={p.sub}>{t('family.sub')}</p>
        </div>
        {!adding && (
          <Button onClick={() => setAdding(true)}>
            <Icon name="user-plus" size={18} /> {t('family.add')}
          </Button>
        )}
      </div>

      {adding && (
        <section className={`${p.panel} ${p.slideIn}`} aria-labelledby="h-add">
          <h2 id="h-add">{t('family.add')}</h2>
          <MemberForm
            onAdded={(m) => {
              setAdding(false);
              toast(t('family.added', { name: m.name }));
            }}
            onCancel={() => setAdding(false)}
          />
        </section>
      )}

      {members.status === 'error' ? (
        <ErrorState error={members.error} onRetry={members.refetch} />
      ) : !members.data ? (
        <div className={p.apptList}>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} h={84} r={20} />
          ))}
        </div>
      ) : !members.data.length ? (
        <EmptyState art={<Icon name="users" size={44} />} title={t('family.empty')} />
      ) : (
        <ul className={p.memberList}>
          {members.data.map((m, i) => {
            const n = upcoming(m.id);
            return (
              <li key={m.id} className={p.member} style={{ animationDelay: `${i * 50}ms` }}>
                <span className={p.memberAvatar} aria-hidden="true">
                  {m.name.slice(0, 1)}
                </span>
                <div>
                  <b>{m.name}</b>
                  <p className={p.sub}>
                    <Badge tone={m.relation === 'self' ? 'accent' : 'neutral'}>{t(`rel.${m.relation}`)}</Badge> <span className="num">{t('plural.age', { n: ageOf(m.birthYear) })}</span> · {t(`gender.${m.gender}`)}
                  </p>
                  <p className={p.hint}>{appts.data ? (n ? t('plural.upcoming', { n }) : t('family.noUpcoming')) : ' '}</p>
                </div>
                {m.relation !== 'self' && (
                  <button className={p.iconAction} onClick={() => setRemoving(m)} aria-label={t('family.remove', { name: m.name })}>
                    <Icon name="trash" size={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!removing} onClose={() => setRemoving(null)} title={t('family.removeTitle')}>
        <div className={p.dialogBody}>
          <p>{t('family.removeBody', { name: removing?.name ?? '' })}</p>
        </div>
        <div className={p.dialogFoot}>
          <Button variant="quiet" onClick={() => setRemoving(null)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={busy} onClick={remove}>
            {t('common.delete')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
