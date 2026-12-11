'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';

export default function ProtectedStaff({ children }: { children: ReactNode }) {
  const { loading, roleLoading, user, isStaff } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !user) router.replace('/login?next=/admin'); }, [loading, user, router]);
  if (loading || !user || roleLoading) return <main className="shell page"><div className="loading-card">Checking staff access…</div></main>;
  if (!isStaff) return <main className="shell page"><div className="empty-card"><h1>Staff access required</h1><p>This account is not assigned to the BMKC staff dashboard.</p><Link className="button" href="/">Return to home</Link></div></main>;
  return <>{children}</>;
}
