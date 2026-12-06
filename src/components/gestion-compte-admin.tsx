import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { definirAccesCompte, supprimerCompteDefinitivement } from "@/lib/comptes.functions";
import { confirmationSuppressionValide } from "@/lib/compte-rules";

function useRafraichirComptes() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of ["admin-familles", "admin-maitres", "synthese-admin", "admin-attention"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
}

export function SuppressionDefinitiveAdmin({
  userId,
  nom,
  libelle = "Supprimer définitivement",
}: {
  userId: string;
  nom: string;
  libelle?: string;
}) {
  const supprimer = useServerFn(supprimerCompteDefinitivement);
  const rafraichir = useRafraichirComptes();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [message, setMessage] = useState("");
  const mutation = useMutation({
    mutationFn: () => supprimer({ data: { userId, nom: saisie } }),
    onSuccess: () => {
      setMessage("Compte supprimé définitivement.");
      setOuvert(false);
      rafraichir();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Suppression impossible. Réessayez."),
  });

  return (
    <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
      <button
        type="button"
        onClick={() => {
          setOuvert(!ouvert);
          setMessage("");
        }}
        className="text-xs font-semibold text-destructive"
      >
        {libelle}
      </button>
      {ouvert && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Cette action efface le compte, les données personnelles, les documents et les cours. Les
            paiements sont conservés sans nom. Tapez <strong>{nom}</strong> pour confirmer.
          </p>
          <input
            aria-label={`Nom de confirmation pour ${nom}`}
            value={saisie}
            onChange={(event) => setSaisie(event.target.value)}
            className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-destructive"
            placeholder={nom}
          />
          <button
            type="button"
            disabled={!confirmationSuppressionValide(nom, saisie) || mutation.isPending}
            onClick={() => {
              setMessage("");
              mutation.mutate();
            }}
            className="h-10 w-full rounded-xl bg-destructive text-xs font-semibold text-destructive-foreground disabled:opacity-50"
          >
            {mutation.isPending ? "Suppression…" : "Confirmer la suppression définitive"}
          </button>
        </div>
      )}
      {message && (
        <p
          role={mutation.isError ? "alert" : "status"}
          className={`mt-2 text-xs ${mutation.isError ? "text-destructive" : "text-success"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function BasculeAccesAdmin({ userId, actif }: { userId: string; actif: boolean }) {
  const definir = useServerFn(definirAccesCompte);
  const rafraichir = useRafraichirComptes();
  const [message, setMessage] = useState("");
  const mutation = useMutation({
    mutationFn: () => definir({ data: { userId, actif: !actif } }),
    onSuccess: () => {
      setMessage(actif ? "Compte désactivé : la connexion est bloquée." : "Compte réactivé.");
      rafraichir();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Modification impossible."),
  });
  return (
    <div>
      <button
        type="button"
        disabled={mutation.isPending}
        onClick={() => {
          setMessage("");
          mutation.mutate();
        }}
        className="rounded-xl border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
      >
        {mutation.isPending ? "Patientez…" : actif ? "Désactiver" : "Réactiver"}
      </button>
      {message && (
        <p
          role={mutation.isError ? "alert" : "status"}
          className={`mt-2 text-xs ${mutation.isError ? "text-destructive" : "text-muted-foreground"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function GestionCompteAdmin({
  userId,
  nom,
  actif,
}: {
  userId: string;
  nom: string;
  actif: boolean;
}) {
  return (
    <section className="mt-3 rounded-xl bg-muted/50 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold">Accès au compte</p>
        <BasculeAccesAdmin userId={userId} actif={actif} />
      </div>
      {nom.trim() ? (
        <SuppressionDefinitiveAdmin userId={userId} nom={nom} />
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Renseignez le nom du profil avant de supprimer ce compte.
        </p>
      )}
    </section>
  );
}
