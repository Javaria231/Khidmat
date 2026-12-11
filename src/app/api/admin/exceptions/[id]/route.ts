import { NextResponse } from 'next/server';
import { staffClient } from '@/lib/server-auth';

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await staffClient(request);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const { error } = await auth.supabase.rpc('delete_schedule_exception', { p_exception_id: id });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ success: true });
}
