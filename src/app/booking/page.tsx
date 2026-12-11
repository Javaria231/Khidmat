'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Hospital } from 'lucide-react';
import Navbar from '@/components/Navbar';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api';
import { addCalendarDays, karachiDate, prettyTime } from '@/lib/format';
import type { Facility } from '@/types';

export default function BookingPage() { return <Suspense fallback={<div className="loading-card">Loading booking…</div>}><BookingContent /></Suspense>; }

function BookingContent() {
  const { loading, user } = useAuth(); const router = useRouter(); const params = useSearchParams();
  const [facilities, setFacilities] = useState<Facility[]>([]); const [facilityId, setFacilityId] = useState(params.get('facility') || '');
  const [departmentId, setDepartmentId] = useState(''); const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(''); const [slots, setSlots] = useState<string[]>([]); const [slot, setSlot] = useState('');
  const [loadingCatalog, setLoadingCatalog] = useState(true); const [loadingSlots, setLoadingSlots] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [confirmation, setConfirmation] = useState<{ id: string; token: number } | null>(null);
  useEffect(() => { if (!loading && !user) router.replace('/login?next=/booking'); }, [loading, user, router]);
  useEffect(() => { fetch('/api/catalog').then((r) => r.json()).then((data) => { if (data.error) throw new Error(data.error); setFacilities(data.facilities || []); }).catch((e) => setError(e.message)).finally(() => setLoadingCatalog(false)); }, []);
  const facility = facilities.find((item) => item.id === facilityId);
  const departments = facility?.departments || [];
  const department = departments.find((item) => item.id === departmentId);
  const doctors = department?.doctors || [];
  const minDate = karachiDate(); const maxDate = addCalendarDays(minDate, 90);
  useEffect(() => {
    if (!doctorId || !date) return;
    let current = true;
    apiRequest<{ slots: string[] }>(`/api/availability?doctor_id=${doctorId}&date=${date}`)
      .then((result) => { if (current) { setSlots(result.slots); setLoadingSlots(false); } })
      .catch((e) => { if (current) { setError(e instanceof Error ? e.message : 'Could not load times.'); setLoadingSlots(false); } })
      ;
    return () => { current = false; };
  }, [doctorId, date]);
  const selectedDoctor = doctors.find((item) => item.id === doctorId);
  const changeFacility = (value: string) => { setFacilityId(value); setDepartmentId(''); setDoctorId(''); setDate(''); setSlots([]); setSlot(''); setError(''); };
  const changeDepartment = (value: string) => { setDepartmentId(value); setDoctorId(''); setDate(''); setSlots([]); setSlot(''); setError(''); };
  const changeDoctor = (value: string) => { setDoctorId(value); setDate(''); setSlots([]); setSlot(''); setError(''); };
  const changeDate = (value: string) => { setDate(value); setSlots([]); setSlot(''); setError(''); setLoadingSlots(Boolean(value && doctorId)); };
  const submit = async () => {
    if (!doctorId || !date || !slot) { setError('Choose a facility, department, doctor, date, and available time.'); return; }
    setBusy(true); setError('');
    try {
      const result = await apiRequest<{ booking: { appointment_id: string; token_number: number } }>('/api/appointments', { method: 'POST', body: { doctor_id: doctorId, date, slot_start: slot } });
      setConfirmation({ id: result.booking.appointment_id, token: result.booking.token_number });
    } catch (e) { setError(e instanceof Error ? e.message : 'Booking failed. Refresh availability and try again.'); }
    finally { setBusy(false); }
  };
  return <><Navbar /><main className="shell page narrow-page"><Link href="/dashboard" className="back-link"><ArrowLeft size={15} /> My appointments</Link><div className="page-heading"><div><div className="eyebrow">BOOK A VISIT</div><h1>Choose your appointment</h1><p>Available times come from the doctor’s current BMKC schedule.</p></div></div>
    {error && <div className="alert alert-error">{error}</div>}
    {confirmation ? <section className="confirmation-card"><div className="success-icon"><CheckCircle2 size={30} /></div><div className="eyebrow">BOOKING CONFIRMED</div><h2>Your appointment is booked</h2><p>Save your token and return to your dashboard to track the live queue.</p><div className="token-display"><small>YOUR TOKEN</small><strong>{confirmation.token}</strong></div><div className="confirmation-meta"><span>{selectedDoctor?.name}</span><span>{facility?.name}</span><span>{date} · {prettyTime(slot)}</span></div><div className="hero-actions center-actions"><Link className="button" href={`/queue/${confirmation.id}`}>Track queue <ArrowRight size={16} /></Link><Link className="button button-outline" href="/dashboard">Go to dashboard</Link></div></section> : <div className="booking-card">
      <div className="booking-step"><span className="step-number">1</span><div><h2>Choose a facility</h2><p>Select where you want to visit.</p></div></div>
      <label className="field-label">Healthcare facility<select value={facilityId} onChange={(e) => changeFacility(e.target.value)} disabled={loadingCatalog}><option value="">{loadingCatalog ? 'Loading facilities…' : 'Select facility'}</option>{facilities.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      {facility && <><div className="booking-step"><span className="step-number">2</span><div><h2>Choose department and doctor</h2><p>Pick the doctor you would like to see.</p></div></div><div className="field-grid"><label className="field-label">Department<select value={departmentId} onChange={(e) => changeDepartment(e.target.value)}><option value="">Select department</option>{departments.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label className="field-label">Doctor<select value={doctorId} onChange={(e) => changeDoctor(e.target.value)} disabled={!departmentId}><option value="">Select doctor</option>{doctors.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label></div></>}
      {selectedDoctor && <><div className="booking-step"><span className="step-number">3</span><div><h2>Choose date and time</h2><p>Appointments are available up to 90 days ahead.</p></div></div><label className="field-label date-field">Appointment date<input type="date" min={minDate} max={maxDate} value={date} onChange={(e) => changeDate(e.target.value)} /></label>{date && <div className="slots-area"><div className="slots-title"><Clock3 size={17} /><strong>Available times</strong></div>{loadingSlots ? <p className="quiet-empty">Checking available times…</p> : !slots.length ? <p className="quiet-empty">No times available for this date. Try another date.</p> : <div className="slot-grid">{slots.map((item) => <button type="button" key={item} className={`slot-button ${slot === item ? 'selected' : ''}`} onClick={() => setSlot(item)}><Clock3 size={14} />{prettyTime(item)}</button>)}</div>}</div>}</>}
      <div className="booking-footer"><p><ShieldCheckIcon /> Booking details are private to your account.</p><button className="button" disabled={busy || !facilityId || !departmentId || !doctorId || !date || !slot} onClick={() => void submit()}>{busy ? 'Confirming…' : <>Confirm appointment <ArrowRight size={16} /></>}</button></div>
    </div>}
  </main></>;
}

function ShieldCheckIcon() { return <Hospital size={15} />; }
