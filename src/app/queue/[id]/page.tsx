'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clock3, Radio, UsersRound } from 'lucide-react';
import Navbar from '@/components/Navbar';
import StatusBadge from '@/components/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api';
import { getSupabase } from '@/lib/supabase';
import { prettyTime } from '@/lib/format';
import type { QueueStatus } from '@/types';

export default function QueueTrackingPage() {
  const { id } = useParams<{ id: string }>(); const { loading, user } = useAuth(); const router = useRouter();
  const [queue, setQueue] = useState<QueueStatus | null>(null); const [error, setError] = useState(''); const [loadingQueue, setLoadingQueue] = useState(true);
  const refresh = useCallback(async () => { try { const result = await apiRequest<{ queue: QueueStatus }>(`/api/queue/${id}`); setQueue(result.queue); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Could not refresh queue.'); } finally { setLoadingQueue(false); } }, [id]);
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/queue/${id}`);
    else if (user) apiRequest<{ queue: QueueStatus }>(`/api/queue/${id}`)
      .then((result) => { setQueue(result.queue); setError(''); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load queue.'))
      .finally(() => setLoadingQueue(false));
  }, [loading, user, id, router]);
  useEffect(() => {
    if (!queue?.queue_id) return;
    const supabase = getSupabase();
    const channel = supabase.channel(`queue-${queue.queue_id}`).on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'daily_queues', filter: `id=eq.${queue.queue_id}`,
    }, () => { void refresh(); }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [queue?.queue_id, refresh]);
  const estimatedMinutes = queue?.average_consultation_minutes == null ? null : queue.patients_ahead * queue.average_consultation_minutes;
  const progress = queue ? Math.max(4, Math.min(100, ((queue.token_number - queue.patients_ahead) / queue.token_number) * 100)) : 0;
  return <><Navbar /><main className="shell page narrow-page"><Link href="/dashboard" className="back-link"><ArrowLeft size={15} /> My appointments</Link><div className="page-heading"><div><div className="eyebrow">LIVE QUEUE</div><h1>Track your place</h1><p>Queue information updates when staff advances the line.</p></div><span className="live-indicator"><i /> Live updates</span></div>{error && <div className="alert alert-error">{error}</div>}{loadingQueue && !queue ? <div className="loading-card">Loading queue…</div> : queue && <div className="queue-card"><div className="queue-appointment"><strong>{queue.doctor_name}</strong><span>{queue.facility_name}</span><small>{queue.appointment_date} · {prettyTime(queue.appointment_time)}</small></div><div className="queue-topline"><div><div className="eyebrow">YOUR TOKEN</div><h2 className="queue-token">{queue.token_number.toString().padStart(2, '0')}</h2></div><StatusBadge status={queue.appointment_status} /></div><div className="queue-progress-label"><span>Queue progress</span><span>{Math.round(progress)}%</span></div><div className="progress-track"><span style={{ width: `${progress}%` }} /></div><div className="queue-stats"><div className="queue-stat"><span className="stat-icon"><Radio size={17} /></span><small>Currently serving</small><strong>{queue.current_token_number ? `Token ${queue.current_token_number.toString().padStart(2, '0')}` : 'No patient called'}</strong></div><div className="queue-stat"><span className="stat-icon"><UsersRound size={17} /></span><small>Patients ahead</small><strong>{queue.patients_ahead}</strong></div><div className="queue-stat"><span className="stat-icon"><Clock3 size={17} /></span><small>Estimated wait</small><strong>{queue.appointment_status === 'serving' ? 'Your visit is in progress' : estimatedMinutes === null ? 'Unavailable' : estimatedMinutes === 0 ? 'You may be next' : `About ${estimatedMinutes} min`}</strong></div></div><div className="estimate-note">Estimated waiting time uses the configured average consultation duration when available. It is an estimate, not a guaranteed wait.</div></div>}</main></>;
}
