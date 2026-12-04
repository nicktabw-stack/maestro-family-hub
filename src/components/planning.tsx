import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { JOURS, lirePlanning, libelleJour, validerPlanning, type Seance } from "@/lib/planning";
import { cn } from "@/lib/utils";

export function PlanningAffichage({
  planning,
  vide = "Aucun planning défini.",
}: {
  planning: unknown;
  vide?: string;
}) {
  const p = lirePlanning(planning);
  if (p.length === 0) return <p className="text-xs text-muted-foreground">{vide}</p>;
  return (
    <div>
      <p className="text-xs font-semibold">
        {p.length} séance{p.length > 1 ? "s" : ""} par semaine
      </p>
      <ul className="mt-1 space-y-0.5">
        {p.map((s) => (
          <li key={s.jour} className="text-xs text-muted-foreground">
            {libelleJour(s.jour)} · {s.debut}–{s.fin}
          </li>
        ))}
      </ul>
    </div>
  );
}

const champ =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-2 text-sm outline-hidden focus:border-primary";

export function PlanningEditeur({
  affectationId,
  planning,
}: {
  affectationId: string;
  planning: unknown;
}) {
  const queryClient = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [valeur, setValeur] = useState<Seance[]>(() => lirePlanning(planning));
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const basculer = (jour: number) =>
    setValeur((v) =>
      v.some((s) => s.jour === jour)
        ? v.filter((s) => s.jour !== jour)
        : [...v, { jour, debut: "16:00", fin: "18:00" }].sort((a, b) => a.jour - b.jour),
    );
  const changer = (jour: number, champNom: "debut" | "fin", h: string) =>
    setValeur((v) => v.map((s) => (s.jour === jour ? { ...s, [champNom]: h } : s)));

  const enregistrer = useMutation({
    mutationFn: async () => {
      const err = validerPlanning(valeur);
      if (err) throw new Error(err);
      const { error } = await supabase
        .from("affectations")
        .update({ planning: valeur })
        .eq("id", affectationId);
      if (error) throw new Error("Planning non enregistré. Réessayez.");
    },
    onMutate: () => setMessage(null),
    onSuccess: () => {
      setMessage({ ok: true, texte: "Planning enregistré." });
      setOuvert(false);
      void queryClient.invalidateQueries({ queryKey: ["affectations"] });
    },
    onError: (e) => setMessage({ ok: false, texte: e.message }),
  });

  return (
    <div className="mt-3 rounded-xl border border-border p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-bold">Planning hebdomadaire</p>
          {!ouvert && <PlanningAffichage planning={planning} />}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => {
            setValeur(lirePlanning(planning));
            setOuvert(!ouvert);
            setMessage(null);
          }}
        >
          {ouvert ? "Annuler" : "Modifier"}
        </Button>
      </div>
      {ouvert && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jours de cours">
            {JOURS.map((j) => {
              const actif = valeur.some((s) => s.jour === j.jour);
              return (
                <button
                  key={j.jour}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => basculer(j.jour)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold",
                    actif ? "bg-primary text-primary-foreground" : "border border-border",
                  )}
                >
                  {j.libelle}
                </button>
              );
            })}
          </div>
          {valeur.map((s) => (
            <div
              key={s.jour}
              className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2"
            >
              <span className="text-xs font-semibold">{libelleJour(s.jour)}</span>
              <input
                type="time"
                aria-label={`Début ${libelleJour(s.jour)}`}
                className={champ}
                value={s.debut}
                onChange={(e) => changer(s.jour, "debut", e.target.value)}
              />
              <input
                type="time"
                aria-label={`Fin ${libelleJour(s.jour)}`}
                className={champ}
                value={s.fin}
                onChange={(e) => changer(s.jour, "fin", e.target.value)}
              />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            {valeur.length} séance{valeur.length > 1 ? "s" : ""} par semaine
          </p>
          <Button size="sm" disabled={enregistrer.isPending} onClick={() => enregistrer.mutate()}>
            {enregistrer.isPending ? "Enregistrement…" : "Enregistrer le planning"}
          </Button>
        </div>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={cn("mt-2 text-xs", message.ok ? "text-foreground" : "text-destructive")}
        >
          {message.texte}
        </p>
      )}
    </div>
  );
}
