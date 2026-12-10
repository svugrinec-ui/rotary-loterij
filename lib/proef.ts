import { DB_SCHEMA } from '@/lib/demo';

/**
 * Proef van een bekendmaking: gaat niet via de live-stand in de database (die ziet iedereen,
 * en tijdens een live-stand kunnen er geen loten bij), maar via een los realtime-kanaal met
 * een geheime code. Alleen telefoons met de proeflink (/live/proef/<code>) kijken mee.
 */
export const proefKanaal = (code: string) => `bm-proef-${DB_SCHEMA}-${code}`;

export function nieuweProefCode(): string {
  const tekens = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(r, (b) => tekens[b % tekens.length]).join('');
}

export const geldigeProefCode = (code: string) => /^[a-z0-9]{10}$/.test(code);
