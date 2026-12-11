import type { AppointmentStatus, TokenStatus } from '@/types';

export default function StatusBadge({ status }: { status: AppointmentStatus | TokenStatus }) {
  const labels: Record<string, string> = { confirmed: 'Confirmed', waiting: 'Waiting', serving: 'Now serving', completed: 'Completed', skipped: 'Skipped', cancelled: 'Cancelled' };
  return <span className={`status-badge status-${status}`}>{labels[status] || status}</span>;
}
