'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { publicClient } from '@/lib/supabase';
import { nieuweProefCode, proefKanaal } from '@/lib/proef';
import Link from 'next/link';
import FotoKiezer from '@/components/FotoKiezer';
import BekendmakingBeeld, { onthulDuur } from '@/components/BekendmakingBeeld';
import {
  maakBekendmaking,
  wijzigBekendmaking,
  verplaatsBekendmaking,
  verwijderBekendmaking,
} from '@/lib/actions';
import type { Bekendmaking } from '@/lib/types';
import { prijsPlekken } from '@/lib/prijzen';

const ROL_MS = 3200; // spanning opbouwen vóór de naam valt
const ROL_MS_FINALE = 6000; // de laatste (grootste) bekendmaking: langer tromgeroffel

type Fase = 'wachten' | 'rollen' | 'onthuld' | 'klaar';

interface Props {
  rondeId: string;
  rondeNaam: string;
  onthullingen: Bekendmaking[];
  /** Leden (uit de club-app) voor de gokkast: naam + profielfoto. */
  leden: { naam: string; foto: string | null }[];
}

function Melding({ rondeId }: { rondeId: string }) {
  const [bezig, setBezig] = useState(false);
  const [uitkomst, setUitkomst] = useState<string | null>(null);
  async function stuur() {
    setBezig(true);
    setUitkomst(null);
    try {
      const res = await fetch('/api/admin/bekendmaking-melding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ronde_id: rondeId }),
      });
      const d = (await res.json().catch(() => ({}))) as { aantal?: number; viaClub?: number; viaLoterij?: number; fout?: string };
      if (!res.ok) throw new Error(d.fout ?? 'Versturen is niet gelukt.');
      setUitkomst(
        d.aantal
          ? `Verstuurd: ${d.viaClub ?? 0} via de club-app, ${d.viaLoterij ?? 0} via de loterij-app.`
          : 'Verstuurd, maar nog niemand heeft meldingen aan.',
      );
    } catch (e) {
      setUitkomst(e instanceof Error ? e.message : 'Versturen is niet gelukt.');
    } finally {
      setBezig(false);
    }
  }
  return (
    <div className="trekking-aankondigen">
      <button className="btn btn-gold" type="button" onClick={stuur} disabled={bezig}>
        {bezig ? 'Versturen…' : '📣 Melding: zo meteen een bekendmaking'}
      </button>
      <p>{uitkomst ?? 'Alle leden met meldingen aan pakken de app erbij. Wat er bekend wordt gemaakt, staat er niet in.'}</p>
    </div>
  );
}

function Fotos({ b }: { b?: Bekendmaking }) {
  return (
    <div className="bm-beheer-fotos">
      <div>
        <label>Zichtbare foto (vooraf in beeld)</label>
        {b?.teaser_foto && (
          <div className="teaser-huidig">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.teaser_foto} alt="" />
            <label className="teaser-weg">
              <input type="checkbox" name="teaser_foto_weg" value="1" /> Weghalen
            </label>
          </div>
        )}
        <FotoKiezer name="teaser_foto" label={b?.teaser_foto ? 'Andere foto' : undefined} />
      </div>
      <div>
        <label>🔒 Geheime foto (pas bij de onthulling)</label>
        {b?.onthul_foto && (
          <div className="teaser-huidig">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.onthul_foto} alt="" />
            <label className="teaser-weg">
              <input type="checkbox" name="onthul_foto_weg" value="1" /> Weghalen
            </label>
          </div>
        )}
        <FotoKiezer name="onthul_foto" label={b?.onthul_foto ? 'Andere foto' : undefined} />
      </div>
    </div>
  );
}

function LeegVak({ plek, rondeId }: { plek: number; rondeId: string }) {
  return (
    <form className="panel prijs-leeg" action={maakBekendmaking}>
      <input type="hidden" name="ronde_id" value={rondeId} />
      <input type="hidden" name="volgorde" value={plek} />
      <h3 className="prijs-plek">Bekendmaking {plek + 1}</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
        Nog leeg. Lege vakken worden overgeslagen.
      </p>
      <div className="inline-form">
        <div>
          <label>Rol (zichtbaar vooraf)</label>
          <input name="rol" type="text" placeholder={plek === 0 ? 'Nieuwe voorzitter' : 'Nieuwe secretaris, penningmeester, …'} required />
        </div>
        <div>
          <label>🔒 Naam (geheim)</label>
          <input name="naam" type="text" placeholder="Voor- en achternaam" required />
        </div>
      </div>
      <Fotos />
      <div style={{ marginTop: 14 }}>
        <button className="btn" type="submit">
          Bekendmaking {plek + 1} opslaan
        </button>
      </div>
    </form>
  );
}

