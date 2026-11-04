import type { ReactNode } from 'react';

/**
 * Een ingeklapt blok in een lange lijst: één regel met titel (en eventueel een subregel en
 * labels rechts), met een subtiel pijltje om open te klappen. Voor lijsten met
 * bewerkformulieren (goede doelen, …), zodat je minder hoeft te scrollen.
 * `kaal`: zonder eigen kader (als het blok al in een kader staat, bv. bij slepen).
 */
export default function Inklapbaar({
  id,
  titel,
  sub,
  rechts,
  kaal = false,
  open = false,
  children,
}: {
  id?: string;
  titel: ReactNode;
  sub?: ReactNode;
  rechts?: ReactNode;
  kaal?: boolean;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className={`ik-rij${kaal ? ' kaal' : ' panel'}`} id={id} open={open || undefined}>
      <summary className="ik-kop">
        <span className="ik-tekst">
          <strong>{titel}</strong>
          {sub && <span className="muted">{sub}</span>}
        </span>
        {rechts && <span className="ik-rechts">{rechts}</span>}
        <svg className="ik-pijl" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="ik-inhoud">{children}</div>
    </details>
  );
}
