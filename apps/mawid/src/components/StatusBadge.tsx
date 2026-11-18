import { useI18n } from '@pf/core/react/i18n';
import type { AppointmentStatus } from '../api/types';
import { Badge } from './ui';

export const STATUS_TONE: Record<AppointmentStatus, 'neutral' | 'accent' | 'green' | 'warn' | 'danger'> = {
  booked: 'accent',
  checked_in: 'warn',
  in_progress: 'green',
  completed: 'neutral',
  cancelled: 'neutral',
  no_show: 'danger',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useI18n();
  return <Badge tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Badge>;
}
