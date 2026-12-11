'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, CalendarPlus, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { getSupabase } from '@/lib/supabase';
import { useState } from 'react';

export default function Navbar() {
  const { user, isStaff } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const signOut = async () => { setMenuOpen(false); await getSupabase().auth.signOut(); router.push('/'); };
  return <header className="navbar"><div className="shell nav-inner">
    <Link className="brand" href="/"><span className="brand-mark"><Activity size={19} /></span><span>BMKC Care<small>Appointments & queues</small></span></Link>
    <nav className={`nav-links ${menuOpen ? 'mobile-open' : ''}`}>
      {user ? <>
        <Link href="/booking" onClick={() => setMenuOpen(false)}><CalendarPlus size={16} /> Book</Link>
        <Link href="/dashboard" onClick={() => setMenuOpen(false)}><UserRound size={16} /> My appointments</Link>
        {isStaff && <Link href="/admin" onClick={() => setMenuOpen(false)}>Staff dashboard</Link>}
        <button className="nav-signout" onClick={signOut}><LogOut size={15} /> Sign out</button>
      </> : <><Link href="/login" onClick={() => setMenuOpen(false)}>Log in</Link><Link className="button button-small" href="/register" onClick={() => setMenuOpen(false)}>Create account</Link></>}
    </nav><button className="mobile-menu-toggle" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
  </div></header>;
}
