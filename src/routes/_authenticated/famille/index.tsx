import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MapPin, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useSessionUser } from "@/hooks/use-auth";
import { AppShell } from "@/components/app-shell";
import { Chargement, EtatVide } from "@/components/chargement";
import {
  StatutBadge,
  libellePaiementComplet,
  tonPaiementComplet,
} from "@/components/statut-badge";
import { formatDateLong, formatJourCourt, formatMois, formatMontant } from "@/lib/format";
import { geolocationErrorMessage, getCurrentPosition } from "@/lib/geolocation";
import { LIEN_PAIEMENT_WAVE, ACTUALISATION_PAIEMENTS_MS, montantPaiementConfirme } from "@/lib/paiement";
import { AssistantPaiement } from "@/components/assistant-paiement";
import { useServerFn } from '@tanstack/react-start';
import { signalerPaiementEtNotifier } from '@/lib/notification-actions.functions';
import { PlanningAffichage } from '@/components/planning';
import { prochainesSeances } from '@/lib/planning';

export const Route = createFileRoute("/_authenticated/famille/")({
  head: () => ({ meta: [
    { title: "MaîtreDom — Mon espace famille" },
    { name: "description", content: "Mensualité, échéance, historique des paiements et suivi des enfants de votre famille." },
    { property: "og:title", content: "MaîtreDom — Mon espace famille" },
    { property: "og:description", content: "Paiements et cours de votre famille." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: EspaceFamille,
});

function EspaceFamille() {
  const signalerServeur = useServerFn(signalerPaiementEtNotifier);
  const { user } = useSessionUser();
  const { data: profil } = useProfile(user?.id);

  const { data: famille, isLoading } = useQuery({
    queryKey: ["famille", user?.id],
    enabled: !!user?.id,
    refetchInterval: ACTUALISATION_PAIEMENTS_MS,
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

  const { data: enfants } = useQuery({
    queryKey: ["enfants-famille", famille?.id],
    enabled: !!famille?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enfants")
        .select("*")
        .eq("famille_id", famille!.id)
        .order("prenom");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: paiements } = useQuery({
    queryKey: ["paiements-famille", famille?.id],
    enabled: !!famille?.id,
    refetchInterval: ACTUALISATION_PAIEMENTS_MS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("paiements")
        .select("*")
        .eq("famille_id", famille!.id)
        .order("mois", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: affectationsFamille } = useQuery({
    queryKey: ["affectations-famille", famille?.id],
    enabled: !!famille?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affectations")
        .select("id, enfant_id, planning, enfants(prenom)")
        .eq("actif", true);
      if (error) throw error;
      return data ?? [];
    },
  });
  const seances = prochainesSeances(affectationsFamille ?? []).slice(0, 8);
  const prenomEnfant = (id: string) =>
    (affectationsFamille ?? []).find((a) => a.enfant_id === id)?.enfants?.prenom ?? "Enfant";

  const { data: avis } = useQuery({
    queryKey: ["avis-famille", famille?.id],
    enabled: !!famille?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avis_mensuels")
        .select("*, enfants(prenom)")
        .order("mois", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data ?? [];
    },
  });

  const queryClient = useQueryClient();
  const [messagePosition, setMessagePosition] = useState<
    { type: "succes" | "erreur"; texte: string } | null
  >(null);

  const enregistrerPosition = useMutation({
    mutationFn: async () => {
      if (!famille?.id) throw new Error("no famille");
      const position = await getCurrentPosition();
      const { data, error } = await supabase
        .from("familles")
        .update({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
        .eq("id", famille.id)
        .select("id, latitude, longitude")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("non-enregistre");
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["famille", user?.id], (ancienne: typeof famille) =>
        ancienne ? { ...ancienne, latitude: data.latitude, longitude: data.longitude } : ancienne,
      );
      setMessagePosition({
        type: "succes",
        texte: `Position enregistrée : ${data.latitude?.toFixed(5)}, ${data.longitude?.toFixed(5)}`,
      });
      toast.success("Position enregistrée", {
        description: `${data.latitude?.toFixed(5)}, ${data.longitude?.toFixed(5)}`,
      });
      queryClient.invalidateQueries({ queryKey: ["famille", user?.id] });
    },
    onError: (err) => {
      const description =
        err instanceof Error && err.message === "non-enregistre"
          ? "Votre fiche famille n'est pas encore reliée à votre compte. Contactez l'administration."
          : geolocationErrorMessage(err);
      setMessagePosition({ type: "erreur", texte: description });
      toast.error("Position non enregistrée", {
        description,
        duration: 7000,
      });
    },
    onMutate: () => setMessagePosition(null),
  });

  const [waveOuvert, setWaveOuvert] = useState(false);
  const [messagePaiement, setMessagePaiement] = useState<
    { type: "succes" | "erreur"; texte: string } | null
  >(null);
  const signaler = useMutation({
    mutationFn: () => signalerServeur(),
    onSuccess: (result) => {
      setWaveOuvert(false);
      setMessagePaiement({
        type: "succes",
        texte: result.notificationFailed ? 'Paiement signalé et visible par la structure. La notification n’a pas pu être remise.' : "Paiement signalé. La structure va vérifier la réception et confirmer.",
      });
      queryClient.invalidateQueries({ queryKey: ["paiements-famille", famille?.id] });
    },
    onError: (error) =>
      setMessagePaiement({
        type: "erreur",
        texte: error?.message === "Le paiement de ce mois est déjà confirmé ou annulé. Contactez la structure pour un autre versement."
          ? error.message
          : "Le signalement n'a pas pu être envoyé. Réessayez.",
      }),
  });

  if (isLoading) return <Chargement />;

  const latitude = famille?.latitude ?? null;
  const longitude = famille?.longitude ?? null;

  return (
    <AppShell role="famille" title="Espace famille" subtitle={profil?.full_name ?? undefined}>
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold">{famille?.nom ?? "Ma famille"}</h2>
        <p className="text-sm text-muted-foreground">
          {[famille?.quartier, famille?.adresse].filter(Boolean).join(" · ") || "Adresse à compléter"}
        </p>

        <div className="mt-3 rounded-xl bg-muted/50 p-3">
          <p className="text-xs font-bold">Position du domicile</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {latitude != null && longitude != null
              ? `Enregistrée : ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
              : "Aucune position enregistrée. Elle sert à vérifier les pointages du maître."}
          </p>
          <button
            disabled={!famille?.id || enregistrerPosition.isPending}
            onClick={() => enregistrerPosition.mutate()}
            className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-primary text-sm font-semibold text-primary disabled:opacity-60"
          >
            <MapPin className="h-4 w-4" />
            {enregistrerPosition.isPending
              ? "Localisation en cours…"
              : latitude != null
                ? "Mettre à jour ma position"
                : "Enregistrer ma position"}
          </button>
          {messagePosition && (
            <p
              role={messagePosition.type === "erreur" ? "alert" : "status"}
              className={`mt-2 rounded-lg px-3 py-2 text-xs font-semibold ${
                messagePosition.type === "erreur"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-primary/10 text-primary"
              }`}
            >
              {messagePosition.texte}
            </p>
          )}
        </div>
      </section>

      <Bloc titre="Mes enfants">
        {!enfants || enfants.length === 0 ? (
          <EtatVide texte="Aucun enfant enregistré. L'administration peut les ajouter pour vous." />
        ) : (
          <ul className="space-y-2">
            {enfants.map((e) => (
              <li key={e.id} className="rounded-2xl border border-border bg-card p-3">
                <p className="text-sm font-semibold">
                  {e.prenom} {e.nom ?? ""}
                </p>
                <p className="text-xs text-muted-foreground">{e.niveau ?? "Niveau non précisé"}</p>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      <Bloc titre="Paiements">
        <section className="mb-3 rounded-2xl border border-border bg-card p-3">
          <div className="mb-2 rounded-xl bg-muted/50 p-3">
            {Number(famille?.montant_mensuel ?? 0) > 0 ? (
              <p className="text-sm font-bold">
                Montant dû : {formatMontant(Number(famille?.montant_mensuel))}
                {famille?.jour_echeance
                  ? ` — à régler le ${famille.jour_echeance} du mois`
                  : ""}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Montant mensuel pas encore défini par la structure.
              </p>
            )}
          </div>
          <p className="text-sm font-semibold">
            Après paiement, informez la structure pour confirmation.
          </p>
          <a
            href={LIEN_PAIEMENT_WAVE}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setWaveOuvert(true);
              setMessagePaiement(null);
            }}
            className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground"
          >
            <Smartphone className="h-4 w-4" />
            Payer via Wave
          </a>
          {waveOuvert && (
            <div role="status" className="mt-3 rounded-xl bg-primary/10 p-3">
              <p className="text-xs font-semibold text-primary">
                Une fois votre paiement Wave terminé, cliquez ci-dessous pour prévenir la structure.
              </p>
              <button
                disabled={signaler.isPending}
                onClick={() => signaler.mutate()}
                className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-primary bg-card text-sm font-semibold text-primary disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {signaler.isPending ? "Envoi…" : "J'ai effectué le paiement"}
              </button>
            </div>
          )}
          {messagePaiement && (
            <p
              role={messagePaiement.type === "erreur" ? "alert" : "status"}
              className={`mt-2 rounded-lg px-3 py-2 text-xs font-semibold ${
                messagePaiement.type === "erreur"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-success/15 text-success"
              }`}
            >
              {messagePaiement.texte}
            </p>
          )}
        </section>
        <AssistantPaiement />
        {!paiements || paiements.length === 0 ? (
          <EtatVide texte="Aucun paiement enregistré." />
        ) : (
          <ul className="space-y-2">
            {paiements.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3"
              >
                <div>
                  <p className="text-sm font-semibold capitalize">
                    {p.statut === "a_jour"
                      ? formatDateLong(p.date_paiement ?? p.updated_at)
                      : formatMois(p.mois)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.statut === "a_jour"
                      ? formatMontant(montantPaiementConfirme(p, Number(famille?.montant_mensuel ?? 0)))
                      : `${formatMontant(Number(p.montant_paye))} / ${formatMontant(Number(p.montant_du))}`}
                  </p>
                </div>
                <StatutBadge ton={tonPaiementComplet(p)} className="text-right">
                  {libellePaiementComplet(p)}
                </StatutBadge>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      <Bloc titre="Planning de la semaine">
        {!affectationsFamille || affectationsFamille.length === 0 ? (
          <EtatVide texte="Aucun maître affecté pour le moment." />
        ) : (
          <ul className="space-y-2">
            {affectationsFamille.map((a) => (
              <li key={a.id} className="rounded-2xl border border-border bg-card p-3">
                <p className="mb-1 text-sm font-semibold">{a.enfants?.prenom ?? "Enfant"}</p>
                <PlanningAffichage planning={a.planning} vide="Planning pas encore défini par la structure." />
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      <Bloc titre="Prochains cours">
        {seances.length === 0 ? (
          <EtatVide texte="Aucun cours prévu dans les deux prochaines semaines." />
        ) : (
          <ul className="space-y-2">
            {seances.map((s) => (
              <li
                key={`${s.enfant_id}-${s.date}-${s.debut}`}
                className="rounded-2xl border border-border bg-card p-3"
              >
                <p className="truncate text-sm font-semibold">{prenomEnfant(s.enfant_id)}</p>
                <p className="text-xs text-muted-foreground">
                  {formatJourCourt(s.date)} · {s.debut}–{s.fin}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      <Bloc titre="Avis mensuels">
        {!avis || avis.length === 0 ? (
          <EtatVide texte="Aucun avis publié pour le moment." />
        ) : (
          <ul className="space-y-2">
            {avis.map((a) => (
              <li key={a.id} className="rounded-2xl border border-border bg-card p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    {(a as { enfants?: { prenom: string } | null }).enfants?.prenom}
                  </p>
                  <span className="text-xs capitalize text-muted-foreground">
                    {formatMois(a.mois)}
                  </span>
                </div>
                {a.note != null ? (
                  <p className="mt-1 text-xs font-semibold text-primary">Note : {a.note}/20</p>
                ) : null}
                <p className="mt-1 text-sm text-muted-foreground">{a.commentaire ?? "—"}</p>
              </li>
            ))}
          </ul>
        )}
      </Bloc>
    </AppShell>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-sm font-bold">{titre}</h2>
      {children}
    </section>
  );
}
