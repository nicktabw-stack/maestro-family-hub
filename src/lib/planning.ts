export type Seance = { jour: number; debut: string; fin: string };

/** 1 = lundi … 7 = dimanche (ISO). */
export const JOURS = [
  { jour: 1, libelle: "Lundi" },
  { jour: 2, libelle: "Mardi" },
  { jour: 3, libelle: "Mercredi" },
  { jour: 4, libelle: "Jeudi" },
  { jour: 5, libelle: "Vendredi" },
  { jour: 6, libelle: "Samedi" },
  { jour: 7, libelle: "Dimanche" },
] as const;

export const libelleJour = (j: number) => JOURS.find((x) => x.jour === j)?.libelle ?? "";

export function lirePlanning(raw: unknown): Seance[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (s): s is Seance =>
        !!s &&
        typeof s === "object" &&
        Number.isInteger((s as Seance).jour) &&
        (s as Seance).jour >= 1 &&
        (s as Seance).jour <= 7 &&
        /^\d{2}:\d{2}$/.test(String((s as Seance).debut)) &&
        /^\d{2}:\d{2}$/.test(String((s as Seance).fin)),
    )
    .sort((a, b) => a.jour - b.jour);
}

export function validerPlanning(p: Seance[]): string | null {
  for (const s of p)
    if (s.fin <= s.debut)
      return `${libelleJour(s.jour)} : l’heure de fin doit être après l’heure de début.`;
  return null;
}

/** Jour ISO d'une date "AAAA-MM-JJ". */
export function jourIso(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

type Affectation = {
  enfant_id: string;
  maitre_id: string;
  date_debut: string;
  date_fin: string | null;
  planning: unknown;
};

/** Un cours est hors planning si l'affectation en vigueur a un planning qui ne prévoit pas ce jour. */
export function estHorsPlanning(
  c: { enfant_id: string; maitre_id: string; date_cours: string },
  affectations: Affectation[],
): boolean {
  const a = affectations.find(
    (x) =>
      x.enfant_id === c.enfant_id &&
      x.maitre_id === c.maitre_id &&
      x.date_debut <= c.date_cours &&
      (!x.date_fin || x.date_fin >= c.date_cours),
  );
  if (!a) return false;
  const p = lirePlanning(a.planning);
  return p.length > 0 && !p.some((s) => s.jour === jourIso(c.date_cours));
}

export type SeanceAVenir = Seance & { date: string; enfant_id: string };

/** Séances à venir sur `jours` jours à partir de maintenant (heure UTC = Abidjan). */
export function prochainesSeances(
  affs: { enfant_id: string; planning: unknown }[],
  now: Date = new Date(),
  jours = 14,
): SeanceAVenir[] {
  const out: SeanceAVenir[] = [];
  const hhmm = now.toISOString().slice(11, 16);
  for (let i = 0; i < jours; i++) {
    const date = new Date(now.getTime() + i * 86400000).toISOString().slice(0, 10);
    const j = jourIso(date);
    for (const a of affs)
      for (const s of lirePlanning(a.planning)) {
        if (s.jour !== j || (i === 0 && s.fin <= hhmm)) continue;
        out.push({ ...s, date, enfant_id: a.enfant_id });
      }
  }
  return out.sort((x, y) => (x.date + x.debut).localeCompare(y.date + y.debut));
}
