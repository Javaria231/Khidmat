import { NextRequest, NextResponse } from 'next/server';
import { authenticatedClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await authenticatedClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const doctorId = request.nextUrl.searchParams.get('doctor_id');
  const date = request.nextUrl.searchParams.get('date');
  if (!doctorId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'Choose a doctor and a valid appointment date.' }, { status: 400 });
  }
  const { data, error } = await auth.supabase.rpc('get_available_slots', { p_doctor_id: doctorId, p_date: date });
  if (error) return NextResponse.json({ error: 'Could not load available times.' }, { status: 400 });
  return NextResponse.json({ slots: data?.map((row: { slot_start: string }) => row.slot_start) ?? [] });
}
