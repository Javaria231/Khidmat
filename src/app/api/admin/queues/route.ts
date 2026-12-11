import { NextRequest, NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function GET(request: NextRequest) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const date = request.nextUrl.searchParams.get('date') || new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const { data, error } = await auth.supabase.from('daily_queues')
    .select('id,doctor_id,queue_date,last_token_number,current_token_number,doctors(name,department_id,departments(name,facility_id,facilities(name)))')
    .eq('queue_date', date).order('created_at');
  if (error) return NextResponse.json({ error: 'Could not load queues.' }, { status: 400 });
  const queues = await Promise.all((data || []).map(async (queue) => {
    const { data: tokens } = await auth.supabase.from('queue_tokens')
      .select('id,token_number,status,appointment_id,appointments(id,slot_start,slot_end,status,patient_profiles(full_name,phone))')
      .eq('queue_id', queue.id).order('token_number');
    return { ...queue, tokens: tokens || [] };
  }));
  return NextResponse.json({ queues });
}
