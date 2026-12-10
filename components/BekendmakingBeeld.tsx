'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Confetti from '@/components/Confetti';

const NA_LANDEN_MS = 600; // pauze tussen het stilstaan van de rol en de geheime foto
const DRAAI_MS = 75; // zo snel schuift de rol een naam op tijdens het draaien
/** Hoe lang de rol nodig heeft om af te remmen en op de winnaar te landen. */
const landMs = (finale: boolean) => (finale ? 5500 : 4000);

/** Hoe lang het duurt tot naam én foto in beeld staan (voor de knoppen op het grote scherm). */
export function onthulDuur(_naam: string, finale = false): number {
  return landMs(finale) + NA_LANDEN_MS + (finale ? 2600 : 400);
}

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
  /** Alleen op het grote scherm: foto per naam, die met de rol meedraait in het vak. */
  fotos?: Record<string, string>;
}

/**
 * De pot met namen als gokkast: een rol met namen van leden die razendsnel draait. Bij de
 * onthulling remt hij af en blijft hij staan op de winnaar (in dezelfde kast). onMidden
 * meldt steeds welke naam in het midden staat (voor de meedraaiende foto).
 */
function Gokkast({
  namen,
  winnaar,
  finale,
  geland,
  onMidden,
}: {
  namen: string[];
  winnaar: string | null;
  finale: boolean;
  geland: boolean;
  onMidden: (naam: string) => void;
}) {
  // Alleen opnieuw beginnen als de namen echt anders zijn (de live-stand ververst vaak).
  const sleutel = namen.join('|');
  const lijst = useMemo(() => (sleutel ? sleutel.split('|') : ['★ ★ ★']), [sleutel]);
  const kies = (niet: string[]) => {
    const keuze = lijst.filter((n) => !niet.includes(n));
    const uit = keuze.length ? keuze : lijst;
    return uit[Math.floor(Math.random() * uit.length)];
  };
  const melden = useRef(onMidden);
  melden.current = onMidden;
  const [draai, setDraai] = useState<{ strook: string[]; tel: number }>({ strook: [], tel: 0 });

  // Draaien zolang er nog geen winnaar is.
  useEffect(() => {
    if (winnaar) return;
    let strook = [kies([]), kies([]), kies([])];
    let tel = 0;
    const tik = setInterval(() => {
      strook = [kies(strook), ...strook.slice(0, 3)];
      tel += 1;
      setDraai({ strook, tel });
      melden.current(strook[1]);
    }, DRAAI_MS);
    return () => clearInterval(tik);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lijst, winnaar]);

  // Landen: een lange strook die afremt en stopt met de winnaar in het midden. Het aantal
  // stappen is zo gekozen dat de rol net zo snel begint als hij draaide.
  const stappen = Math.round(landMs(finale) / (4 * DRAAI_MS));
  const landStrook = useMemo(() => {
    if (!winnaar) return [];
    // Niet de winnaar nog eens onder een korte naam ("Annemieke" naast "Annemieke Bos").
    const voor = winnaar.trim().split(/\s+/)[0];
    const niet = [winnaar, ...lijst.filter((n) => n.split(/\s+/)[0] === voor)];
    const rest = Array.from({ length: stappen }, () => kies(niet));
    return [kies(niet), winnaar, kies(niet), ...rest];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winnaar, stappen, lijst]);
  const strookRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = strookRef.current;
    if (!winnaar || !el) return;
    const rij = (el.firstElementChild as HTMLElement | null)?.offsetHeight ?? 60;
    const duur = landMs(finale);
    const begin = performance.now();
    let frame = 0;
    let vorige = -1;
    const stap = (nu: number) => {
      const p = Math.min(1, (nu - begin) / duur);
      const rest = Math.pow(1 - p, 4); // easeOutQuart: snel beginnen, lang uitlopen
      const boven = stappen * rest; // hoeveel rijen de strook nog moet zakken
      el.style.transform = `translateY(${-boven * rij}px)`;
      el.style.filter = rest > 0.25 ? 'blur(1.6px)' : rest > 0.08 ? 'blur(.6px)' : 'none';
      const midden = Math.round(boven) + 1;
      if (midden !== vorige) {
        vorige = midden;
        melden.current(landStrook[midden] ?? winnaar);
      }
      if (p < 1) frame = requestAnimationFrame(stap);
    };
    frame = requestAnimationFrame(stap);
    return () => cancelAnimationFrame(frame);
  }, [winnaar, finale, stappen, landStrook]);

  return (
    <div className={`bm-kast${geland ? ' bm-kast-geland' : ''}`} aria-label={winnaar && geland ? winnaar : undefined}>
      <div className="bm-lampjes">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ animationDelay: `${(i % 2) * 0.25}s` }} />
        ))}
      </div>
      <div className="bm-venster">
        {winnaar ? (
          <div
            className="bm-strook"
            ref={strookRef}
            style={{ transform: `translateY(calc(var(--rij) * ${-stappen}))`, filter: 'blur(1.6px)' }}
          >
            {landStrook.map((n, i) => (
              <div key={i} className={`bm-regel${i === 1 && geland ? ' bm-winnaar' : ''}`}>
                <span>{n}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="bm-strook bm-draaien bm-wazig" key={draai.tel} style={{ ['--duur' as string]: `${DRAAI_MS}ms` }}>
            {draai.strook.map((n, i) => (
              <div key={i} className="bm-regel">
                <span>{n}</span>
              </div>
            ))}
          </div>
        )}
        <div className="bm-pijl bm-pijl-l">▶</div>
        <div className="bm-pijl bm-pijl-r">◀</div>
      </div>
    </div>
  );
}

/** Foto van het lid dat in het midden van de rol staat; zonder foto de initialen. */
function LidFoto({ naam, fotos }: { naam: string; fotos: Record<string, string> }) {
  const url = fotos[naam];
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" />;
  }
  const letters = naam
    .split(/\s+/)
    .filter((w) => /^[A-ZÀ-Ý]/.test(w))
    .map((w) => w[0])
    .join('')
    .slice(0, 3);
  return <span className="bm-initialen">{letters || '?'}</span>;
}

