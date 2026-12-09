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
  /** Namen voor de pot (beamer: volledige namen, telefoons: voornamen). */
  namen?: string[];
}

/**
 * De pot met namen: namen van leden flitsen voorbij op een briefje, eerst snel en dan
 * steeds trager, alsof er één uit de pot komt. Zonder namen: flitsende letters.
 */
function Flits({ namen }: { namen: string[] }) {
  const [tekst, setTekst] = useState(namen.length ? '' : '? ? ? ? ?');
  const [tel, setTel] = useState(0);
  useEffect(() => {
    let weg = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = Date.now();
    let vorige = -1;
    const tik = () => {
      if (weg) return;
      if (namen.length) {
        let i = Math.floor(Math.random() * namen.length);
        if (namen.length > 1 && i === vorige) i = (i + 1) % namen.length;
        vorige = i;
        setTekst(namen[i]);
      } else {
        setTekst(Array.from({ length: 7 }, () => ROL_TEKENS[Math.floor(Math.random() * ROL_TEKENS.length)]).join(' '));
      }
      setTel((t) => t + 1);
      // Afremmen: hoe langer het duurt, hoe trager de volgende naam.
      const verstreken = Date.now() - start;
      timer = setTimeout(tik, Math.min(520, 70 + verstreken * 0.07));
    };
    tik();
    return () => {
      weg = true;
      clearTimeout(timer);
    };
  }, [namen]);
  if (!namen.length) return <div className="bm-flits" aria-hidden="true">{tekst}</div>;
  return (
    <div className="bm-pot" aria-hidden="true">
      <div className="bm-briefje" key={tel} style={{ ['--draai' as string]: `${(tel % 5) - 2}deg` }}>
        {tekst}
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
          <Flits namen={namen} />
          <div className="bm-status">{finale ? '🥁🥁🥁 En het is…' : '🥁 Wie wordt het…'}</div>
        </>
      ) : (
        <div className="bm-status">Wie wordt het?</div>
      )}
    </div>
  );
}
