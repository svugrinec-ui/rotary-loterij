import { redirect, notFound } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { serviceClient } from '@/lib/supabase';
import type { Bekendmaking, Ronde } from '@/lib/types';
import BekendmakingShow from './BekendmakingShow';
import { haalLedenNamen } from '@/lib/platformMelding';

export const dynamic = 'force-dynamic';

/**
 * Bekendmaking: vooraf vastgelegde onthullingen (bijv. de nieuwe voorzitter) met dezelfde
 * live-show als de trekking, maar zonder loten. Alleen voor de loterijcommissie.
 */
export default async function BekendmakingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect('/beheer');
  const { id } = await params;
  const sb = serviceClient();

  const { data: rondeData } = await sb.from('rondes').select('*').eq('id', id).single();
  const ronde = rondeData as Ronde | null;
  if (!ronde) notFound();

  const ledenNamen = await haalLedenNamen();
  const { data } = await sb
    .from('bekendmakingen')
    .select('*')
    .eq('ronde_id', id)
    .order('volgorde')
    .order('created_at');

  return (
    <BekendmakingShow
      rondeId={ronde.id}
      rondeNaam={ronde.naam}
      onthullingen={(data as Bekendmaking[] | null) ?? []}
      ledenNamen={ledenNamen}
    />
  );
}
