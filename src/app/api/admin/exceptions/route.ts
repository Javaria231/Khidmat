import { NextRequest, NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const doctorId = request.nextUrl.searchParams.get('doctor_id');
  let query = auth.supabase.from('doctor_schedule_exceptions').select('*').order('exception_date');
  if (doctorId) query = query.eq('doctor_id', doctorId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Could not load schedule exceptions.' }, { status: 400 });
  return NextResponse.json({ exceptions: data });
}

export async function POST(request: Request) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const input = await request.json();
    if (!input.doctor_id || !/^\d{4}-\d{2}-\d{2}$/.test(input.exception_date)) {
      return NextResponse.json({ error: 'Select a doctor and date.' }, { status: 400 });
    }
    const values = {
      doctor_id: input.doctor_id,
      exception_date: input.exception_date,
      is_available: Boolean(input.is_available),
      starts_at: input.is_available ? input.starts_at : null,
      ends_at: input.is_available ? input.ends_at : null,
      appointment_duration_minutes: input.is_available ? Number(input.appointment_duration_minutes) : null,
      average_consultation_minutes: input.is_available ? Number(input.average_consultation_minutes) : null,
      daily_capacity: input.is_available ? Number(input.daily_capacity) : null,
      reason: input.reason || null,
      created_by: auth.user.id,
    };
    if (input.is_available && (!values.starts_at || !values.ends_at || values.ends_at <= values.starts_at
      || (values.appointment_duration_minutes ?? 0) < 5 || (values.average_consultation_minutes ?? 0) < 1
      || (values.daily_capacity ?? 0) < 1)) {
      return NextResponse.json({ error: 'Enter valid hours, duration, and capacity.' }, { status: 400 });
    }
    const { data, error } = await auth.supabase.rpc('save_schedule_exception', {
      p_doctor_id: values.doctor_id,
      p_date: values.exception_date,
      p_is_available: values.is_available,
      p_starts_at: values.starts_at,
      p_ends_at: values.ends_at,
      p_duration: values.appointment_duration_minutes,
      p_average: values.average_consultation_minutes,
      p_capacity: values.daily_capacity,
      p_reason: values.reason,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ exception: data }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Could not save this schedule exception.' }, { status: 400 }); }
}
