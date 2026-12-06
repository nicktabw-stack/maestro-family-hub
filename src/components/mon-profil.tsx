import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useSessionUser } from "@/hooks/use-auth";
import { AppShell } from "@/components/app-shell";
import { Chargement } from "@/components/chargement";
import { StatutBadge, libelleMaitre, tonMaitre } from "@/components/statut-badge";
import { demanderSuppressionMonCompte, enregistrerMesCoordonnees } from "@/lib/comptes.functions";
import { motDePasseValide } from "@/lib/compte-rules";
import { formatMontant } from "@/lib/format";

const champ =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary disabled:bg-muted disabled:text-muted-foreground";
const label = "mb-1 block text-xs font-semibold";

export function MonProfil({ role }: { role: "famille" | "maitre" }) {
  const { user, loading } = useSessionUser();
  const { data: profil } = useProfile(user?.id);
  const queryClient = useQueryClient();
  const enregistrer = useServerFn(enregistrerMesCoordonnees);
  const demander = useServerFn(demanderSuppressionMonCompte);
  const [coordonnees, setCoordonnees] = useState({
    telephone: "",
    adresse: "",
    quartier: "",
    zone: "",
  });
  const [messageCoordonnees, setMessageCoordonnees] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [messageMotDePasse, setMessageMotDePasse] = useState("");
  const [motDePasseReussi, setMotDePasseReussi] = useState(false);
  const [suppressionOuverte, setSuppressionOuverte] = useState(false);
  const [motDePasseActuel, setMotDePasseActuel] = useState("");
  const [messageSuppression, setMessageSuppression] = useState("");

  const { data: famille, isLoading: familleLoading } = useQuery({
    queryKey: ["profil-famille", user?.id],
    enabled: !!user?.id && role === "famille",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("familles")
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: maitre, isLoading: maitreLoading } = useQuery({
    queryKey: ["profil-maitre", user?.id],
    enabled: !!user?.id && role === "maitre",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maitres")
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: demandes } = useQuery({
    queryKey: ["mes-demandes-suppression", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demandes_suppression")
        .select("id,statut,message_admin,created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    setCoordonnees({
      telephone: profil?.telephone ?? famille?.telephone ?? "",
      adresse: famille?.adresse ?? "",
      quartier: famille?.quartier ?? "",
      zone: maitre?.zone ?? "",
    });
  }, [profil?.telephone, famille?.telephone, famille?.adresse, famille?.quartier, maitre?.zone]);

  const mutationCoordonnees = useMutation({
    mutationFn: () => enregistrer({ data: coordonnees }),
    onSuccess: () => {
      setMessageCoordonnees("Coordonnées enregistrées.");
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
      queryClient.invalidateQueries({
        queryKey: [role === "famille" ? "profil-famille" : "profil-maitre", user?.id],
      });
    },
    onError: (error) =>
      setMessageCoordonnees(error instanceof Error ? error.message : "Enregistrement impossible."),
  });
  const mutationMotDePasse = useMutation({
    mutationFn: async () => {
      const erreur = motDePasseValide(motDePasse, confirmation);
      if (erreur) throw new Error(erreur);
      const { error } = await supabase.auth.updateUser({ password: motDePasse });
      if (error)
        throw new Error("Impossible de changer le mot de passe. Reconnectez-vous puis réessayez.");
    },
    onSuccess: () => {
      setMotDePasse("");
      setConfirmation("");
      setMessageMotDePasse("Mot de passe modifié.");
      setMotDePasseReussi(true);
    },
    onError: (error) => {
      setMessageMotDePasse(error instanceof Error ? error.message : "Modification impossible.");
      setMotDePasseReussi(false);
    },
  });
  const demandeEnAttente = demandes?.find((demande) => demande.statut === "en_attente");
  const dernierRefus = demandes?.find((demande) => demande.statut === "refuse");
  const mutationSuppression = useMutation({
    mutationFn: () => demander({ data: { motDePasse: motDePasseActuel } }),
    onSuccess: (result) => {
      setMotDePasseActuel("");
      setSuppressionOuverte(false);
      setMessageSuppression(
        result.notificationFailed
          ? "Demande enregistrée. La notification n’a pas pu être remise, mais elle est visible par la structure."
          : "Demande envoyée à la structure.",
      );
      queryClient.invalidateQueries({ queryKey: ["mes-demandes-suppression", user?.id] });
    },
    onError: (error) =>
      setMessageSuppression(error instanceof Error ? error.message : "Demande impossible."),
  });

  if (loading || familleLoading || maitreLoading) return <Chargement />;
  const nom = role === "famille" ? famille?.nom : profil?.full_name;

  return (
    <AppShell role={role} title="Mon profil" subtitle={nom || undefined}>
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Informations du compte</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Nom</dt>
            <dd className="font-semibold">{nom || "—"}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Adresse e-mail</dt>
            <dd className="break-words font-semibold">{profil?.email ?? user?.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Rôle</dt>
            <dd className="font-semibold">{role === "famille" ? "Famille" : "Maître"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Statut</dt>
            <dd>
              {role === "maitre" ? (
                <StatutBadge ton={tonMaitre(maitre?.statut ?? "en_attente")}>
                  {libelleMaitre(maitre?.statut ?? "en_attente")}
                </StatutBadge>
              ) : (
                <span className="font-semibold">
                  {famille?.actif ? "Compte actif" : "Compte désactivé"}
                </span>
              )}
            </dd>
          </div>
          {role === "famille" && (
            <>
              <div>
                <dt className="text-xs text-muted-foreground">Tarif mensuel</dt>
                <dd className="font-semibold">
                  {formatMontant(Number(famille?.montant_mensuel ?? 0))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Échéance</dt>
                <dd className="font-semibold">
                  {famille?.jour_echeance ? `Le ${famille.jour_echeance} du mois` : "Non définie"}
                </dd>
              </div>
            </>
          )}
          {role === "maitre" && (
            <>
              <div>
                <dt className="text-xs text-muted-foreground">Matières</dt>
                <dd className="font-semibold">{maitre?.specialites ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Niveau d’études</dt>
                <dd className="font-semibold">{maitre?.niveau_etudes ?? "—"}</dd>
              </div>
            </>
          )}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Le rôle, le statut et le tarif sont gérés uniquement par la structure.
        </p>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Mes coordonnées</h2>
        <div className="mt-3 grid gap-3">
          <label className={label}>
            Téléphone
            <input
              type="tel"
              maxLength={30}
              className={champ}
              value={coordonnees.telephone}
              onChange={(event) =>
                setCoordonnees({ ...coordonnees, telephone: event.target.value })
              }
            />
          </label>
          {role === "famille" ? (
            <>
              <label className={label}>
                Quartier
                <input
                  maxLength={120}
                  className={champ}
                  value={coordonnees.quartier}
                  onChange={(event) =>
                    setCoordonnees({ ...coordonnees, quartier: event.target.value })
                  }
                />
              </label>
              <label className={label}>
                Adresse
                <textarea
                  maxLength={300}
                  className="min-h-20 w-full rounded-xl border border-input bg-card p-3 text-sm outline-none focus:border-primary"
                  value={coordonnees.adresse}
                  onChange={(event) =>
                    setCoordonnees({ ...coordonnees, adresse: event.target.value })
                  }
                />
              </label>
            </>
          ) : (
            <label className={label}>
              Zone d’intervention
              <input
                maxLength={120}
                className={champ}
                value={coordonnees.zone}
                onChange={(event) => setCoordonnees({ ...coordonnees, zone: event.target.value })}
              />
            </label>
          )}
          <button
            disabled={mutationCoordonnees.isPending}
            onClick={() => {
              setMessageCoordonnees("");
              mutationCoordonnees.mutate();
            }}
            className="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {mutationCoordonnees.isPending ? "Enregistrement…" : "Enregistrer mes coordonnées"}
          </button>
          {messageCoordonnees && (
            <p
              role={mutationCoordonnees.isError ? "alert" : "status"}
              className={`text-sm ${mutationCoordonnees.isError ? "text-destructive" : "text-success"}`}
            >
              {messageCoordonnees}
            </p>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">Changer mon mot de passe</h2>
        <div className="mt-3 grid gap-2">
          <input
            aria-label="Nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            className={champ}
            placeholder="Nouveau mot de passe (8 caractères minimum)"
            value={motDePasse}
            onChange={(event) => setMotDePasse(event.target.value)}
          />
          <input
            aria-label="Confirmer le nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            className={champ}
            placeholder="Confirmer le nouveau mot de passe"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
          <button
            disabled={mutationMotDePasse.isPending}
            onClick={() => mutationMotDePasse.mutate()}
            className="h-11 rounded-xl border border-primary text-sm font-semibold text-primary disabled:opacity-50"
          >
            {mutationMotDePasse.isPending ? "Modification…" : "Modifier le mot de passe"}
          </button>
          {messageMotDePasse && (
            <p
              role={motDePasseReussi ? "status" : "alert"}
              className={`text-sm ${motDePasseReussi ? "text-success" : "text-destructive"}`}
            >
              {messageMotDePasse}
            </p>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-destructive/30 bg-card p-4">
        <h2 className="text-sm font-bold">Suppression du compte</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          La structure examinera votre demande. La suppression efface vos données personnelles et
          documents ; les paiements sont conservés sans nom.
        </p>
        {demandeEnAttente && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary"
          >
            Demande en attente de traitement par la structure.
          </p>
        )}
        {!demandeEnAttente && dernierRefus && (
          <p role="status" className="mt-3 rounded-xl bg-muted p-3 text-sm">
            Demande refusée :{" "}
            {dernierRefus.message_admin ?? "Contactez la structure pour plus d’informations."}
          </p>
        )}
        {!demandeEnAttente && (
          <button
            onClick={() => {
              setSuppressionOuverte(!suppressionOuverte);
              setMessageSuppression("");
            }}
            className="mt-3 text-sm font-semibold text-destructive"
          >
            Demander la suppression de mon compte
          </button>
        )}
        {suppressionOuverte && !demandeEnAttente && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted-foreground">
              Confirmez avec votre mot de passe actuel.
            </p>
            <input
              aria-label="Mot de passe actuel pour demander la suppression"
              type="password"
              autoComplete="current-password"
              className={champ}
              value={motDePasseActuel}
              onChange={(event) => setMotDePasseActuel(event.target.value)}
            />
            <button
              disabled={!motDePasseActuel || mutationSuppression.isPending}
              onClick={() => mutationSuppression.mutate()}
              className="h-11 w-full rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-50"
            >
              {mutationSuppression.isPending ? "Vérification…" : "Confirmer ma demande"}
            </button>
          </div>
        )}
        {messageSuppression && (
          <p
            role={mutationSuppression.isError ? "alert" : "status"}
            className={`mt-2 text-sm ${mutationSuppression.isError ? "text-destructive" : "text-success"}`}
          >
            {messageSuppression}
          </p>
        )}
      </section>
    </AppShell>
  );
}
