'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  roleLoading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [role, setRole] = useState<string | null>(null);
  const [roleLoading, setRoleLoading] = useState(isSupabaseConfigured);

  const refreshRole = async () => {
    const supabase = getSupabase();
    const { data: { session: current } } = await supabase.auth.getSession();
    setSession(current);
    if (!current) { setRole(null); setRoleLoading(false); return; }
    setRoleLoading(true);
    const { data } = await supabase.from('booking_staff_roles').select('role,active').eq('user_id', current.user.id).maybeSingle();
    setRole(data?.active ? data.role : null);
    setRoleLoading(false);
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabase();
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) {
        setRoleLoading(true);
        const { data: staff } = await supabase.from('booking_staff_roles').select('role,active').eq('user_id', data.session.user.id).maybeSingle();
        setRole(staff?.active ? staff.role : null);
      } else { setRole(null); setRoleLoading(false); }
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, updated) => {
      setSession(updated);
      if (!updated) { setRole(null); setRoleLoading(false); }
      else {
        setRoleLoading(true);
        void supabase.from('booking_staff_roles').select('role,active').eq('user_id', updated.user.id).maybeSingle()
          .then(({ data: staff }) => { setRole(staff?.active ? staff.role : null); setRoleLoading(false); });
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const value = useMemo(() => ({
    session, user: session?.user ?? null, loading, roleLoading,
    isStaff: role === 'staff' || role === 'admin', isAdmin: role === 'admin', refreshRole,
  }), [session, loading, roleLoading, role]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
