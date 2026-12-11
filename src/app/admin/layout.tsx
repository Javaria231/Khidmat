'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, LayoutDashboard, ListChecks, LogOut, Stethoscope } from 'lucide-react';
import ProtectedStaff from '@/components/ProtectedStaff';
import { getSupabase } from '@/lib/supabase';

const links = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/queues', label: 'Live queues', icon: ListChecks },
  { href: '/admin/appointments', label: 'Appointments', icon: CalendarDays },
  { href: '/admin/schedules', label: 'Doctor schedules', icon: Stethoscope },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const signOut = async () => { await getSupabase().auth.signOut(); router.replace('/'); };
  return <ProtectedStaff><div className="admin-layout"><aside className="admin-sidebar"><Link href="/admin" className="admin-brand"><span className="brand-mark"><Stethoscope size={18} /></span><span>BMKC staff<small>Appointment desk</small></span></Link><div className="sidebar-caption">WORKSPACE</div><nav>{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`sidebar-link ${pathname === href ? 'active' : ''}`}><Icon size={17} />{label}</Link>)}</nav><div className="sidebar-bottom"><Link href="/" className="sidebar-link">View patient app</Link><button className="sidebar-link sidebar-logout" onClick={() => void signOut()}><LogOut size={16} /> Sign out</button></div></aside><main className="admin-main">{children}</main></div></ProtectedStaff>;
}