/**
 * Eén bekendmaking in beeld: de rol (bijv. "Nieuwe voorzitter"), de zichtbare teaserfoto,
 * de gokkast die op de naam landt en als laatste de geheime foto. Zelfde beeld op het grote
 * scherm van de commissie en op de telefoons in de zaal.
 */
export default function BekendmakingBeeld({ fase, rol, index, totaal, naam, teaser, onthulFoto, sleutel, finale = false, namen = [], fotos }: Props) {
  const onthuld = fase === 'onthuld' && !!naam;
  const [geland, setGeland] = useState(false);
  const [fotoTonen, setFotoTonen] = useState(false);
  const [midden, setMidden] = useState<string | null>(null);
  // Grote scherm (krijgt fotos mee, ook als er geen enkele is): het vak draait mee met
  // foto's of initialen. De telefoons krijgen geen fotos en houden het vraagteken.
  const metFotos = !!fotos && namen.length > 0;
  const draait = fase === 'rollen' || onthuld;

  // Alle ledenfoto's vooraf laden, anders flitst de rol langs lege vakken.
  useEffect(() => {
    if (!fotos) return;
    Object.values(fotos).forEach((u) => {
      const img = new Image();
      img.src = u;
    });
  }, [fotos]);
  useEffect(() => {
    if (!draait) setMidden(null);
  }, [draait]);

  useEffect(() => {
    setGeland(false);
    setFotoTonen(false);
    if (!onthuld || !naam) return;
    const t1 = setTimeout(() => {
      setGeland(true);
      // Finale: de telefoon trilt mee (Android; iPhone ondersteunt dit niet).
      if (finale) navigator.vibrate?.([120, 80, 120, 80, 400]);
    }, landMs(finale));
    const t2 = setTimeout(() => setFotoTonen(true), landMs(finale) + NA_LANDEN_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onthuld, naam, sleutel, finale]);

  return (
    <div className={`bm bm-goud${finale ? ' bm-finale' : ''}${finale && fase === 'rollen' ? ' bm-spanning' : ''}`}>
      {geland && <Confetti golven={finale ? 3 : 1} />}
      {finale && geland && <div className="bm-flits-wit" key={`flits-${sleutel}`} aria-hidden="true" />}
      {finale && geland && <Vuurwerk />}
      {/* Geen "1 van 3": elke bekendmaking moet ogen alsof het de enige is. */}
      {finale && <div className="bm-teller bm-groot-moment">✨ Het grote moment ✨</div>}
      {rol && <div className="bm-rol">{rol}</div>}

      <div className={`bm-foto${fotoTonen && onthulFoto ? ' omgedraaid' : ''}`}>
        <div className="bm-kaart">
          <div className="bm-voor">
            {metFotos && draait && midden ? (
              <LidFoto naam={midden} fotos={fotos!} />
            ) : teaser ? (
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

      {fase === 'rollen' || onthuld ? (
        <>
          {/* Zelfde kast bij draaien en landen, zodat er niets van stijl wisselt. */}
          <Gokkast
            namen={namen}
            winnaar={onthuld ? naam : null}
            finale={finale}
            geland={geland}
            onMidden={metFotos ? setMidden : () => {}}
            key={`kast-${sleutel}`}
          />
          {onthuld ? (
            <div className="bm-status" aria-live="polite">{geland ? '🎉 Gefeliciteerd!' : '\u00a0'}</div>
          ) : (
            <div className="bm-status">{finale ? '🥁🥁🥁 En het is…' : '🥁 Wie wordt het…'}</div>
          )}
        </>
      ) : (
        <div className="bm-status">Wie wordt het?</div>
      )}
    </div>
  );
}
