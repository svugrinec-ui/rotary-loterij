'use client';

import { useEffect, useState } from 'react';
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
}

/** Letters die voorbijflitsen zolang de commissie de spanning opbouwt. */
function Flits() {
  const [tekst, setTekst] = useState('? ? ? ? ?');
  useEffect(() => {
    const tik = setInterval(() => {
      setTekst(
        Array.from({ length: 7 }, () => ROL_TEKENS[Math.floor(Math.random() * ROL_TEKENS.length)]).join(' '),
      );
    }, 70);
    return () => clearInterval(tik);
  }, []);
  return <div className="bm-flits" aria-hidden="true">{tekst}</div>;
}

/**
 * Eén bekendmaking in beeld: de rol (bijv. "Nieuwe voorzitter"), de zichtbare teaserfoto,
 * dan de naam letter voor letter en als laatste de geheime foto. Zelfde beeld op het grote
 * scherm van de commissie en op de telefoons in de zaal.
 */
export default function BekendmakingBeeld({ fase, rol, index, totaal, naam, teaser, onthulFoto, sleutel, finale = false }: Props) {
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
    <div className={`bm${finale ? ' bm-finale' : ''}${finale && fase === 'rollen' ? ' bm-spanning' : ''}`}>
      {fotoTonen && <Confetti golven={finale ? 3 : 1} />}
      {finale && onthuld && <div className="bm-flits-wit" key={`flits-${sleutel}`} aria-hidden="true" />}
      {finale && fotoTonen && <Vuurwerk />}
      {finale ? (
        <div className="bm-teller bm-groot-moment">✨ Het grote moment ✨</div>
      ) : (
        totaal > 0 && (
          <div className="bm-teller">
            Bekendmaking {index + 1} van {totaal}
          </div>
        )
      )}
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
          <Flits />
          <div className="bm-status">{finale ? '🥁🥁🥁 En het is…' : '🥁 Wie wordt het…'}</div>
        </>
      ) : (
        <div className="bm-status">Wie wordt het?</div>
      )}
    </div>
  );
}
