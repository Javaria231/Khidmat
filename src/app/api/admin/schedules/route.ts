import { NextRequest, NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const doctorId = request.nextUrl.searchParams.get('doctor_id');
  let query = auth.supabase.from('doctor_schedules').select('*').order('weekday').order('starts_at');
  if (doctorId) query = query.eq('doctor_id', doctorId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Could not load schedules.' }, { status: 400 });
  return NextResponse.json({ schedules: data });
}

export async function POST(request: Request) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const input = await request.json();
    const { doctor_id, weekday, starts_at, ends_at, appointment_duration_minutes, average_consultation_minutes, daily_capacity, effective_from, effective_until } = input;
    if (!doctor_id || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !starts_at || !ends_at
      || !Number.isInteger(appointment_duration_minutes) || !Number.isInteger(average_consultation_minutes)
      || !Number.isInteger(daily_capacity) || daily_capacity < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(effective_from)
      || (effective_until && (!/^\d{4}-\d{2}-\d{2}$/.test(effective_until) || effective_until < effective_from))) {
      return NextResponse.json({ error: 'Complete all schedule fields with valid values.' }, { status: 400 });
    }
    const { data, error } = await auth.supabase.from('doctor_schedules').insert({
      doctor_id, weekday, starts_at, ends_at, appointment_duration_minutes,
      average_consultation_minutes, daily_capacity, effective_from, effective_until: effective_until || null,
    }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ schedule: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not save the schedule.' }, { status: 400 });
  }
}
