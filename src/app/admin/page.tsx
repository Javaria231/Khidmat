'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock3, Radio, UsersRound } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { karachiDate, prettyTime } from '@/lib/format';
import type { Appointment } from '@/types';

interface Queue { id: string; doctor_id: string; current_token_number: number | null; doctors?: { name: string } | null; tokens?: { token_number: number; status: string }[] }
export default function AdminOverview() {
  const today = karachiDate();
  const [appointments, setAppointments] = useState<Appointment[]>([]); const [queues, setQueues] = useState<Queue[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  useEffect(() => { Promise.all([apiRequest<{ appointments: Appointment[] }>(`/api/admin/appointments?appointment_date=${today}`), apiRequest<{ queues: Queue[] }>(`/api/admin/queues?date=${today}`)])
    .then(([a, q]) => { setAppointments(a.appointments); setQueues(q.queues); }).catch((e) => setError(e.message)).finally(() => setBusy(false)); }, [today]);
  const waiting = queues.reduce((n, q) => n + (q.tokens?.filter((t) => t.status === 'waiting').length || 0), 0);
  const completed = appointments.filter((a) => a.status === 'completed').length;
  const metrics = [
    { label: 'Appointments today', value: appointments.length, icon: CalendarCheck, tone: 'green' },
    { label: 'Upcoming appointments', value: appointments.filter((a) => ['confirmed', 'waiting'].includes(a.status)).length, icon: Clock3, tone: 'amber' },
    { label: 'Now serving token', value: queues.filter((q) => q.current_token_number !== null).map((q) => q.current_token_number).join(' · ') || '—', icon: Radio, tone: 'blue' },
    { label: 'Waiting patients', value: waiting, icon: UsersRound, tone: 'amber' },
    { label: 'Completed visits', value: completed, icon: CheckCircle2, tone: 'violet' },
  ];
  return <div className="admin-content"><div className="page-heading"><div><div className="eyebrow">STAFF WORKSPACE</div><h1>Today at BMKC</h1><p>Appointment and queue activity for {new Intl.DateTimeFormat('en-PK', { dateStyle: 'full' }).format(new Date(`${today}T12:00:00`))}.</p></div><Link className="button" href="/admin/queues">Manage queues <ArrowRight size={16} /></Link></div>
    {error && <div className="alert alert-error">{error}</div>}{busy ? <div className="loading-card">Loading today’s activity…</div> : <><div className="metric-grid">{metrics.map(({ label, value, icon: Icon, tone }) => <article className="metric-card" key={label}><span className={`metric-icon ${tone}`}><Icon size={19} /></span><div><small>{label}</small><strong>{value}</strong></div></article>)}</div><div className="admin-section-card"><div className="section-heading compact-heading"><div><h2>Today’s appointments</h2><p>Quick view of the appointment desk.</p></div><Link href="/admin/appointments" className="text-link">View all <ArrowRight size={15} /></Link></div>{appointments.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Facility / department</th><th>Status</th></tr></thead><tbody>{appointments.slice(0, 8).map((a) => <tr key={a.id}><td><Clock3 size={14} /> {prettyTime(a.slot_start)}</td><td>{a.patient_profiles?.full_name || 'Patient'}</td><td>{a.doctors?.name}</td><td>{a.facilities?.name} · {a.departments?.name}</td><td><span className={`status-badge status-${a.status}`}>{a.status}</span></td></tr>)}</tbody></table></div> : <div className="quiet-empty">No appointments are scheduled for today.</div>}</div><div className="admin-section-card"><div className="section-heading compact-heading"><div><h2>Active queues</h2><p>Queues currently taking appointments.</p></div><Link href="/admin/queues" className="text-link">Open queues <ArrowRight size={15} /></Link></div>{queues.length ? <div className="active-queue-grid">{queues.map((q) => <div className="active-queue" key={q.id}><span className="live-indicator"><i /> Live</span><strong>{q.doctors?.name || 'Doctor queue'}</strong><span>{q.current_token_number ? `Serving token ${q.current_token_number}` : `${q.tokens?.filter((t) => t.status === 'waiting').length || 0} waiting`}</span></div>)}</div> : <div className="quiet-empty">No queues have been created for today yet.</div>}</div></>}</div>;
}
