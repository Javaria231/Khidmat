'use client';

import { useEffect, useState } from 'react';
import { Filter, RefreshCw, XCircle } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { karachiDate, prettyDate, prettyTime } from '@/lib/format';
import StatusBadge from '@/components/StatusBadge';
import type { Appointment, Facility } from '@/types';

export default function AdminAppointmentsPage() {
  const today = karachiDate();
  const [appointments, setAppointments] = useState<(Appointment & { patient_profiles?: { full_name: string; phone: string | null } })[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]); const [date, setDate] = useState(today); const [facilityId, setFacilityId] = useState(''); const [departmentId, setDepartmentId] = useState(''); const [doctorId, setDoctorId] = useState(''); const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const load = async (showBusy = false) => { if (showBusy) setBusy(true); const search = new URLSearchParams(); if (date) search.set('appointment_date', date); if (facilityId) search.set('facility_id', facilityId); if (departmentId) search.set('department_id', departmentId); if (doctorId) search.set('doctor_id', doctorId); if (status) search.set('status', status); try { const r = await apiRequest<{ appointments: typeof appointments }>(`/api/admin/appointments?${search}`); setAppointments(r.appointments); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load appointments.'); } finally { setBusy(false); } };
  useEffect(() => { fetch('/api/catalog').then((r) => r.json()).then((d) => setFacilities(d.facilities || [])); }, []);
  useEffect(() => {
    const search = new URLSearchParams(); if (date) search.set('appointment_date', date); if (facilityId) search.set('facility_id', facilityId); if (departmentId) search.set('department_id', departmentId); if (doctorId) search.set('doctor_id', doctorId); if (status) search.set('status', status);
    apiRequest<{ appointments: typeof appointments }>(`/api/admin/appointments?${search}`)
      .then((r) => { setAppointments(r.appointments); setError(''); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load appointments.'))
      .finally(() => setBusy(false));
  }, [date, facilityId, departmentId, doctorId, status]);
  const facility = facilities.find((f) => f.id === facilityId); const departments = facility?.departments || []; const doctors = departments.find((d) => d.id === departmentId)?.doctors || [];
  const cancel = async (item: Appointment) => { if (!window.confirm('Cancel this appointment? This cannot be undone.')) return; try { await apiRequest(`/api/appointments/${item.id}`, { method: 'DELETE' }); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Cancellation failed.'); } };
  return <div className="admin-content"><div className="page-heading"><div><div className="eyebrow">APPOINTMENT DESK</div><h1>Appointments</h1><p>Review patients, appointment times, tokens, and status.</p></div><button className="button button-outline" onClick={() => void load(true)}><RefreshCw size={16} /> Refresh</button></div>{error && <div className="alert alert-error">{error}</div>}
    <div className="filter-panel"><div className="filter-title"><Filter size={16} /> Filters</div><div className="filter-fields"><label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label><label>Facility<select value={facilityId} onChange={(e) => { setFacilityId(e.target.value); setDepartmentId(''); setDoctorId(''); }}><option value="">All facilities</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label>Department<select value={departmentId} disabled={!facilityId} onChange={(e) => { setDepartmentId(e.target.value); setDoctorId(''); }}><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Doctor<select value={doctorId} disabled={!departmentId} onChange={(e) => setDoctorId(e.target.value)}><option value="">All doctors</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['confirmed','waiting','serving','completed','skipped','cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label></div></div>
    <div className="admin-section-card"><div className="section-heading compact-heading"><div><h2>Appointment list</h2><p>{appointments.length} results{date ? ` · ${prettyDate(date)}` : ''}</p></div></div>{busy ? <div className="loading-card">Loading appointments…</div> : appointments.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Time / date</th><th>Patient</th><th>Doctor</th><th>Location</th><th>Token</th><th>Status</th><th>Action</th></tr></thead><tbody>{appointments.map((a) => <tr key={a.id}><td>{prettyTime(a.slot_start)}<small>{prettyDate(a.appointment_date)}</small></td><td><strong>{a.patient_profiles?.full_name || 'Patient'}</strong><small>{a.patient_profiles?.phone}</small></td><td>{a.doctors?.name}<small>{a.departments?.name}</small></td><td>{a.facilities?.name}</td><td>{a.queue_tokens?.[0]?.token_number ?? '—'}</td><td><StatusBadge status={a.status} /></td><td>{['confirmed','waiting'].includes(a.status) && <button className="icon-action danger-action" title="Cancel appointment" onClick={() => void cancel(a)}><XCircle size={17} /></button>}</td></tr>)}</tbody></table></div> : <div className="quiet-empty">No appointments match these filters.</div>}</div>
  </div>;
}
