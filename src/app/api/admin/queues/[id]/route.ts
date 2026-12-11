import { NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  let input: { action?: string; appointment_id?: string };
  try { input = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  if (input.action === 'next') {
    const { data, error } = await auth.supabase.rpc('call_next_token', { p_queue_id: id });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ result: data?.[0] });
  }
  if (!input.appointment_id || !['completed', 'skipped', 'cancelled'].includes(input.action ?? '')) {
    return NextResponse.json({ error: 'Choose a valid queue action.' }, { status: 400 });
  }
  const { error } = await auth.supabase.rpc('update_queue_token', {
    p_appointment_id: input.appointment_id, p_status: input.action,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ success: true });
}
