import { describe, it } from "node:test";
import { strictEqual } from "node:assert";
import {
  confirmationSuppressionValide,
  motDePasseValide,
  peutSupprimerCompte,
} from "./compte-rules";

describe("gestion des comptes", () => {
  it("exige la saisie exacte du nom avant une suppression définitive", () => {
    strictEqual(confirmationSuppressionValide("Famille Diop", "Famille Diop"), true);
    strictEqual(confirmationSuppressionValide("Famille Diop", "Diop"), false);
    strictEqual(confirmationSuppressionValide("Famille Diop", ""), false);
  });

  it("interdit à un admin de supprimer son propre compte", () => {
    strictEqual(peutSupprimerCompte(true, "admin-1", "admin-1"), false);
    strictEqual(peutSupprimerCompte(true, "admin-1", "famille-1"), true);
    strictEqual(peutSupprimerCompte(false, "admin-1", "famille-1"), false);
  });

  it("exige huit caractères et deux mots de passe identiques", () => {
    strictEqual(motDePasseValide("court12", "court12") !== null, true);
    strictEqual(
      motDePasseValide("motdepasse", "different"),
      "Les deux mots de passe ne correspondent pas.",
    );
    strictEqual(motDePasseValide("motdepasse", "motdepasse"), null);
  });
});
