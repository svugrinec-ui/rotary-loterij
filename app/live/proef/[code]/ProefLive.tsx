'use client';

import { useEffect, useState } from 'react';
import { publicClient } from '@/lib/supabase';
import { proefKanaal } from '@/lib/proef';
import TrekkingLiveView from '@/components/TrekkingLiveView';
import type { TrekkingLive } from '@/lib/types';

export default function ProefLive({ code }: { code: string }) {
  const [stand, setStand] = useState<TrekkingLive | null>(null);

  useEffect(() => {
    const sb = publicClient();
    const kanaal = sb
      .channel(proefKanaal(code))
      .on('broadcast', { event: 'stand' }, ({ payload }) => setStand(payload as TrekkingLive))
      .subscribe();
    return () => {
      void sb.removeChannel(kanaal);
    };
  }, [code]);

  const banner = <div className="proef-banner">🧪 Proef — alleen zichtbaar met deze link</div>;

  if (!stand || stand.fase === 'klaar') {
    return (
      <div className="live-wacht">
        {banner}
        <h1>{stand ? 'Proef afgelopen' : 'Wachten op de proef…'}</h1>
        <p className="muted">
          {stand
            ? 'Start op de laptop een nieuwe proef om het nog eens te zien.'
            : 'Druk op de laptop op "Start" in de proef. Je hoeft deze pagina niet te verversen.'}
        </p>
      </div>
    );
  }

  return (
    <>
      {banner}
      <TrekkingLiveView stand={stand} rondeNaam="Proef" rol={null} mijn={null} setMijn={() => {}} />
    </>
  );
}
