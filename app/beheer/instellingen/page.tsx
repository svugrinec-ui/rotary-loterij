import BeheerPagina from '../BeheerPagina';

export const dynamic = 'force-dynamic';

export default function Pagina({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  return <BeheerPagina searchParams={searchParams} onderdeel="instellingen" />;
}
