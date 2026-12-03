export const MANUAL_MAX_DAYS = 7;
export const SHORT_COURSE_MINUTES = 30;

/** Heure locale Abidjan = UTC. Retourne un message d'erreur ou null. */
export function validerSaisieManuelle(date: string, debut: string, fin: string, now: Date = new Date()): string | null {
  const finTs = Date.parse(`${date}T${fin}:00Z`);
  const debutTs = Date.parse(`${date}T${debut}:00Z`);
  if (!Number.isFinite(finTs) || !Number.isFinite(debutTs)) return 'Date ou heures invalides.';
  if (finTs <= debutTs) return 'L’heure de fin doit être après l’heure de début.';
  if (finTs >= now.getTime()) return 'L’heure de fin ne peut pas être dans le futur.';
  const today = Date.parse(now.toISOString().slice(0, 10) + 'T00:00:00Z');
  if (Date.parse(`${date}T00:00:00Z`) < today - MANUAL_MAX_DAYS * 86400000) return 'La saisie manuelle est limitée aux 7 derniers jours.';
  return null;
}

export function estDureeTresCourte(debut: string | null, fin: string | null): boolean {
  if (!debut || !fin) return false;
  const ms = new Date(fin).getTime() - new Date(debut).getTime();
  return Number.isFinite(ms) && ms >= 0 && ms < SHORT_COURSE_MINUTES * 60000;
}
