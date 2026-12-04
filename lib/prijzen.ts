/**
 * Prijzen van een ronde op hun plek: 0 = hoofdprijs, 1 = 2e prijs, 2 = 3e prijs, …
 * De plek is `sort`. Oude rondes kunnen dubbele sort-waarden hebben: die schuiven
 * dan door naar de eerstvolgende vrije plek, zodat er nooit een prijs wegvalt.
 */
export function prijsPlekken<T extends { sort?: number | null }>(lijst: T[]): { e: T; plek: number }[] {
  const gesorteerd = [...lijst].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const uit: { e: T; plek: number }[] = [];
  let vorige = -1;
  for (const e of gesorteerd) {
    const plek = Math.max(e.sort ?? 0, vorige + 1);
    uit.push({ e, plek });
    vorige = plek;
  }
  return uit;
}

/** De prijs op een plek (of undefined als die plek leeg is). */
export function prijsOpPlek<T extends { sort?: number | null }>(lijst: T[], plek: number): T | undefined {
  return prijsPlekken(lijst).find((p) => p.plek === plek)?.e;
}
