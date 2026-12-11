import { NextRequest, NextResponse } from 'next/server';
import { authenticatedClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await authenticatedClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await auth.supabase.from('appointments')
    .select('*,facilities(name),departments(name),doctors(name),queue_tokens(token_number,status)')
    .order('appointment_date', { ascending: false }).order('slot_start', { ascending: true });
  if (error) return NextResponse.json({ error: 'Could not load appointments.' }, { status: 400 });
  return NextResponse.json({ appointments: data });
}

export async function POST(request: Request) {
  const auth = await authenticatedClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const body = await request.json();
    if (typeof body.doctor_id !== 'string' || typeof body.date !== 'string' || typeof body.slot_start !== 'string') {
      return NextResponse.json({ error: 'Select a doctor, date, and time.' }, { status: 400 });
    }
    const { data, error } = await auth.supabase.rpc('create_booking', {
      p_doctor_id: body.doctor_id, p_date: body.date, p_slot_start: body.slot_start,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ booking: data?.[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'The appointment could not be created.' }, { status: 400 });
  }
}
