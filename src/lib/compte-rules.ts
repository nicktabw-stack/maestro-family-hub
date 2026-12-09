export function confirmationSuppressionValide(nomAttendu: string, saisie: string) {
  return nomAttendu.trim().length > 0 && saisie.trim() === nomAttendu.trim();
}

export function peutSupprimerCompte(estAdmin: boolean, adminId: string, cibleId: string) {
  return estAdmin && adminId !== cibleId;
}

export function documentAppartientAuCompte(path: string, userId: string) {
  const segments = path.split("/");
  return (
    segments.length === 2 &&
    segments[0] === userId &&
    Boolean(segments[1]) &&
    segments[1] !== "." &&
    segments[1] !== ".." &&
    !path.includes("\\")
  );
}

export function motDePasseValide(motDePasse: string, confirmation: string) {
  if (motDePasse.length < 8) return "Le nouveau mot de passe doit contenir au moins 8 caractères.";
  if (motDePasse !== confirmation) return "Les deux mots de passe ne correspondent pas.";
  return null;
}