/** Korte namen voor de telefoons: de voornaam, bij dubbele voornamen met de eerste letter van de achternaam. */
function korteNamen(namen: string[]): Record<string, string> {
  const delen = (n: string) => n.trim().split(/\s+/);
  const telVoor = new Map<string, number>();
  namen.forEach((n) => telVoor.set(delen(n)[0], (telVoor.get(delen(n)[0]) ?? 0) + 1));
  const uit: Record<string, string> = {};
  const gebruikt = new Set<string>();
  for (const n of namen) {
    const d = delen(n);
    let k = d[0];
    if ((telVoor.get(d[0]) ?? 0) > 1 && d.length > 1) k = `${d[0]} ${d[d.length - 1][0]}.`;
    if (gebruikt.has(k)) k = n.trim();
    gebruikt.add(k);
    uit[n.trim()] = k;
  }
  return uit;
}

export default function BekendmakingShow({ rondeId, rondeNaam, onthullingen, leden }: Props) {
  const ledenNamen = useMemo(() => leden.map((l) => l.naam), [leden]);
  // Foto's alleen op het grote scherm; de telefoons (openbare live-stand) krijgen ze niet.
  const fotos = useMemo(
    () => Object.fromEntries(leden.filter((l) => l.foto).map((l) => [l.naam, l.foto as string])),
    [leden],
  );
  // Op de telefoons korte namen ("Jan", bij dubbele voornamen "Jan V.") met de foto erbij.
  const kort = useMemo(() => korteNamen(ledenNamen), [ledenNamen]);
  const voornamen = useMemo(() => ledenNamen.map((n) => kort[n]), [ledenNamen, kort]);
  const poolLeden = useMemo(() => leden.map((l) => ({ n: kort[l.naam], f: l.foto })), [leden, kort]);
  const [bezig, setBezig] = useState(false);
  const [index, setIndex] = useState(0);
  const [fase, setFase] = useState<Fase>('wachten');
  const [klaarVoorVolgende, setKlaarVoorVolgende] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const totaal = onthullingen.length;
  const huidige = onthullingen[index];
  const finale = totaal > 1 && index === totaal - 1;
  // Altijd drie vakken in beeld (plus één leeg achter de laatste), net als bij de prijzen.
  const plekken = prijsPlekken(onthullingen.map((o) => ({ ...o, sort: o.volgorde })));
  const opPlek = new Map(plekken.map((p) => [p.plek, onthullingen.find((o) => o.id === p.e.id)!]));
  const aantalVakken = Math.min(20, Math.max(3, (plekken.at(-1)?.plek ?? -1) + 2));

  // ---------- Proef: alleen naar telefoons met de proeflink ----------
  const [proefCode, setProefCode] = useState<string | null>(null);
  const [proefQr, setProefQr] = useState<string>('');
  const proefKanaalRef = useRef<RealtimeChannel | null>(null);
  const proefLaatste = useRef<Record<string, unknown> | null>(null);
  const proefUrl = proefCode ? `${typeof window !== 'undefined' ? window.location.origin : ''}/live/proef/${proefCode}` : '';

  useEffect(() => {
    if (!proefCode) return;
    const sb = publicClient();
    const kanaal = sb.channel(proefKanaal(proefCode));
    kanaal.subscribe();
    proefKanaalRef.current = kanaal;
    QRCode.toString(`${window.location.origin}/live/proef/${proefCode}`, {
      type: 'svg',
      margin: 1,
      color: { dark: '#17458f', light: '#ffffff' },
    }).then(setProefQr, () => setProefQr(''));
    // Telefoons die later de link openen, krijgen elke 2 seconden de laatste stand.
    const tik = setInterval(() => {
      if (proefLaatste.current) void kanaal.send({ type: 'broadcast', event: 'stand', payload: proefLaatste.current });
    }, 2000);
    return () => {
      clearInterval(tik);
      proefKanaalRef.current = null;
      void sb.removeChannel(kanaal);
    };
  }, [proefCode]);

  function zendUit(f: Fase, i: number, proef = proefCode) {
    const b = onthullingen[i];
    const stand = {
        ronde_id: rondeId,
        soort: 'bekendmaking',
        fase: f,
        prijs_label: f === 'klaar' ? null : b?.rol ?? null,
        prijs_foto: f === 'klaar' ? null : b?.teaser_foto ?? null,
        prijs_index: i,
        prijs_totaal: totaal,
        // De naam en de geheime foto gaan pas mee bij de onthulling zelf.
        winnaar_naam: f === 'onthuld' ? b?.naam ?? null : null,
        onthul_foto: f === 'onthuld' ? b?.onthul_foto ?? null : null,
        pool_nummers: [],
        pool_namen: f === 'klaar' ? [] : voornamen,
        // De winnaar (korte naam, voor zijn foto) gaat pas mee bij de onthulling.
        pool_leden: f === 'klaar' ? null : { leden: poolLeden, winnaar: f === 'onthuld' && b ? kort[b.naam.trim()] ?? null : null },
    };
    if (proef) {
      const payload = { ...stand, hoofdprijs: false, winnaar_lotnummer: null, bijgewerkt_op: new Date().toISOString() };
      proefLaatste.current = payload;
      void proefKanaalRef.current?.send({ type: 'broadcast', event: 'stand', payload });
      return;
    }
    fetch('/api/admin/trekking-live', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stand),
    }).catch(() => {});
  }

  function stopTimers() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  function start(proef: string | null = null) {
    setProefCode(proef);
    proefLaatste.current = null;
    stopTimers();
    setIndex(0);
    setFase('wachten');
    setKlaarVoorVolgende(false);
    setBezig(true);
    zendUit('wachten', 0, proef);
  }

  function onthul() {
    if (fase !== 'wachten' || !huidige) return;
    setFase('rollen');
    zendUit('rollen', index);
    timers.current.push(
      setTimeout(() => {
        setFase('onthuld');
        zendUit('onthuld', index);
        timers.current.push(setTimeout(() => setKlaarVoorVolgende(true), onthulDuur(huidige.naam, finale)));
      }, finale ? ROL_MS_FINALE : ROL_MS),
    );
  }

  function volgende() {
    stopTimers();
    setKlaarVoorVolgende(false);
    if (index + 1 >= totaal) {
      sluit();
      return;
    }
    setIndex(index + 1);
    setFase('wachten');
    zendUit('wachten', index + 1);
  }

  function sluit() {
    stopTimers();
    zendUit('klaar', index);
    // Proef: het kanaal nog even open laten, zodat "klaar" de telefoons bereikt.
    if (proefCode) timers.current.push(setTimeout(() => setProefCode(null), 4000));
    setBezig(false);
    setFase('wachten');
    setIndex(0);
    setKlaarVoorVolgende(false);
  }

  // ---------- De show op het grote scherm ----------
  if (bezig && huidige) {
    return (
      <div className="trekking-overlay">
        {proefCode && <div className="proef-banner">🧪 Proef — alleen zichtbaar met de proeflink</div>}
        {proefCode && fase === 'wachten' && (
          <div className="proef-link">
            {proefQr && <div className="proef-qr" dangerouslySetInnerHTML={{ __html: proefQr }} />}
            <div>
              <strong>Scan met je telefoon</strong>
              <br />
              <a href={proefUrl} target="_blank" rel="noreferrer">
                {proefUrl}
              </a>
            </div>
          </div>
        )}
        <div className="trekking-ronde">{rondeNaam}</div>
        <BekendmakingBeeld
          fase={fase}
          rol={huidige.rol}
          index={index}
          totaal={totaal}
          naam={fase === 'onthuld' ? huidige.naam : null}
          teaser={huidige.teaser_foto}
          onthulFoto={huidige.onthul_foto}
          sleutel={`${index}`}
          finale={finale}
          namen={ledenNamen}
          fotos={fotos}
        />
        <div className="trekking-actions">
          {fase === 'wachten' && (
            <button className="btn btn-gold btn-groot" onClick={onthul}>
              Onthul
            </button>
          )}
          {fase === 'onthuld' && klaarVoorVolgende && (
            <button className="btn btn-groot" onClick={volgende}>
              {index + 1 >= totaal ? 'Afsluiten' : 'Volgende →'}
            </button>
          )}
        </div>
        <button className="trekking-sluit" onClick={sluit} aria-label="Sluiten">
          ✕
        </button>
      </div>
    );
  }

  // ---------- Voorbereiden ----------
  return (
    <>
      <p style={{ marginTop: 20 }}>
        <Link href={`/beheer/ronde/${rondeId}`}>← Terug naar ronde</Link>
      </p>
      <h1>Bekendmaking — {rondeNaam}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Een feestelijke onthulling met dezelfde show als de trekking, maar zonder loten: de uitkomst
        leg je hier vooraf vast. Namen en geheime foto&apos;s ziet niemand vóór het onthullen, ook niet
        via de app. De loterijtrekking zelf blijft gewoon eerlijk en apart.
      </p>

      <section>
        <div className="section-head">
          <h2>Onthullingen</h2>
          <span className="sub">In deze volgorde; zet de grootste als laatste</span>
        </div>

        {Array.from({ length: aantalVakken }, (_, plek) => {
          const b = opPlek.get(plek);
          if (!b) return <LeegVak key={`leeg-${plek}`} plek={plek} rondeId={rondeId} />;
          const i = onthullingen.indexOf(b);
          return (
            <form className="panel" action={wijzigBekendmaking} key={b.id}>
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="ronde_id" value={rondeId} />
            <div className="bm-beheer-kop">
              <h3 className="prijs-plek">
                Bekendmaking {plek + 1} · {b.rol}
              </h3>
              <div className="row-actions">
                <button className="btn btn-ghost btn-sm" formAction={verplaatsBekendmaking} name="richting" value="op" disabled={i === 0} formNoValidate aria-label="Eerder">
                  ↑
                </button>
                <button className="btn btn-ghost btn-sm" formAction={verplaatsBekendmaking} name="richting" value="neer" disabled={i === totaal - 1} formNoValidate aria-label="Later">
                  ↓
                </button>
              </div>
            </div>
            <div className="inline-form">
              <div>
                <label>Rol (zichtbaar vooraf)</label>
                <input name="rol" type="text" defaultValue={b.rol} required />
              </div>
              <div>
                <label>🔒 Naam (geheim)</label>
                <input name="naam" type="text" defaultValue={b.naam} required />
              </div>
            </div>
            <Fotos b={b} />
            <div className="row-actions" style={{ marginTop: 14 }}>
              <button className="btn" type="submit">
                Opslaan
              </button>
              <button
                className="btn btn-danger btn-sm"
                formAction={verwijderBekendmaking}
                formNoValidate
                onClick={(e) => {
                  if (!window.confirm(`"${b.rol}" verwijderen?`)) e.preventDefault();
                }}
              >
                Verwijder
              </button>
            </div>
          </form>
          );
        })}
      </section>

      {totaal > 0 && (
        <section>
          <div className="section-head">
            <h2>Op de avond</h2>
          </div>
          <Melding rondeId={rondeId} />
          <div className="panel">
            <p className="muted" style={{ marginTop: 0 }}>
              Wat je hier doet, verschijnt tegelijk op de telefoons van iedereen die de app open
              heeft. Per onthulling: eerst de rol en de zichtbare foto, dan &quot;Onthul&quot;: de
              gokkast draait, remt af en stopt op de naam, daarna draait de geheime foto om.
            </p>
            <button className="btn btn-gold btn-groot" onClick={() => start()}>
              🎉 Start bekendmaking
            </button>
            <p className="muted" style={{ margin: '14px 0 6px' }}>
              Eerst oefenen? De proef speelt precies dezelfde show af, maar alleen op telefoons die
              de proeflink openen. Andere leden zien niets en kunnen gewoon loten kopen.
            </p>
            <button className="btn" onClick={() => start(nieuweProefCode())}>
              🧪 Proef (alleen met proeflink)
            </button>
            <button
              className="trekking-herkans"
              style={{ display: 'block' }}
              onClick={() => zendUit('klaar', 0)}
            >
              Blijft er iets op de telefoons staan? Zaalscherm sluiten
            </button>
          </div>
        </section>
      )}
    </>
  );
}
