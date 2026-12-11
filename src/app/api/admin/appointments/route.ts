import { NextRequest, NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const params = request.nextUrl.searchParams;
  let query = auth.supabase.from('appointments')
    .select('*,facilities(name),departments(name),doctors(name),patient_profiles(full_name,phone),queue_tokens(token_number,status)')
    .order('appointment_date', { ascending: true }).order('slot_start', { ascending: true });
  for (const key of ['appointment_date', 'facility_id', 'department_id', 'doctor_id', 'status'] as const) {
    const value = params.get(key);
    if (value) query = query.eq(key, value);
  }
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Could not load appointment list.' }, { status: 400 });
  return NextResponse.json({ appointments: data });
}
