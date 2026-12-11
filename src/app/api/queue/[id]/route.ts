import { NextResponse } from 'next/server';
import { authenticatedClient } from '@/lib/server-auth';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticatedClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const { data, error } = await auth.supabase.rpc('get_queue_status', { p_appointment_id: id });
  if (error) return NextResponse.json({ error: 'Could not load queue position.' }, { status: 403 });
  return NextResponse.json({ queue: data?.[0] ?? null });
}
