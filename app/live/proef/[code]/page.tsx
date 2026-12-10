import { notFound } from 'next/navigation';
import { geldigeProefCode } from '@/lib/proef';
import ProefLive from './ProefLive';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Proef bekendmaking', robots: { index: false } };

/** Telefoonkant van een proef-bekendmaking: alleen wie deze link heeft, kijkt mee. */
export default async function ProefPagina({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!geldigeProefCode(code)) notFound();
  return <ProefLive code={code} />;
}
