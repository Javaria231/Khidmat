import { NextResponse } from 'next/server';
import { getCatalogSupabase } from '@/lib/supabase';

export async function GET() {
  try {
    const { data, error } = await getCatalogSupabase().from('facilities')
      .select('*,departments(*,doctors(*))')
      .order('name', { ascending: true });
    if (error) throw error;
    return NextResponse.json({ facilities: data });
  } catch (e: any) {
    console.error('CATALOG ERROR:', e);
    return NextResponse.json({ error: 'Could not load BMKC facilities.', detail: e?.message || String(e) }, { status: 503 });
  }
}