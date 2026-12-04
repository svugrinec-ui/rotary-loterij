'use client';

import { useEffect, useRef, useState } from 'react';

const MAX_ZIJDE = 1600; // px — ruim genoeg voor de galerij en het printwerk
const KWALITEIT = 0.82;
const KLEIN_GENOEG = 600 * 1024; // onder deze grootte laten we het bestand met rust

/**
 * Verkleint een foto in de browser tot een JPEG van hooguit MAX_ZIJDE.
 * Lukt dat niet (bijv. HEIC dat de browser niet kan decoderen), dan gaat het
 * originele bestand mee.
 */
async function verklein(bestand: File): Promise<File> {
  if (!bestand.type.startsWith('image/')) return bestand;
  try {
    const bitmap = await createImageBitmap(bestand, {
      imageOrientation: 'from-image', // respecteer de EXIF-draaiing van de telefoon
    });
    const schaal = Math.min(1, MAX_ZIJDE / Math.max(bitmap.width, bitmap.height));
    if (schaal === 1 && bestand.size <= KLEIN_GENOEG) {
      bitmap.close();
      return bestand;
    }
    const breedte = Math.round(bitmap.width * schaal);
    const hoogte = Math.round(bitmap.height * schaal);
    const canvas = document.createElement('canvas');
    canvas.width = breedte;
    canvas.height = hoogte;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, breedte, hoogte);
    bitmap.close();

    const blob = await new Promise<Blob | null>((klaar) =>
      canvas.toBlob(klaar, 'image/jpeg', KWALITEIT),
    );
    if (!blob || blob.size >= bestand.size) return bestand;
    return new File([blob], `${bestand.name.replace(/\.[^.]+$/, '')}.jpg`, {
      type: 'image/jpeg',
    });
  } catch {
    return bestand;
  }
}

function mb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface Props {
  /** Veldnaam in het formulier (server-actie leest fd.getAll(name)). */
  name?: string;
  /** Meerdere foto's tegelijk toestaan. */
  multiple?: boolean;
  /** Tekst naast het plusje. */
  label?: string;
}

/**
 * Fotoveld zoals in de chat van de club-app: een rond plusje. Op de iPhone
 * geeft dat zelf het menu Fotobibliotheek / Maak foto / Kies bestand; op de
 * computer opent het de bestandskeuze. De foto's worden eerst in de browser
 * verkleind, anders lopen telefoonfoto's tegen de grens van een Server Action aan.
 */
export default function FotoKiezer({ name = 'foto', multiple = false, label }: Props) {
  const kiezen = useRef<HTMLInputElement>(null);
  const doorgeven = useRef<HTMLInputElement>(null);
  const [bezig, setBezig] = useState(false);
  const [gekozen, setGekozen] = useState<{ urls: string[]; grootte: number } | null>(null);

  // Voorbeeldjes opruimen als ze vervangen worden of het formulier verdwijnt.
  useEffect(() => () => gekozen?.urls.forEach((u) => URL.revokeObjectURL(u)), [gekozen]);

  // Na versturen leegt het formulier zich (reset): dan ook de voorbeeldjes weg.
  useEffect(() => {
    const form = kiezen.current?.form;
    if (!form) return;
    const leeg = () => setGekozen(null);
    form.addEventListener('reset', leeg);
    return () => form.removeEventListener('reset', leeg);
  }, []);

  async function kies(e: React.ChangeEvent<HTMLInputElement>) {
    const bestanden = Array.from(e.target.files ?? []);
    if (!doorgeven.current || bestanden.length === 0) return;

    setBezig(true);
    const verkleind = await Promise.all(bestanden.map(verklein));
    const overdracht = new DataTransfer();
    for (const f of verkleind) overdracht.items.add(f);
    doorgeven.current.files = overdracht.files;
    setGekozen({
      urls: verkleind.map((f) => URL.createObjectURL(f)),
      grootte: verkleind.reduce((s, f) => s + f.size, 0),
    });
    setBezig(false);
    // Zelfde foto nog eens kiezen moet ook een wijziging geven.
    e.target.value = '';
  }

  function weg() {
    if (doorgeven.current) doorgeven.current.value = '';
    setGekozen(null);
  }

  const teGroot = (gekozen?.grootte ?? 0) > 3.5 * 1024 * 1024;
  const tekst =
    label ?? (gekozen ? (multiple ? "Andere foto's" : 'Andere foto') : multiple ? "Foto's toevoegen" : 'Foto toevoegen');

  return (
    <div className="fk">
      <div className="fk-rij">
        <button
          type="button"
          className="fk-plus"
          onClick={() => kiezen.current?.click()}
          disabled={bezig}
          aria-label={tekst}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button type="button" className="fk-tekst" onClick={() => kiezen.current?.click()} disabled={bezig}>
          {bezig ? 'Foto verkleinen…' : tekst}
          {!bezig && !gekozen && <span>Fotobibliotheek, foto maken of bestand</span>}
        </button>
      </div>
      <input ref={kiezen} type="file" accept="image/*" multiple={multiple} hidden onChange={kies} />
      {/* Draagt de verkleinde bestanden naar de server-actie. */}
      <input ref={doorgeven} type="file" name={name} multiple={multiple} hidden />
      {gekozen && (
        <div className="fk-voorbeelden">
          {gekozen.urls.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="Gekozen foto" />
          ))}
          <button type="button" className="fk-weg" onClick={weg} aria-label="Foto weghalen">
            ×
          </button>
        </div>
      )}
      {gekozen && (
        <div className={teGroot ? 'notice notice-err' : 'muted'} style={{ fontSize: 13, marginTop: 6 }}>
          {gekozen.urls.length} foto{gekozen.urls.length === 1 ? '' : "'s"} klaar · {mb(gekozen.grootte)}
          {teGroot && ': dit is te veel in één keer, upload ze in twee delen.'}
        </div>
      )}
    </div>
  );
}
