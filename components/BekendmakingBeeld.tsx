'use client';

import { useEffect, useMemo, useState } from 'react';
import Confetti from '@/components/Confetti';

const LETTER_MS = 110; // tussen twee letters van de naam
const NA_NAAM_MS = 700; // pauze tussen de naam en de geheime foto
const ROL_TEKENS = 'ABCDEFGHIJKLMNOPRSTUVWZ';

/** Hoe lang het duurt tot naam én foto in beeld staan (voor de knoppen op het grote scherm). */
export function onthulDuur(naam: string, finale = false): number {
  return naam.length * letterMs(finale) + NA_NAAM_MS + (finale ? 2600 : 400);
}
/** De finale onthult de naam iets trager: elke letter telt. */
const letterMs = (finale: boolean) => (finale ? 170 : LETTER_MS);

/** Vuurwerk: een paar gouden pijlen die na elkaar openspatten (alleen CSS). */
function Vuurwerk() {
  const [knallen, setKnallen] = useState<{ x: number; y: number; t: number; kleur: string }[]>([]);
  useEffect(() => {
    const kleuren = ['#f7a81b', '#ffd36b', '#ffffff', '#ff8a5c', '#7fc4ff'];
    setKnallen(
      Array.from({ length: 7 }, (_, i) => ({
        x: 10 + Math.random() * 80,
        y: 8 + Math.random() * 45,
        t: i * 0.45 + Math.random() * 0.3,
        kleur: kleuren[i % kleuren.length],
      })),
    );
  }, []);
  return (
    <div className="bm-vuurwerk" aria-hidden="true">
      {knallen.map((k, i) => (
        <div
          key={i}
          className="bm-knal"
          style={{ left: `${k.x}%`, top: `${k.y}%`, animationDelay: `${k.t}s`, ['--kleur' as string]: k.kleur }}
        >
          {Array.from({ length: 14 }, (_, j) => (
            <span key={j} style={{ ['--hoek' as string]: `${(360 / 14) * j}deg`, animationDelay: `${k.t}s` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

interface Props {
  fase: 'wachten' | 'rollen' | 'onthuld' | 'klaar';
  rol: string | null;
  index: number;
  totaal: number;
  naam: string | null;
  teaser: string | null;
  onthulFoto: string | null;
  /** Verandert bij elke nieuwe onthulling: start de animaties opnieuw. */
  sleutel: string;
  /** De laatste (en grootste) bekendmaking: extra feestelijk. */
  finale?: boolean;
  /** Namen voor de pot (beamer: volledige namen, telefoons: voornamen). */
  namen?: string[];
}

/**
 * De pot met namen als gokkast: een rol met namen van leden die naar beneden draait, eerst
 * snel (wazig) en dan steeds trager. Zonder namen: flitsende letters.
 */
function Flits({ namen }: { namen: string[] }) {
  // Alleen opnieuw beginnen als de namen echt anders zijn (de live-stand ververst vaak).
  const sleutel = namen.join('|');
  const lijst = useMemo(() => (sleutel ? sleutel.split('|') : []), [sleutel]);
  const [tekst, setTekst] = useState('? ? ? ? ?');
  const [rol, setRol] = useState<{ strook: string[]; duur: number; tel: number }>({ strook: [], duur: 0, tel: 0 });
  useEffect(() => {
    let weg = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = Date.now();
    const kies = (niet: string[]) => {
      if (lijst.length <= niet.length) return lijst[Math.floor(Math.random() * lijst.length)];
      let n: string;
      do n = lijst[Math.floor(Math.random() * lijst.length)];
      while (niet.includes(n));
      return n;
    };
    let strook: string[] = [];
    if (lijst.length) {
      const a = kies([]); const b = kies([a]); const c = kies([a, b]);
      strook = [a, b, c];
    }
    let tel = 0;
    const tik = () => {
      if (weg) return;
      // Afremmen: hoe langer het duurt, hoe trager de rol.
      const duur = Math.min(620, 60 + (Date.now() - start) * 0.08);
      if (lijst.length) {
        strook = [kies(strook), ...strook.slice(0, 3)];
        tel += 1;
        setRol({ strook, duur, tel });
      } else {
        setTekst(Array.from({ length: 7 }, () => ROL_TEKENS[Math.floor(Math.random() * ROL_TEKENS.length)]).join(' '));
      }
      timer = setTimeout(tik, duur);
    };
    tik();
    return () => {
      weg = true;
      clearTimeout(timer);
    };
  }, [lijst]);
  if (!lijst.length) return <div className="bm-flits" aria-hidden="true">{tekst}</div>;
  return (
    <div className="bm-kast" aria-hidden="true">
      <div className="bm-lampjes">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ animationDelay: `${(i % 2) * 0.25}s` }} />
        ))}
      </div>
      <div className="bm-venster">
        <div
          className={`bm-strook${rol.duur < 170 ? ' bm-wazig' : ''}`}
          key={rol.tel}
          style={{ ['--duur' as string]: `${rol.duur}ms` }}
        >
          {rol.strook.map((n, i) => (
            <div key={i} className={`bm-regel${i === 1 ? ' bm-midden' : ''}`}>
              <span>{n}</span>
            </div>
          ))}
        </div>
        <div className="bm-pijl bm-pijl-l">▶</div>
        <div className="bm-pijl bm-pijl-r">◀</div>
      </div>
    </div>
  );
}

/**
 * Eén bekendmaking in beeld: de rol (bijv. "Nieuwe voorzitter"), de zichtbare teaserfoto,
 * dan de naam letter voor letter en als laatste de geheime foto. Zelfde beeld op het grote
 * scherm van de commissie en op de telefoons in de zaal.
 */
export default function BekendmakingBeeld({ fase, rol, index, totaal, naam, teaser, onthulFoto, sleutel, finale = false, namen = [] }: Props) {
  const onthuld = fase === 'onthuld' && !!naam;
  const [fotoTonen, setFotoTonen] = useState(false);

  useEffect(() => {
    setFotoTonen(false);
    if (!onthuld || !naam) return;
    const t = setTimeout(() => setFotoTonen(true), naam.length * letterMs(finale) + NA_NAAM_MS);
    // Finale: de telefoon trilt mee (Android; iPhone ondersteunt dit niet).
    if (finale) navigator.vibrate?.([120, 80, 120, 80, 400]);
    return () => clearTimeout(t);
  }, [onthuld, naam, sleutel, finale]);

  return (
    <div className={`bm bm-goud${finale ? ' bm-finale' : ''}${finale && fase === 'rollen' ? ' bm-spanning' : ''}`}>
      {fotoTonen && <Confetti golven={finale ? 3 : 1} />}
      {finale && onthuld && <div className="bm-flits-wit" key={`flits-${sleutel}`} aria-hidden="true" />}
      {finale && fotoTonen && <Vuurwerk />}
      {/* Geen "1 van 3": elke bekendmaking moet ogen alsof het de enige is. */}
      {finale && <div className="bm-teller bm-groot-moment">✨ Het grote moment ✨</div>}
      {rol && <div className="bm-rol">{rol}</div>}

      <div className={`bm-foto${fotoTonen && onthulFoto ? ' omgedraaid' : ''}`}>
        <div className="bm-kaart">
          <div className="bm-voor">
            {teaser ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={teaser} alt="" />
            ) : (
              <span className="bm-vraag">?</span>
            )}
          </div>
          {onthulFoto && (
            <div className="bm-achter">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={onthulFoto} alt={naam ? `Foto: ${naam}` : ''} />
            </div>
          )}
        </div>
      </div>

      {onthuld && naam ? (
        <div className="bm-naam" key={sleutel} aria-label={naam}>
          {Array.from(naam).map((letter, i) => (
            <span key={i} style={{ animationDelay: `${i * letterMs(finale)}ms` }} aria-hidden="true">
              {letter === ' ' ? ' ' : letter}
            </span>
          ))}
        </div>
      ) : fase === 'rollen' ? (
        <>
          <Flits namen={namen} />
          <div className="bm-status">{finale ? '🥁🥁🥁 En het is…' : '🥁 Wie wordt het…'}</div>
        </>
      ) : (
        <div className="bm-status">Wie wordt het?</div>
      )}
    </div>
  );
}
