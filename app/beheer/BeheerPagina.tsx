import Link from 'next/link';
import Inklapbaar from '@/components/Inklapbaar';
import { syncRondes } from '@/lib/syncRondes';
import { isAdmin } from '@/lib/auth';
import { serviceClient } from '@/lib/supabase';
import { isDemo } from '@/lib/demo';
import { euro, maandLabel, datumLabel } from '@/lib/format';
import { BUNDELS } from '@/lib/bundels';
import {
  getInstellingen,
  MAIL_INTRO_STANDAARD,
  MAIL_AFSLUITING_STANDAARD,
} from '@/lib/instellingen';
import { IconHeart, IconMedal, IconSettings, IconTicket, IconTrophy } from '@/components/Icons';
import ExportMailKnop from './ExportMailKnop';
import HerinneringKnop from './ronde/[id]/HerinneringKnop';
import BeheerLive from '@/components/BeheerLive';
import { haalAvonden, vergelijk } from '@/lib/aanmeldingen';
import { leesLog, logTekst } from '@/lib/meldingLog';
import FotoKiezer from '@/components/FotoKiezer';
import WinnaarRondeKeuze from '@/components/WinnaarRondeKeuze';
import type { Ronde, Doel, Winnaar, TrekkingLive } from '@/lib/types';
import {
  login,
  demoLogin,
  logout,
  demoTerugzetten,
  maakRonde,
  zetRondeStatus,
  maakDoel,
  wijzigDoel,
  verwijderDoel,
  zetWinnaarPublicatie,
  maakWinnaar,
  wijzigInstellingen,
} from '@/lib/actions';


const statusLabel: Record<string, string> = {
  open: 'Open',
  gesloten: 'Gesloten',
  getrokken: 'Getrokken',
};

export type Onderdeel = 'start' | 'rondes' | 'winnaars' | 'doelen' | 'instellingen';

const ONDERDELEN: { sleutel: Exclude<Onderdeel, 'start'>; titel: string; uitleg: string; icoon: (p: { size?: number }) => React.ReactElement }[] = [
  { sleutel: 'rondes', titel: 'Rondes', uitleg: 'Per clubavond: loten, prijzen en de trekking', icoon: IconTicket },
  { sleutel: 'winnaars', titel: 'Winnaars', uitleg: 'De galerij met winnaars en foto’s', icoon: IconMedal },
  { sleutel: 'doelen', titel: 'Goede doelen', uitleg: 'Waar het geld per maand naartoe gaat', icoon: IconHeart },
  { sleutel: 'instellingen', titel: 'Instellingen', uitleg: 'Betalen, penningmeester en e-mail', icoon: IconSettings },
];

/**
 * Het loterijbeheer. De startpagina: de trekking, wie nog geen lot heeft en vier tegels;
 * elke tegel opent één onderdeel op een eigen pagina (/beheer/rondes enz.).
 */
