import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supabase';
import { isAdmin, magBekendmaking } from '@/lib/auth';
import type { TrekkingFase } from '@/lib/types';

export const runtime = 'nodejs';

const FASES: TrekkingFase[] = ['wachten', 'rollen', 'onthuld', 'klaar'];

interface Body {
  ronde_id?: string;
  fase?: string;
  prijs_label?: string | null;
  prijs_foto?: string | null;
  prijs_index?: number;
  prijs_totaal?: number;
  hoofdprijs?: boolean;
  winnaar_lotnummer?: number | null;
  winnaar_naam?: string | null;
  pool_nummers?: number[];
  soort?: string;
  onthul_foto?: string | null;
  pool_namen?: string[];
  pool_leden?: { leden?: unknown; winnaar?: unknown } | null;
}

/** Alleen foto's uit onze eigen opslag, geen willekeurig adres. */
function eigenFoto(url: unknown): string | null {
  const basis = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return typeof url === 'string' && !!basis && url.startsWith(`${basis}/storage/v1/object/public/fotos/`) ? url : null;
}

/**
 * Zet de stand van de live trekking. Alleen de beheerder schrijft hier; de
 * publieke pagina /live leest dezelfde rij mee via Realtime, zodat alle
 * telefoons in de zaal hetzelfde moment zien.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Niet ingelogd.' }, { status: 401 });
  }

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ongeldige aanvraag.' }, { status: 400 });
  }

  // Een bekendmaking uitzenden mag (voorlopig) alleen de voorzitter van de loterijcommissie.
  if (body.soort === 'bekendmaking' && !(await magBekendmaking())) {
    return NextResponse.json({ error: 'Alleen de voorzitter van de loterijcommissie.' }, { status: 403 });
  }

  const rondeId = body.ronde_id;
  const fase = body.fase as TrekkingFase | undefined;
  if (!rondeId || !fase || !FASES.includes(fase)) {
    return NextResponse.json({ error: 'Ronde of fase ontbreekt.' }, { status: 400 });
  }

  const rij: Record<string, unknown> = {
    ronde_id: rondeId,
    fase,
    prijs_label: body.prijs_label ?? null,
    // Alleen een foto uit onze eigen opslag als teaser, geen willekeurig adres.
    prijs_foto: eigenFoto(body.prijs_foto),
    soort: body.soort === 'bekendmaking' ? 'bekendmaking' : 'trekking',
    // De geheime foto alleen bij de onthulling zelf; daarvoor nooit naar de telefoons.
    onthul_foto: fase === 'onthuld' ? eigenFoto(body.onthul_foto) : null,
    prijs_index: Number(body.prijs_index ?? 0),
    prijs_totaal: Number(body.prijs_totaal ?? 0),
    hoofdprijs: Boolean(body.hoofdprijs),
    winnaar_lotnummer: body.winnaar_lotnummer ?? null,
    winnaar_naam: body.winnaar_naam ?? null,
    bijgewerkt_op: new Date().toISOString(),
  };
  // Bekendmaking: alleen korte voornamen voor de pot, hooguit 200.
  if (Array.isArray(body.pool_namen)) {
    rij.pool_namen = body.pool_namen
      .filter((n): n is string => typeof n === 'string')
      .map((n) => n.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 200);
  }
  // Bekendmaking: korte namen + foto's (alleen uit onze eigen opslag), hooguit 200.
  if (body.pool_leden === null) rij.pool_leden = null;
  else if (body.pool_leden && Array.isArray(body.pool_leden.leden)) {
    const leden = (body.pool_leden.leden as { n?: unknown; f?: unknown }[])
      .filter((l) => typeof l?.n === 'string' && l.n.trim())
      .slice(0, 200)
      .map((l) => ({ n: (l.n as string).trim().slice(0, 30), f: eigenFoto(l.f) }));
    const w = body.pool_leden.winnaar;
    rij.pool_leden = { leden, winnaar: fase === 'onthuld' && typeof w === 'string' ? w.slice(0, 30) : null };
  }
  // De pool sturen we alleen mee bij de start; daarna blijft die staan.
  if (Array.isArray(body.pool_nummers)) {
    rij.pool_nummers = body.pool_nummers.map((n) => Number(n)).filter(Number.isFinite);
  }

  const { error } = await serviceClient()
    .from('trekking_live')
    .upsert(rij, { onConflict: 'ronde_id' });

  if (error) {
    return NextResponse.json({ error: 'Opslaan mislukt.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
