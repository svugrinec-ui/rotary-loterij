import { redirect, notFound } from 'next/navigation';
import { isAdmin, magBekendmaking } from '@/lib/auth';
import Link from 'next/link';
import { serviceClient } from '@/lib/supabase';
import type { Bekendmaking, Ronde } from '@/lib/types';
import BekendmakingShow from './BekendmakingShow';
import { haalLeden } from '@/lib/platformMelding';

export const dynamic = 'force-dynamic';

/**
 * Bekendmaking: vooraf vastgelegde onthullingen (bijv. de nieuwe voorzitter) met dezelfde
 * live-show als de trekking, maar zonder loten. Alleen voor de loterijcommissie.
 */
export default async function BekendmakingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect('/beheer');
  const { id } = await params;
  if (!(await magBekendmaking())) {
    return (
      <div className="panel" style={{ marginTop: 20 }}>
        <h1 style={{ marginTop: 0 }}>🎉 Bekendmaking</h1>
        <p>
          Voorlopig kan alleen de voorzitter van de loterijcommissie een bekendmaking voorbereiden en doen.
        </p>
        <p className="muted">
          Ben jij dat? Open het loterijbeheer dan via de club-app (Meer → Loterijbeheer), niet met het wachtwoord.
        </p>
        <p>
          <Link href={`/beheer/ronde/${id}`}>← Terug naar de ronde</Link>
        </p>
      </div>
    );
  }
  const sb = serviceClient();

  const { data: rondeData } = await sb.from('rondes').select('*').eq('id', id).single();
  const ronde = rondeData as Ronde | null;
  if (!ronde) notFound();

  const leden = await haalLeden();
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
      leden={leden}
    />
  );
}