export default async function BeheerPagina({
  searchParams,
  onderdeel = 'start',
}: {
  searchParams: Promise<{ fout?: string }>;
  onderdeel?: Onderdeel;
}) {
  const { fout } = await searchParams;

  if (!(await isAdmin())) {
    return (
      <section style={{ maxWidth: 420, margin: '40px auto' }}>
        <div className="section-head">
          <h2>Commissie-beheer</h2>
        </div>
        {isDemo && (
          <form action={demoLogin} className="notice notice-info" style={{ marginBottom: 16 }}>
            <p style={{ margin: '0 0 10px' }}>Dit is de testversie: je kunt zonder wachtwoord het beheer bekijken.</p>
            <button className="btn" type="submit">
              Inloggen als loterijbeheerder
            </button>
          </form>
        )}
        <form className="panel" action={login}>
          {fout === 'wachtwoord' && (
            <div className="notice notice-err">Onjuist wachtwoord.</div>
          )}
          <label htmlFor="password">Wachtwoord</label>
          <input id="password" name="password" type="password" required autoFocus />
          <div style={{ marginTop: 16 }}>
            <button className="btn" type="submit">
              Inloggen
            </button>
          </div>
        </form>
      </section>
    );
  }

  // Rondes eerst gelijkzetten met de clubavonden in de club-app.
  const sync = await syncRondes().catch(() => null);

  const sb = serviceClient();
  const [{ data: rondesData }, { data: doelenData }, { data: winnaarsData }] =
    await Promise.all([
      sb.from('rondes').select('*').order('maand', { ascending: false }),
      sb
        .from('doelen')
        .select('*')
        .order('maand', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      sb.from('winnaars').select('*').order('maand', { ascending: false }),
    ]);

  const rondes = (rondesData as Ronde[] | null) ?? [];
  // Zichtbaar: de rondes van de afgelopen 5 weken en alles wat nog komt;
  // oudere rondes staan ingeklapt eronder.
  const grensRecent = new Date(Date.now() - 35 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
  // De actuele ronde bovenaan: de open ronde, of anders de eerstvolgende op datum.
  const vandaagIso = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
  const actueel =
    rondes.find((r) => r.status === 'open') ??
    [...rondes].filter((r) => r.maand >= vandaagIso && r.status !== 'getrokken').sort((a, b) => a.maand.localeCompare(b.maand))[0] ??
    null;
  const recenteRondes = rondes
    .filter((r) => r.maand >= grensRecent || r.id === actueel?.id)
    .sort((a, b) => (a.id === actueel?.id ? -1 : b.id === actueel?.id ? 1 : 0));
  const oudereRondes = rondes.filter((r) => r.maand < grensRecent);
  // Welke rondes hebben al een hoofdprijs (experience)?
  const { data: prijsData } = await sb.from('experiences').select('ronde_id');
  const metPrijs = new Set(((prijsData ?? []) as { ronde_id: string }[]).map((p) => p.ronde_id));
  const doelen = (doelenData as Doel[] | null) ?? [];
  const winnaars = (winnaarsData as Winnaar[] | null) ?? [];

  /**
   * Het formulier "Winnaar toevoegen" vult zich met de laatste trekking, zodat
   * je na de show alleen nog foto's hoeft te kiezen. Alleen als die ronde nog
   * geen winnaar in de galerij heeft — anders zou je een dubbele maken.
   */
  const { data: liveData } = await sb
    .from('trekking_live')
    .select('*')
    .order('bijgewerkt_op', { ascending: false })
    .limit(1);
  const laatste = ((liveData as TrekkingLive[] | null) ?? [])[0] ?? null;
  const trekkingRonde = laatste
    ? rondes.find((r) => r.id === laatste.ronde_id) ?? null
    : null;
  const alInGalerij = laatste
    ? winnaars.some((w) => w.ronde_id === laatste.ronde_id)
    : false;
  const suggestie =
    laatste?.winnaar_naam && trekkingRonde && !alInGalerij
      ? { naam: laatste.winnaar_naam, ronde: trekkingRonde }
      : null;

  // De hoofdprijs van die ronde: titel + aanbieder voor het formulier.
  let suggestieExperience: { titel: string; aanbieder: string | null } | null = null;
  if (suggestie) {
    const { data: expData } = await sb
      .from('experiences')
      .select('titel, aanbieder')
      .eq('ronde_id', suggestie.ronde.id)
      .order('sort', { ascending: true })
      .limit(1);
    suggestieExperience =
      ((expData as { titel: string; aanbieder: string | null }[] | null) ?? [])[0] ??
      null;
  }
  const instellingen = await getInstellingen();
  const vandaag = new Date().toISOString().slice(0, 10);
  const dezeMaand = vandaag.slice(0, 8) + '01';
  // Snelknop trekking hoort bij een lopende (open) loterijronde.
  const openRonde = rondes.find((r) => r.status === 'open') ?? null;
  // Wat er meedoet in de trekking (betaalde loten, per deelnemer op naam): om voor te lezen.
  const trekkingStand = openRonde
    ? await (async () => {
        const { data } = await sb.from('loten').select('naam').eq('ronde_id', openRonde.id).eq('betaald', true);
        const namen = ((data ?? []) as { naam: string }[]).map((l) => l.naam.trim().toLowerCase());
        return { loten: namen.length, deelnemers: new Set(namen).size };
      })()
    : null;

  // De clubavond van de open ronde (vandaag of nog komend): wie is aangemeld maar heeft
  // nog geen lot? Op de avond zelf met de herinneringsknop erbij.
  let aanmeldingen: {
    avondId: string;
    datum: string;
    vandaag: boolean;
    geenLot: string[];
    twijfel: { naam: string; lot?: string }[];
    log: string | null;
  } | null = null;
  if (openRonde?.bijeenkomst_id) {
    const dagVan = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
    const vandaag = dagVan(new Date().toISOString());
    const maand = (openRonde.maand ?? vandaag).slice(0, 7);
    const { avonden } = await haalAvonden(maand);
    const avond = avonden.find((a) => a.id === openRonde.bijeenkomst_id && dagVan(a.begin_op) >= vandaag);
    if (avond) {
      const [{ data: lotenData }, log] = await Promise.all([
        sb.from('loten').select('naam, contact').eq('ronde_id', openRonde.id),
        leesLog(openRonde.id, 'loten'),
      ]);
      const uitslag = vergelijk(avond.leden, (lotenData ?? []) as { naam: string; contact: string | null }[]);
      aanmeldingen = {
        avondId: avond.id,
        datum: new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(avond.begin_op)),
        vandaag: dagVan(avond.begin_op) === vandaag,
        geenLot: uitslag.filter((u) => u.status === 'geen-lot').map((u) => u.naam).sort((x, y) => x.localeCompare(y, 'nl')),
        twijfel: uitslag.filter((u) => u.status === 'controleren').map((u) => ({ naam: u.naam, lot: u.lot })),
        log: logTekst(log),
      };
    }
  }

  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 24,
        }}
      >
        <h1 style={{ margin: 0 }}>Commissie-beheer</h1>
        <div className="row-actions">
          {isDemo && (
            <form action={demoTerugzetten}>
              <button className="btn btn-ghost btn-sm" type="submit">
                Demo terugzetten
              </button>
            </form>
          )}
          <form action={logout}>
            <button className="btn btn-ghost btn-sm" type="submit">
              Uitloggen
            </button>
          </form>
        </div>
      </div>

      {onderdeel !== 'start' && (
        <p style={{ margin: '8px 0 0' }}>
          <Link href="/beheer" className="lb-terug">
            ← Loterijbeheer
          </Link>
        </p>
      )}
      {onderdeel === 'start' && (
        <>
      {/* ---------- Trekking (groot) en daaronder de QR voor gasten (klein) ---------- */}
      {openRonde ? (
        <Link className="trekking-knop" href={`/beheer/ronde/${openRonde.id}/trekking`}>
          <IconTrophy size={26} />
          <strong>Start de trekking</strong>
          <span>
            {openRonde.naam}
            {trekkingStand && trekkingStand.loten > 0 && (
              <>
                {' '}
                · {trekkingStand.loten} {trekkingStand.loten === 1 ? 'lot' : 'loten'} van {trekkingStand.deelnemers}{' '}
                {trekkingStand.deelnemers === 1 ? 'deelnemer' : 'deelnemers'}
              </>
            )}
          </span>
        </Link>
      ) : (
        <div className="trekking-knop uit" aria-disabled="true">
          <IconTrophy size={26} />
          <strong>Start de trekking</strong>
          <span>Open eerst een loterijronde</span>
        </div>
      )}
      <div className="gasten-qr">
        <span>Gasten zonder app?</span>
        <Link className="btn btn-sm btn-ghost" href="/beheer/qr" title="Toon de QR-code om mee te doen">
          Toon QR
        </Link>
      </div>
      {openRonde && aanmeldingen && (
        <div className="panel aanmeld-blok">
          <div className="aanmeld-kop">
            <strong>
              Aangemeld, nog geen lot <span className="pill pill-flag">{aanmeldingen.geenLot.length}</span>
            </strong>
            <span className="sub">{aanmeldingen.vandaag ? 'Vanavond' : aanmeldingen.datum}</span>
          </div>
          {aanmeldingen.geenLot.length === 0 ? (
            <p className="sub" style={{ margin: '6px 0 0' }}>Iedereen die komt doet al mee.</p>
          ) : (
            <ul className="aanmeld-namen">
              {aanmeldingen.geenLot.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          {aanmeldingen.twijfel.length > 0 && (
            // Alleen bij loten buiten de club-app (losse site, QR, door de commissie ingevoerd):
            // de naam lijkt erop maar is niet gelijk. Even nakijken.
            <div className="sub" style={{ margin: '10px 0 0' }}>
              <strong>Controleren</strong> (naam lijkt erop):
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {aanmeldingen.twijfel.map((t) => (
                  <li key={t.naam}>
                    {t.naam} · lot op naam van &ldquo;{t.lot}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            {aanmeldingen.vandaag ? (
              <HerinneringKnop
                rondeId={openRonde.id}
                avondId={aanmeldingen.avondId}
                aantal={aanmeldingen.geenLot.length}
                log={aanmeldingen.log}
                groot
              />
            ) : (
              <p className="sub" style={{ margin: 0 }}>De herinnering gaat om 18:00 op de avond vanzelf.</p>
            )}
          </div>
        </div>
      )}
          {/* ---------- De vier onderdelen ---------- */}
          <div className="lb-tegels">
            {ONDERDELEN.map((o) => (
              <Link key={o.sleutel} href={`/beheer/${o.sleutel}`} className="lb-tegel" title={o.uitleg}>
                <o.icoon size={26} />
                <span>{o.titel}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <BeheerLive rondeIds={openRonde ? [openRonde.id] : []} />

      {onderdeel === 'rondes' && (
        <>
      {/* ---------- Rondes ---------- */}
      <section>
        <div className="section-head">
          <h2>Loterijrondes</h2>
          <span className="sub">Open een ronde, beheer loten en trek winnaars</span>
        </div>
        {sync && !sync.fout && (
          <p className="sub" style={{ marginTop: -6 }}>
            Gelijk met de clubavonden in de club-app
            {sync.aangemaakt + sync.bijgewerkt + sync.verwijderd > 0 &&
              ` · zojuist ${[
                sync.aangemaakt && `${sync.aangemaakt} aangemaakt`,
                sync.bijgewerkt && `${sync.bijgewerkt} bijgewerkt`,
                sync.verwijderd && `${sync.verwijderd} verwijderd`,
              ]
                .filter(Boolean)
                .join(', ')}`}
            .
          </p>
        )}
        {sync?.fout && sync.fout !== 'niet-ingesteld' && (
          <div className="notice notice-err">Koppeling met de club-app niet bereikbaar ({sync.fout}); rondes zijn niet bijgewerkt.</div>
        )}

        {rondes.length > 0 && (
          <div className="table-wrap rondes-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th title="Aanvinken voor de CSV-export">Export</th>
                  <th>Ronde</th>
                  <th>Maand</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {recenteRondes.map((r) => (
                  <tr key={r.id} className={r.id === actueel?.id ? 'ronde-actueel' : undefined}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        name="ronde"
                        value={r.id}
                        aria-label={`Exporteer ${r.naam}`}
                      />
                    </td>
                    <td>
                      {r.id === actueel?.id && <span className="pill pill-actueel">Actueel</span>}
                      <Link href={`/beheer/ronde/${r.id}`}>{r.naam}</Link>
                      {!metPrijs.has(r.id) && r.status !== 'getrokken' && (
                        <span className="pill pill-flag" title="Voeg een hoofdprijs toe; daarna kan de ronde open">
                          Hoofdprijs nog invullen
                        </span>
                      )}
                    </td>
                    <td>{maandLabel(r.maand)}</td>
                    <td>
                      <span
                        className={`pill ${
                          r.status === 'open' ? 'pill-ok' : 'pill-wait'
                        }`}
                      >
                        {statusLabel[r.status]}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link
                          className="btn btn-ghost btn-sm"
                          href={`/beheer/ronde/${r.id}`}
                        >
                          Beheer
                        </Link>
                        {r.status !== 'open' && (
                          <form action={zetRondeStatus}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="status" value="open" />
                            <button className="btn btn-ghost btn-sm">Open</button>
                          </form>
                        )}
                        {r.status === 'open' && (
                          <form action={zetRondeStatus}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="status" value="gesloten" />
                            <button className="btn btn-ghost btn-sm">Sluit</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {oudereRondes.length > 0 && (
          <details className="rondes-ouder">
            <summary>
              Oudere rondes ({oudereRondes.length}) — vóór {datumLabel(grensRecent)}
            </summary>
            <div className="table-wrap rondes-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th title="Aanvinken voor de CSV-export">Export</th>
                    <th>Ronde</th>
                    <th>Maand</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {oudereRondes.map((r) => (
                    <tr key={r.id}>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          name="ronde"
                          value={r.id}
                          aria-label={`Exporteer ${r.naam}`}
                        />
                      </td>
                      <td>
                        <Link href={`/beheer/ronde/${r.id}`}>{r.naam}</Link>
                        {!metPrijs.has(r.id) && r.status !== 'getrokken' && (
                          <span className="pill pill-flag" title="Voeg een hoofdprijs toe; daarna kan de ronde open">
                            Hoofdprijs nog invullen
                          </span>
                        )}
                      </td>
                      <td>{maandLabel(r.maand)}</td>
                      <td>
                        <span
                          className={`pill ${
                            r.status === 'open' ? 'pill-ok' : 'pill-wait'
                          }`}
                        >
                          {statusLabel[r.status]}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <Link
                            className="btn btn-ghost btn-sm"
                            href={`/beheer/ronde/${r.id}`}
                          >
                            Beheer
                          </Link>
                          {r.status !== 'open' && (
                            <form action={zetRondeStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="open" />
                              <button className="btn btn-ghost btn-sm">Open</button>
                            </form>
                          )}
                          {r.status === 'open' && (
                            <form action={zetRondeStatus}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="status" value="gesloten" />
                              <button className="btn btn-ghost btn-sm">Sluit</button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}

        {rondes.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <ExportMailKnop />
          </div>
        )}

        <form className="panel" action={maakRonde}>
          <h3 style={{ marginTop: 0 }}>Nieuwe ronde</h3>
          <div className="inline-form">
            <div>
              <label htmlFor="r-naam">Naam</label>
              <input id="r-naam" name="naam" type="text" placeholder="Rotary avond" required />
            </div>
            <div>
              <label htmlFor="r-maand">Datum</label>
              <input id="r-maand" name="maand" type="date" defaultValue={dezeMaand} required />
            </div>
          </div>
          <div className="inline-form">
            <div>
              <label htmlFor="r-exp">Hoofdprijs (experience)</label>
              <input
                id="r-exp"
                name="experience"
                type="text"
                placeholder="Onvergetelijke ervaring"
                required
              />
            </div>
            <div>
              <label htmlFor="r-aanb">Aangeboden door</label>
              <input id="r-aanb" name="aanbieder" type="text" placeholder="Rotarian" required />
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <button className="btn" type="submit">
              Ronde toevoegen
            </button>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Elke ronde gebruikt dezelfde lotbundels:{' '}
            {BUNDELS.map((b) => `${euro(b.bedrag)} = ${b.loten} loten`).join(' · ')}.
          </p>
        </form>
      </section>

        </>
      )}
      {onderdeel === 'winnaars' && (
        <>
      {/* ---------- Winnaars ---------- */}
      <section>
        <div className="section-head">
          <h2>Winnaars-galerij</h2>
          <span className="sub">Publiceer winnaars met foto&apos;s</span>
        </div>

        {winnaars.length > 0 && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Winnaar</th>
                  <th>Experience</th>
                  <th>Zichtbaar</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {winnaars.map((w) => (
                  <tr key={w.id}>
                    <td>{datumLabel(w.maand)}</td>
                    <td>{w.naam}</td>
                    <td>{w.experience_titel}</td>
                    <td>
                      <span className={`pill ${w.gepubliceerd ? 'pill-ok' : 'pill-wait'}`}>
                        {w.gepubliceerd ? 'Online' : 'Verborgen'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link className="btn btn-ghost btn-sm" href={`/beheer/winnaar/${w.id}`}>
                          Bewerk
                        </Link>
                        <form action={zetWinnaarPublicatie}>
                          <input type="hidden" name="id" value={w.id} />
                          <input
                            type="hidden"
                            name="gepubliceerd"
                            value={(!w.gepubliceerd).toString()}
                          />
                          <button className="btn btn-ghost btn-sm">
                            {w.gepubliceerd ? 'Verberg' : 'Publiceer'}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="muted">
          Winnaars komen normaal uit de{' '}
          <span style={{ fontWeight: 600 }}>presentatie-trekking</span> — die zet ze
          er aan het eind zelf in. Is dat scherm te vroeg gesloten, of trok je
          zonder de app? Dan voeg je de winnaar hieronder alsnog toe.
        </p>

        <form className="panel" action={maakWinnaar} key={suggestie?.ronde.id ?? 'leeg'}>
          <h3 style={{ marginTop: 0 }}>Winnaar toevoegen</h3>

          {suggestie && (
            <div className="notice notice-ok">
              Ingevuld met de trekking van{' '}
              <strong>{datumLabel(suggestie.ronde.maand)}</strong> —{' '}
              {suggestie.naam} won de hoofdprijs. Klopt er iets niet? Pas het
              gewoon aan.
            </div>
          )}

          <div className="inline-form">
            <div>
              <label htmlFor="w-maand">Datum trekking</label>
              <input
                id="w-maand"
                name="maand"
                type="date"
                defaultValue={suggestie?.ronde.maand.slice(0, 10) ?? vandaag}
                required
              />
            </div>
            <div>
              <label htmlFor="w-naam">Naam winnaar</label>
              <input
                id="w-naam"
                name="naam"
                type="text"
                defaultValue={suggestie?.naam ?? ''}
                required
              />
            </div>
          </div>

          <WinnaarRondeKeuze
            rondes={rondes.map((r) => ({ id: r.id, maand: r.maand, naam: r.naam }))}
            standaard={suggestie?.ronde.id ?? ''}
          />

          <div className="inline-form" style={{ marginTop: 12 }}>
            <div>
              <label htmlFor="w-exp">Experience</label>
              <input
                id="w-exp"
                name="experience_titel"
                type="text"
                defaultValue={suggestieExperience?.titel ?? ''}
                required
              />
            </div>
            <div>
              <label htmlFor="w-aanbieder">Aangeboden door</label>
              <input
                id="w-aanbieder"
                name="aanbieder"
                type="text"
                defaultValue={suggestieExperience?.aanbieder ?? ''}
              />
            </div>
          </div>

          <label htmlFor="w-toelichting">Toelichting (optioneel)</label>
          <textarea id="w-toelichting" name="toelichting" placeholder="Kort verhaaltje bij de foto's" />

          <label>Foto&apos;s (optioneel) — meerdere tegelijk mag</label>
          <FotoKiezer multiple />

          <div style={{ marginTop: 14 }}>
            <button className="btn" type="submit">
              Winnaar publiceren
            </button>
          </div>
        </form>
      </section>

        </>
      )}
      {onderdeel === 'doelen' && (
        <>
      {/* ---------- Goede doelen (ingeklapt) ---------- */}
      <details className="beheer-inklap" open>
        <summary>Goede doelen — waar het geld per maand naartoe gaat</summary>
        <div style={{ marginTop: 6 }} />

        <form className="panel" action={maakDoel}>
          <h3 style={{ marginTop: 0 }}>Nieuw goed doel</h3>
          <div className="inline-form">
            <div>
              <label>Naam</label>
              <input name="naam" type="text" required />
            </div>
            <div>
              <label>Maand</label>
              <input name="maand" type="month" defaultValue={dezeMaand.slice(0, 7)} />
            </div>
          </div>
          <label>Omschrijving</label>
          <input name="omschrijving" type="text" placeholder="Korte toelichting op het doel (optioneel)" />
          <label>Foto (optioneel)</label>
          <FotoKiezer />
          <input type="hidden" name="jaar" value={new Date().getFullYear()} />
          <div style={{ marginTop: 14 }}>
            <button className="btn" type="submit">
              Doel toevoegen
            </button>
          </div>
        </form>

        {doelen.map((d) => (
          <Inklapbaar
            key={d.id}
            titel={d.naam}
            sub={d.maand ? maandLabel(d.maand) : 'Geen maand'}
          >
          <form action={wijzigDoel}>
            <input type="hidden" name="id" value={d.id} />
            <div className="inline-form">
              <div>
                <label>Naam</label>
                <input name="naam" type="text" defaultValue={d.naam} required />
              </div>
              <div>
                <label>Maand</label>
                <input name="maand" type="month" defaultValue={d.maand?.slice(0, 7) ?? ''} />
              </div>
            </div>
            <label>Omschrijving</label>
            <input name="omschrijving" type="text" defaultValue={d.omschrijving ?? ''} />
            {d.foto_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={d.foto_url}
                alt=""
                style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, margin: '10px 0 0' }}
              />
            )}
            <label>{d.foto_url ? 'Foto vervangen (optioneel)' : 'Foto toevoegen (optioneel)'}</label>
            <FotoKiezer />
            <input type="hidden" name="jaar" value={d.jaar ?? ''} />
            <div className="row-actions" style={{ marginTop: 14 }}>
              <button className="btn btn-sm" type="submit">
                Opslaan
              </button>
              <button className="btn btn-danger btn-sm" formAction={verwijderDoel}>
                Verwijderen
              </button>
            </div>
          </form>
          </Inklapbaar>
        ))}
      </details>

        </>
      )}
      {onderdeel === 'instellingen' && (
        <>
      {/* ---------- Instellingen: penningmeester & mail (ingeklapt) ---------- */}
      <details className="beheer-inklap" open>
        <summary>Instellingen — club, betalen, penningmeester &amp; e-mail</summary>
        <form className="panel" action={wijzigInstellingen}>
          <h3 style={{ marginTop: 0 }}>Club</h3>
          <label htmlFor="clubnaam">Clubnaam</label>
          <input
            id="clubnaam"
            name="clubnaam"
            type="text"
            defaultValue={instellingen?.clubnaam ?? ''}
            placeholder="Rotary Club Voorbeeldstad"
          />
          <p className="muted">
            Staat in de kop en voettekst, in de export-mail en als app-naam op de
            telefoon.
          </p>

          <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '20px 0' }} />
          <h3 style={{ marginTop: 0 }}>Betaallinks</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Per bundel een betaalverzoek-link (bijv. Rabobank- of ING-betaalverzoek,
            of Tikkie). Na het kopen van loten opent deze link de bank-app. Geen
            link = de bezoeker ziet &ldquo;betaal via de QR-code of vraag de
            commissie&rdquo;.
          </p>
          {BUNDELS.map((b) => {
            const huidig = instellingen?.betaallinks?.[String(b.bedrag)];
            return (
              <div key={b.bedrag} style={{ marginBottom: 12 }}>
                <label htmlFor={`link-${b.bedrag}`}>
                  {euro(b.bedrag)} — {b.loten} loten
                </label>
                <input
                  id={`link-${b.bedrag}`}
                  name={`betaallink_${b.bedrag}`}
                  type="url"
                  defaultValue={huidig?.link ?? ''}
                  placeholder="https://betaalverzoek.rabobank.nl/betaalverzoek/?id=…"
                />
                <label className="checkbox-rij" style={{ fontWeight: 400 }}>
                  <input
                    type="checkbox"
                    name={`zelfbedrag_${b.bedrag}`}
                    defaultChecked={huidig?.zelfBedrag ?? false}
                  />{' '}
                  Link zonder vast bedrag (bezoeker vult zelf {euro(b.bedrag)} in)
                </label>
              </div>
            );
          })}

          <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '20px 0' }} />
          <h3 style={{ marginTop: 0 }}>Penningmeester</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Naar dit adres wordt het financiële overzicht gemaild (knop bij de
            loterijrondes). De geheime mailsleutel staat los in de omgeving.
          </p>
          <div className="inline-form">
            <div>
              <label htmlFor="pm-naam">Naam penningmeester</label>
              <input
                id="pm-naam"
                name="penningmeester_naam"
                type="text"
                defaultValue={instellingen?.penningmeester_naam ?? ''}
                placeholder="Voor- en achternaam"
              />
            </div>
            <div>
              <label htmlFor="pm-email">E-mail penningmeester</label>
              <input
                id="pm-email"
                name="penningmeester_email"
                type="email"
                defaultValue={instellingen?.penningmeester_email ?? ''}
                placeholder="penningmeester@voorbeeld.nl"
              />
            </div>
          </div>
          <label htmlFor="pm-afzender">Afzenderadres (optioneel)</label>
          <input
            id="pm-afzender"
            name="afzender"
            type="text"
            defaultValue={instellingen?.afzender ?? ''}
            placeholder="Rotary Loterij <loterij@jullie-domein.nl>"
          />
          <p className="muted">
            Alleen invullen als je een eigen (in Resend geverifieerd) domein
            gebruikt. Leeg laten = de standaard test-afzender.
          </p>

          <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '20px 0' }} />
          <h3 style={{ marginTop: 0 }}>Mailtekst</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Zo begint en eindigt de mail. De gebrande koptekst en het overzicht
            per avond (naam, datum, opbrengst) worden automatisch toegevoegd.
            Leeg laten = de standaardtekst.
          </p>
          <label htmlFor="mail-intro">Intro-tekst</label>
          <textarea
            id="mail-intro"
            name="mail_intro"
            rows={3}
            defaultValue={instellingen?.mail_intro ?? ''}
            placeholder={MAIL_INTRO_STANDAARD}
          />
          <label htmlFor="mail-afsluiting">Afsluiting</label>
          <textarea
            id="mail-afsluiting"
            name="mail_afsluiting"
            rows={2}
            defaultValue={instellingen?.mail_afsluiting ?? ''}
            placeholder={MAIL_AFSLUITING_STANDAARD}
          />

          <div style={{ marginTop: 14 }}>
            <button className="btn" type="submit">
              Opslaan
            </button>
          </div>
        </form>
      </details>
        </>
      )}
    </>
  );
}
