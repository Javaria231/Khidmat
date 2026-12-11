import { NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  try {
    const input = await request.json();
    const allowed = ['weekday', 'starts_at', 'ends_at', 'appointment_duration_minutes', 'average_consultation_minutes', 'daily_capacity', 'effective_from', 'effective_until', 'active'];
    const update = Object.fromEntries(Object.entries(input).filter(([key]) => allowed.includes(key)));
    if (!Object.keys(update).length) return NextResponse.json({ error: 'No schedule changes were provided.' }, { status: 400 });
    const { data, error } = await auth.supabase.from('doctor_schedules').update(update).eq('id', id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ schedule: data });
  } catch { return NextResponse.json({ error: 'Could not update the schedule.' }, { status: 400 }); }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const { error } = await auth.supabase.from('doctor_schedules').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ success: true });
}
