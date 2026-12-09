import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  confirmationSuppressionValide,
  documentAppartientAuCompte,
  peutSupprimerCompte,
} from "@/lib/compte-rules";

async function verifierAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Accès réservé à la structure.");
}

export const enregistrerMesCoordonnees = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        telephone: z.string().max(30),
        adresse: z.string().max(300),
        quartier: z.string().max(120),
        zone: z.string().max(120),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const telephone = data.telephone.trim() || null;
    const { error: profilError } = await context.supabase
      .from("profiles")
      .update({ telephone })
      .eq("id", context.userId);
    if (profilError) throw new Error("Impossible d’enregistrer le téléphone.");
    const { data: famille, error: familleReadError } = await context.supabase
      .from("familles")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (familleReadError) throw new Error("Impossible de lire votre fiche.");
    if (famille) {
      const { error } = await context.supabase
        .from("familles")
        .update({
          telephone,
          adresse: data.adresse.trim() || null,
          quartier: data.quartier.trim() || null,
        })
        .eq("id", famille.id);
      if (error) throw new Error("Impossible d’enregistrer les coordonnées.");
      return { ok: true };
    }
    const { data: maitre, error: maitreError } = await context.supabase
      .from("maitres")
      .update({ zone: data.zone.trim() || null })
      .eq("user_id", context.userId)
      .select("id")
      .maybeSingle();
    if (maitreError || !maitre)
      throw new Error("Aucune fiche famille ou maître associée à ce compte.");
    return { ok: true };
  });

export const demanderSuppressionMonCompte = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ motDePasse: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: profil, error: profilError } = await context.supabase
      .from("profiles")
      .select("email")
      .eq("id", context.userId)
      .maybeSingle();
    if (profilError || !profil?.email) throw new Error("Impossible de vérifier le compte.");
    const { error: passwordError } = await context.supabase.auth.signInWithPassword({
      email: profil.email,
      password: data.motDePasse,
    });
    if (passwordError) throw new Error("Mot de passe incorrect.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("creer_demande_suppression", {
      _user_id: context.userId,
    });
    if (error || !id) throw new Error("Impossible de créer la demande. Réessayez.");
    const { dispatchNotification } = await import("./notification-events.server");
    try {
      const result = await dispatchNotification("suppression_demandee", id, context.userId);
      return { id, notificationFailed: result.failed > 0 };
    } catch {
      return { id, notificationFailed: true };
    }
  });

export const definirAccesCompte = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ userId: z.string().uuid(), actif: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await verifierAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: famille }, { data: maitre }] = await Promise.all([
      supabaseAdmin.from("familles").select("id").eq("user_id", data.userId).maybeSingle(),
      supabaseAdmin.from("maitres").select("id").eq("user_id", data.userId).maybeSingle(),
    ]);
    if (!famille && !maitre) throw new Error("Compte introuvable.");
    const precedent = data.actif ? "876000h" : "none";
    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.actif ? "none" : "876000h",
    });
    if (authError) throw new Error("Impossible de modifier l’accès au compte.");
    const result = famille
      ? await supabaseAdmin.from("familles").update({ actif: data.actif }).eq("id", famille.id)
      : await supabaseAdmin
          .from("maitres")
          .update({ compte_actif: data.actif })
          .eq("id", maitre!.id);
    if (result.error) {
      await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: precedent });
      throw new Error("La modification a été annulée. Réessayez.");
    }
    return { ok: true };
  });

export const supprimerCompteDefinitivement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ userId: z.string().uuid(), nom: z.string().max(150) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await verifierAdmin(context);
    if (!peutSupprimerCompte(true, context.userId, data.userId))
      throw new Error("Un administrateur ne peut pas supprimer son propre compte.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: profil }, { data: famille }, { data: maitre }] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name").eq("id", data.userId).maybeSingle(),
      supabaseAdmin.from("familles").select("id,nom").eq("user_id", data.userId).maybeSingle(),
      supabaseAdmin
        .from("maitres")
        .select("id,cni_path,diplome_path,cv_path")
        .eq("user_id", data.userId)
        .maybeSingle(),
    ]);
    if (!profil && !famille && !maitre) throw new Error("Compte introuvable ou déjà supprimé.");
    const nomAttendu = famille?.nom || profil?.full_name || "";
    if (!confirmationSuppressionValide(nomAttendu, data.nom))
      throw new Error("Le nom saisi ne correspond pas exactement au compte.");
    if (maitre) {
      const documents = [maitre.cni_path, maitre.diplome_path, maitre.cv_path].filter(
        (path): path is string => Boolean(path && documentAppartientAuCompte(path, data.userId)),
      );
      if (documents.length) {
        const { error } = await supabaseAdmin.storage.from("documents-maitres").remove(documents);
        if (error)
          throw new Error(
            "Les documents n’ont pas pu être supprimés. Aucune suppression du compte n’a été effectuée.",
          );
      }
    }
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (deleteError) throw new Error("Le compte de connexion n’a pas pu être supprimé. Réessayez.");
    const { error: purgeError } = await supabaseAdmin.rpc("finaliser_suppression_compte", {
      _user_id: data.userId,
      _famille_id: famille?.id ?? "00000000-0000-0000-0000-000000000000",
      _admin_id: context.userId,
    });
    if (purgeError)
      throw new Error(
        "Le compte est supprimé, mais le nettoyage des données doit être repris par la structure.",
      );
    return { ok: true };
  });

export const refuserDemandeSuppression = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ demandeId: z.string().uuid(), message: z.string().trim().min(2).max(500) })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await verifierAdmin(context);
    const { data: demande, error } = await context.supabase
      .from("demandes_suppression")
      .update({
        statut: "refuse",
        message_admin: data.message,
        resolved_by: context.userId,
        resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.demandeId)
      .eq("statut", "en_attente")
      .select("id")
      .maybeSingle();
    if (error || !demande) throw new Error("La demande n’est plus disponible.");
    await context.supabase
      .from("alertes")
      .update({ lue: true, verifie_at: new Date().toISOString(), verifie_par: context.userId })
      .eq("demande_id", data.demandeId);
    return { ok: true };
  });
