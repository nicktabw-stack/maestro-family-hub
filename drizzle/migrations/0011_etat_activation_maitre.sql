ALTER TABLE public.maitres ADD COLUMN compte_actif boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.protect_teacher_account_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.statut IS DISTINCT FROM OLD.statut OR NEW.compte_actif IS DISTINCT FROM OLD.compte_actif OR NEW.cni_path IS DISTINCT FROM OLD.cni_path OR NEW.diplome_path IS DISTINCT FROM OLD.diplome_path OR NEW.cv_path IS DISTINCT FROM OLD.cv_path OR NEW.specialites IS DISTINCT FROM OLD.specialites OR NEW.niveau_etudes IS DISTINCT FROM OLD.niveau_etudes OR NEW.bio IS DISTINCT FROM OLD.bio OR NEW.motif_refus IS DISTINCT FROM OLD.motif_refus OR NEW.validated_at IS DISTINCT FROM OLD.validated_at OR NEW.validated_by IS DISTINCT FROM OLD.validated_by) THEN RAISE EXCEPTION 'Seules les coordonnées sont modifiables.'; END IF;
 RETURN NEW;
END $$;