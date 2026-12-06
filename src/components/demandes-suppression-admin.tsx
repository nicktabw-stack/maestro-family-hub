import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { refuserDemandeSuppression } from "@/lib/comptes.functions";
import { SuppressionDefinitiveAdmin } from "@/components/gestion-compte-admin";
import { EtatVide } from "@/components/chargement";

export type DemandeSuppression = {
  id: string;
  user_id: string | null;
  nom_complet: string;
  role: "admin" | "maitre" | "famille";
  created_at: string;
};

export function DemandesSuppressionAdmin({ demandes }: { demandes: DemandeSuppression[] }) {
  const refuser = useServerFn(refuserDemandeSuppression);
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) =>
      refuser({ data: { demandeId: id, message } }),
    onSuccess: (_result, variables) => {
      setMessages((current) => ({ ...current, [variables.id]: "" }));
      queryClient.invalidateQueries({ queryKey: ["synthese-admin"] });
      queryClient.invalidateQueries({ queryKey: ["admin-attention"] });
    },
    onError: (error, variables) =>
      setErreurs((current) => ({
        ...current,
        [variables.id]: error instanceof Error ? error.message : "Refus impossible.",
      })),
  });

  return (
    <section id="demandes-suppression" className="mt-5">
      <h2 className="mb-2 text-sm font-bold">Demandes de suppression de compte</h2>
      {!demandes.length ? (
        <EtatVide texte="Aucune demande de suppression en attente." />
      ) : (
        <ul className="space-y-3">
          {demandes.map((demande) => (
            <li key={demande.id} className="rounded-2xl border border-destructive/30 bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">{demande.nom_complet}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {demande.role} · {new Date(demande.created_at).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <span className="rounded-full bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                  À traiter
                </span>
              </div>
              {demande.user_id && (
                <SuppressionDefinitiveAdmin
                  userId={demande.user_id}
                  nom={demande.nom_complet}
                  libelle="Accepter la demande"
                />
              )}
              <div className="mt-3 space-y-2">
                <label className="text-xs font-semibold">
                  Message en cas de refus
                  <textarea
                    maxLength={500}
                    value={messages[demande.id] ?? ""}
                    onChange={(event) =>
                      setMessages((current) => ({ ...current, [demande.id]: event.target.value }))
                    }
                    className="mt-1 min-h-20 w-full rounded-xl border border-input bg-card p-3 text-sm font-normal outline-none focus:border-primary"
                    placeholder="Expliquez la raison du refus à l’utilisateur."
                  />
                </label>
                <button
                  disabled={(messages[demande.id] ?? "").trim().length < 2 || mutation.isPending}
                  onClick={() => {
                    setErreurs((current) => ({ ...current, [demande.id]: "" }));
                    mutation.mutate({
                      id: demande.id,
                      message: (messages[demande.id] ?? "").trim(),
                    });
                  }}
                  className="h-10 w-full rounded-xl border border-border text-xs font-semibold disabled:opacity-50"
                >
                  {mutation.isPending && mutation.variables?.id === demande.id
                    ? "Envoi…"
                    : "Refuser avec un message"}
                </button>
                {erreurs[demande.id] && (
                  <p role="alert" className="text-xs text-destructive">
                    {erreurs[demande.id]}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
