import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supabase';
import { trekkingActief } from '@/lib/trekkingActief';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Voor de club-app (Agenda): bij welke clubavond loopt nu iets live (trekking of bekendmaking)?
// Dan toont de Agenda daar "Live – kijk mee". Alleen met de geheime LOTERIJ_KOPPELSLEUTEL.
function toegestaan(req: Request): boolean {
  const gegeven = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const s = process.env.LOTERIJ_KOPPELSLEUTEL;
  if (!s || s.length < 32) return false;
  const b = Buffer.from(s);
  return b.length === gegeven.length && timingSafeEqual(b, gegeven);
}

export async function GET(req: Request) {
  if (!toegestaan(req)) return NextResponse.json({ fout: 'Niet toegestaan' }, { status: 401 });
  const sb = serviceClient();
  const { data } = await sb
    .from('trekking_live')
    .select('ronde_id, soort, fase, bijgewerkt_op')
    .order('bijgewerkt_op', { ascending: false })
    .limit(5);
  const actief = ((data ?? []) as { ronde_id: string; soort: string | null; fase: string; bijgewerkt_op: string }[]).filter(
    (s) => trekkingActief(s),
  );
  if (!actief.length) return NextResponse.json({ live: [] }, { headers: { 'Cache-Control': 'no-store' } });
  const { data: rondes } = await sb
    .from('rondes')
    .select('id, bijeenkomst_id')
    .in('id', actief.map((s) => s.ronde_id));
  const avond = new Map(((rondes ?? []) as { id: string; bijeenkomst_id: string | null }[]).map((r) => [r.id, r.bijeenkomst_id]));
  const live = actief
    .map((s) => ({ bijeenkomst_id: avond.get(s.ronde_id) ?? null, soort: s.soort ?? 'trekking' }))
    .filter((l) => l.bijeenkomst_id);
  return NextResponse.json({ live }, { headers: { 'Cache-Control': 'no-store' } });
}
