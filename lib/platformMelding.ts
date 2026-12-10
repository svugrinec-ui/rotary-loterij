// Meldingen voor leden gaan via de club-app: daar zijn ze ingelogd, dus de
// melding komt zeker bij de juiste persoon. De loterij-app stuurt zelf alleen
// nog naar thuisspelers (en leden die de club-app nog niet gebruiken).

export interface Bereikt {
  naam: string;
  email: string;
}

export async function meldViaClubApp(
  bericht:
    | { soort: 'loten'; leden: { naam: string; email: string }[] }
    | { soort: 'trekking'; deelnemers: { naam: string; contact: string | null }[] }
    | { soort: 'thuis'; bijeenkomst_id: string; deelnemers: { naam: string; contact: string | null }[] }
    | { soort: 'bekendmaking' },
): Promise<Bereikt[]> {
  const basis = process.env.PLATFORM_URL;
  const sleutel = process.env.LOTERIJ_KOPPELSLEUTEL;
  if (!basis || !sleutel) return [];
  try {
    const res = await fetch(`${basis.replace(/\/$/, '')}/koppeling/loterij/melding`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sleutel}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(bericht),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      console.warn('Club-app melding: status', res.status);
      return [];
    }
    return ((await res.json()) as { bereikt?: Bereikt[] }).bereikt ?? [];
  } catch (e) {
    console.warn('Club-app melding mislukt:', (e as Error).message);
    return [];
  }
}

/**
 * De leden (naam + profielfoto) uit de club-app, voor de gokkast bij een bekendmaking.
 * Lukt het niet, dan een lege lijst: de show valt dan terug op sterretjes zonder foto's.
 */
export async function haalLeden(): Promise<{ naam: string; foto: string | null }[]> {
  const basis = process.env.PLATFORM_URL;
  const sleutel = process.env.LOTERIJ_KOPPELSLEUTEL;
  if (!basis || !sleutel) return [];
  try {
    const res = await fetch(`${basis.replace(/\/$/, '')}/koppeling/loterij/leden`, {
      headers: { Authorization: `Bearer ${sleutel}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { namen?: unknown; leden?: unknown };
    if (Array.isArray(data.leden)) {
      return (data.leden as { naam?: unknown; foto?: unknown }[])
        .filter((l) => typeof l.naam === 'string' && !!l.naam.trim())
        .map((l) => ({ naam: l.naam as string, foto: typeof l.foto === 'string' && l.foto.startsWith('https://') ? l.foto : null }));
    }
    return Array.isArray(data.namen)
      ? data.namen.filter((n): n is string => typeof n === 'string' && !!n.trim()).map((naam) => ({ naam, foto: null }))
      : [];
  } catch {
    return [];
  }
}

/** Vraagt de club-app of dit lid voorzitter is van de loterijcommissie. Bij twijfel: nee. */
export async function isLoterijVoorzitter(lidId: string): Promise<boolean> {
  const basis = process.env.PLATFORM_URL;
  const sleutel = process.env.LOTERIJ_KOPPELSLEUTEL;
  if (!basis || !sleutel || !/^[0-9a-f-]{36}$/i.test(lidId)) return false;
  try {
    const res = await fetch(`${basis.replace(/\/$/, '')}/koppeling/loterij/voorzitter?lid=${lidId}`, {
      headers: { Authorization: `Bearer ${sleutel}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    return ((await res.json()) as { voorzitter?: unknown }).voorzitter === true;
  } catch {
    return false;
  }
}
