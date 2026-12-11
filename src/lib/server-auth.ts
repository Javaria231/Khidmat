import { getBearerToken, getRequestSupabase } from '@/lib/supabase';

export async function authenticatedClient(request: Request) {
  const token = getBearerToken(request);
  if (!token) return { error: 'Please sign in to continue.', status: 401 as const };
  const supabase = getRequestSupabase(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { error: 'Your session is invalid or expired. Please sign in again.', status: 401 as const };
  return { supabase, user: data.user };
}

export async function staffClient(request: Request) {
  const result = await authenticatedClient(request);
  if ('error' in result) return result;
  const { data: role, error } = await result.supabase
    .from('booking_staff_roles').select('role,active').eq('user_id', result.user.id).maybeSingle();
  if (error || !role?.active || !['staff', 'admin'].includes(role.role)) {
    return { error: 'You do not have permission to perform this action.', status: 403 as const };
  }
  return result;
}
