'use client';

import Link from 'next/link';
import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, HeartPulse, LockKeyhole } from 'lucide-react';
import { getSupabase } from '@/lib/supabase';
import Navbar from '@/components/Navbar';

export default function LoginPage() { return <Suspense fallback={<div className="loading-card">Loading sign in…</div>}><LoginForm /></Suspense>; }

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    const { error: authError } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (authError) setError(authError.message);
    else router.push(search.get('next') || '/dashboard');
    setBusy(false);
  };
  return <><Navbar /><main className="auth-shell"><Link href="/" className="back-link"><ArrowLeft size={15} /> Back to home</Link><form className="auth-card" onSubmit={submit}><div className="auth-mark"><HeartPulse size={22} /></div><div><div className="eyebrow">WELCOME BACK</div><h1>Log in to BMKC Care</h1><p>Access your appointments and queue updates.</p></div>{error && <div className="alert alert-error">{error}</div>}<label>Email address<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" /></label><button className="button button-full" disabled={busy}>{busy ? 'Signing in…' : <><LockKeyhole size={16} /> Log in</>}</button><p className="auth-switch">New to BMKC Care? <Link href="/register">Create an account</Link></p></form></main></>;
}
