'use client';

import { useEffect, useState } from 'react';
import Confetti from '@/components/Confetti';

const LETTER_MS = 110; // tussen twee letters van de naam
const NA_NAAM_MS = 700; // pauze tussen de naam en de geheime foto
const ROL_TEKENS = 'ABCDEFGHIJKLMNOPRSTUVWZ';

/** Hoe lang het duurt tot naam én foto in beeld staan (voor de knoppen op het grote scherm). */
export function onthulDuur(naam: string): number {
  return naam.length * LETTER_MS + NA_NAAM_MS + 400;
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
export default function BekendmakingBeeld({ fase, rol, index, totaal, naam, teaser, onthulFoto, sleutel }: Props) {
  const onthuld = fase === 'onthuld' && !!naam;
  const [fotoTonen, setFotoTonen] = useState(false);

  useEffect(() => {
    setFotoTonen(false);
    if (!onthuld || !naam) return;
    const t = setTimeout(() => setFotoTonen(true), naam.length * LETTER_MS + NA_NAAM_MS);
    return () => clearTimeout(t);
  }, [onthuld, naam, sleutel]);

  return (
    <div className="bm">
      {fotoTonen && <Confetti />}
      {totaal > 0 && (
        <div className="bm-teller">
          Bekendmaking {index + 1} van {totaal}
        </div>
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
            <span key={i} style={{ animationDelay: `${i * LETTER_MS}ms` }} aria-hidden="true">
              {letter === ' ' ? ' ' : letter}
            </span>
          ))}
        </div>
      ) : fase === 'rollen' ? (
        <>
          <Flits />
          <div className="bm-status">🥁 Wie wordt het…</div>
        </>
      ) : (
        <div className="bm-status">Wie wordt het?</div>
      )}
    </div>
  );
}
