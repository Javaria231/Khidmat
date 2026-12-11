'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck, Clock3, HeartPulse, MapPin, ShieldCheck } from 'lucide-react';
import Navbar from '@/components/Navbar';
import { useAuth } from '@/lib/auth-context';
import type { Facility } from '@/types';

export default function HomePage() {
  const { user } = useAuth();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/catalog').then(async (res) => {
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setFacilities(body.facilities || []);
    }).catch((err) => setError(err instanceof Error ? err.message : 'Facilities could not load.'));
  }, []);
  return <><Navbar /><main>
    <section className="hero-wrap"><div className="shell hero-grid">
      <div><div className="eyebrow"><HeartPulse size={15} /> BMKC APPOINTMENT SERVICES</div>
        <h1>Care that fits<br /><span>your day.</span></h1>
        <p className="hero-copy">Book your doctor visit ahead of time, receive your queue token, and follow your place in line from your phone.</p>
        <div className="hero-actions"><Link className="button" href={user ? '/booking' : '/register'}>Book an appointment <ArrowRight size={17} /></Link><Link className="text-link" href={user ? '/dashboard' : '/login'}>Track an appointment</Link></div>
        <div className="hero-points"><span><ShieldCheck size={16} /> Private patient account</span><span><Clock3 size={16} /> Live queue updates</span></div>
      </div>
      <div className="hero-art"><div className="hero-art-circle"><div className="hero-cross"><span /><i /></div></div><div className="floating-note"><span className="note-icon"><CalendarCheck size={18} /></span><span><strong>Simple booking</strong><small>Choose a time that works</small></span></div><div className="floating-queue"><span className="pulse-dot" /><span><strong>Queue updates</strong><small>Know when your turn is near</small></span></div></div>
    </div></section>
    <section className="shell section-space"><div className="section-heading"><div><div className="eyebrow">CARE LOCATIONS</div><h2>BMKC facilities</h2><p>Choose a facility to see its departments and available doctors.</p></div><Link className="text-link" href={user ? '/booking' : '/register'}>Start booking <ArrowRight size={16} /></Link></div>
      {error && <div className="alert alert-error">{error}</div>}
      {!facilities.length && !error && <div className="loading-card">Loading facilities…</div>}
      <div className="facility-grid">{facilities.map((facility) => <article className="facility-card" key={facility.id}><div className="facility-icon"><HeartPulse size={20} /></div><span className="facility-type">{facility.type}</span><h3>{facility.name}</h3>{facility.address && <p className="facility-address"><MapPin size={15} />{facility.address}</p>}<p className="facility-meta">{facility.departments?.length || 0} departments · {facility.departments?.reduce((count, d) => count + (d.doctors?.length || 0), 0) || 0} listed providers</p><Link href={user ? `/booking?facility=${facility.id}` : '/register'} className="card-link">View appointment options <ArrowRight size={16} /></Link></article>)}</div>
    </section>
    <section className="how-section"><div className="shell"><div className="section-heading centered"><div><div className="eyebrow">A CLEARER VISIT</div><h2>Three easy steps</h2></div></div><div className="step-grid"><div className="step-card"><span>01</span><h3>Choose your doctor</h3><p>Browse BMKC facilities and select the department and doctor you need.</p></div><div className="step-card"><span>02</span><h3>Pick a time</h3><p>See appointment times based on the doctor’s configured schedule.</p></div><div className="step-card"><span>03</span><h3>Follow your token</h3><p>Check your token and live queue progress from your dashboard.</p></div></div></div></section>
  </main><footer className="footer"><div className="shell footer-inner"><span>BMKC Care · Appointment Booking & Token Queue</span><span>For appointment support, contact your selected facility.</span></div></footer></>;
}
