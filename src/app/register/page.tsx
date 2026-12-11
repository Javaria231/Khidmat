'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, HeartPulse, UserRoundPlus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase';
import Navbar from '@/components/Navbar';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setSuccess(''); setBusy(true);
    const { data, error: authError } = await getSupabase().auth.signUp({
      email: email.trim(), password, options: { data: { full_name: name.trim(), phone: phone.trim() } },
    });
    if (authError) setError(authError.message);
    else if (data.session) router.push('/booking');
    else setSuccess('Account created. Check your email to confirm your account, then log in.');
    setBusy(false);
  };
  return <><Navbar /><main className="auth-shell"><Link href="/" className="back-link"><ArrowLeft size={15} /> Back to home</Link><form className="auth-card" onSubmit={submit}><div className="auth-mark"><HeartPulse size={22} /></div><div><div className="eyebrow">PATIENT ACCOUNT</div><h1>Create your account</h1><p>Your account keeps your appointment details private.</p></div>{error && <div className="alert alert-error">{error}</div>}{success && <div className="alert alert-success">{success}</div>}<label>Full name<input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label><label>Phone number <span className="optional">Optional</span><input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" /></label><label>Email address<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label><label>Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /><small>Use at least 8 characters.</small></label><button className="button button-full" disabled={busy}>{busy ? 'Creating account…' : <><UserRoundPlus size={17} /> Create account</>}</button><p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p></form></main></>;
}
