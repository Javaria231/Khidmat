'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CalendarPlus, Clock3, RefreshCw, X } from 'lucide-react';
import Navbar from '@/components/Navbar';
import StatusBadge from '@/components/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api';
import { karachiDate, prettyDate, prettyTime } from '@/lib/format';
import type { Appointment } from '@/types';

export default function PatientDashboard() {
  const { loading, user } = useAuth(); const router = useRouter();
  const [appointments, setAppointments] = useState<Appointment[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const load = async (showBusy = false) => { if (showBusy) setBusy(true); try { const result = await apiRequest<{ appointments: Appointment[] }>('/api/appointments'); setAppointments(result.appointments); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load appointments.'); } finally { setBusy(false); } };
  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/dashboard');
    else if (user) apiRequest<{ appointments: Appointment[] }>('/api/appointments')
      .then((result) => { setAppointments(result.appointments); setError(''); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load appointments.'))
      .finally(() => setBusy(false));
  }, [loading, user, router]);
  const cancel = async (appointment: Appointment) => {
    if (!window.confirm('Cancel this appointment? Its token will remain unused and will not be reassigned.')) return;
    try { await apiRequest(`/api/appointments/${appointment.id}`, { method: 'DELETE' }); await load(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'Cancellation failed.'); }
  };
  const upcoming = appointments.filter((a) => a.appointment_date >= karachiDate() && !['cancelled', 'completed', 'skipped'].includes(a.status));
  const history = appointments.filter((a) => !upcoming.some((up) => up.id === a.id));
  return <><Navbar /><main className="shell page"><div className="page-heading"><div><div className="eyebrow">PATIENT DASHBOARD</div><h1>Your appointments</h1><p>Welcome{user?.user_metadata?.full_name ? `, ${user.user_metadata.full_name}` : ''}. Your visit details are here.</p></div><div className="heading-actions"><button className="button button-outline" onClick={() => void load()}><RefreshCw size={16} /> Refresh</button><Link className="button" href="/booking"><CalendarPlus size={17} /> Book appointment</Link></div></div>
    {error && <div className="alert alert-error">{error}</div>}{busy ? <div className="loading-card">Loading your appointments…</div> : <>
      <section className="dashboard-section"><div className="section-heading compact-heading"><div><h2>Upcoming</h2><p>Confirmed appointments and visits in the queue.</p></div><span className="count-chip">{upcoming.length}</span></div>
        {!upcoming.length ? <div className="empty-card"><div className="empty-icon"><CalendarPlus size={21} /></div><h3>No upcoming appointments</h3><p>When you book a visit, its date and token will show here.</p><Link className="button" href="/booking">Find an appointment</Link></div> : <div className="appointment-list">{upcoming.map((a) => { const token = a.queue_tokens?.[0]; return <article className="appointment-card" key={a.id}><div className="appointment-date"><strong>{new Date(`${a.appointment_date}T12:00:00`).getDate()}</strong><span>{new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(`${a.appointment_date}T12:00:00`))}</span></div><div className="appointment-info"><div className="appointment-title-row"><h3>{a.doctors?.name || 'Doctor'}</h3><StatusBadge status={a.status} /></div><p>{a.departments?.name} · {a.facilities?.name}</p><div className="appointment-details"><span><Clock3 size={14} />{prettyDate(a.appointment_date)} · {prettyTime(a.slot_start)}</span>{token && <span className="token-inline">Token {token.token_number}</span>}</div></div><div className="appointment-actions">{token && <Link className="button button-small" href={`/queue/${a.id}`}>Track queue <ArrowRight size={15} /></Link>}{['confirmed', 'waiting'].includes(a.status) && <button className="icon-action danger-action" aria-label="Cancel appointment" title="Cancel appointment" onClick={() => void cancel(a)}><X size={17} /></button>}</div></article>; })}</div>}
      </section>
      <section className="dashboard-section"><div className="section-heading compact-heading"><div><h2>Appointment history</h2><p>Previous and cancelled visits.</p></div><span className="count-chip">{history.length}</span></div>{!history.length ? <div className="quiet-empty">No previous appointments yet.</div> : <div className="history-list">{history.map((a) => <div className="history-row" key={a.id}><div><strong>{a.doctors?.name}</strong><small>{a.facilities?.name} · {prettyDate(a.appointment_date)} · {prettyTime(a.slot_start)}</small></div><StatusBadge status={a.status} /></div>)}</div>}</section>
    </>}</main></>;
}
