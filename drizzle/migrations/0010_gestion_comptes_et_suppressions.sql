CREATE TABLE public.demandes_suppression (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid,
 nom_complet text NOT NULL,
 role public.app_role NOT NULL,
 statut text NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente','accepte','refuse')),
 message_admin text,
 resolved_by uuid,
 resolved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.demandes_suppression TO authenticated;
GRANT ALL ON public.demandes_suppression TO service_role;
ALTER TABLE public.demandes_suppression ENABLE ROW LEVEL SECURITY;
CREATE POLICY demandes_suppression_select_self ON public.demandes_suppression FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.has_role((select auth.uid()),'admin'));
CREATE POLICY demandes_suppression_admin_update ON public.demandes_suppression FOR UPDATE TO authenticated USING (public.has_role((select auth.uid()),'admin')) WITH CHECK (public.has_role((select auth.uid()),'admin'));
CREATE UNIQUE INDEX demandes_suppression_pending_user_unique ON public.demandes_suppression(user_id) WHERE statut='en_attente';
CREATE INDEX demandes_suppression_status_created_idx ON public.demandes_suppression(statut,created_at DESC);
CREATE INDEX demandes_suppression_user_idx ON public.demandes_suppression(user_id);
ALTER TABLE public.alertes ADD COLUMN demande_id uuid REFERENCES public.demandes_suppression(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX alertes_demande_unique ON public.alertes(demande_id) WHERE demande_id IS NOT NULL;
ALTER TABLE public.push_events DROP CONSTRAINT push_events_kind_check;
ALTER TABLE public.push_events ADD CONSTRAINT push_events_kind_check CHECK (kind IN ('cours_termine','paiement_signale','suppression_demandee'));
CREATE OR REPLACE FUNCTION public.protect_profile_account_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.full_name IS DISTINCT FROM OLD.full_name OR NEW.email IS DISTINCT FROM OLD.email) THEN RAISE EXCEPTION 'Seules les coordonnées sont modifiables.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_profile_account_fields BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_account_fields();
CREATE OR REPLACE FUNCTION public.protect_family_account_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.nom IS DISTINCT FROM OLD.nom OR NEW.actif IS DISTINCT FROM OLD.actif OR NEW.notes_admin IS DISTINCT FROM OLD.notes_admin OR NEW.montant_mensuel IS DISTINCT FROM OLD.montant_mensuel OR NEW.jour_echeance IS DISTINCT FROM OLD.jour_echeance) THEN RAISE EXCEPTION 'Le nom, le statut et le tarif sont réservés à la structure.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_family_account_fields BEFORE UPDATE ON public.familles FOR EACH ROW EXECUTE FUNCTION public.protect_family_account_fields();
CREATE OR REPLACE FUNCTION public.protect_teacher_account_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.statut IS DISTINCT FROM OLD.statut OR NEW.cni_path IS DISTINCT FROM OLD.cni_path OR NEW.diplome_path IS DISTINCT FROM OLD.diplome_path OR NEW.cv_path IS DISTINCT FROM OLD.cv_path OR NEW.specialites IS DISTINCT FROM OLD.specialites OR NEW.niveau_etudes IS DISTINCT FROM OLD.niveau_etudes OR NEW.bio IS DISTINCT FROM OLD.bio OR NEW.motif_refus IS DISTINCT FROM OLD.motif_refus OR NEW.validated_at IS DISTINCT FROM OLD.validated_at OR NEW.validated_by IS DISTINCT FROM OLD.validated_by) THEN RAISE EXCEPTION 'Seules les coordonnées sont modifiables.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_teacher_account_fields BEFORE UPDATE ON public.maitres FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_account_fields();
DROP POLICY roles_insert_self_non_admin ON public.user_roles;
CREATE POLICY roles_insert_self_non_admin ON public.user_roles FOR INSERT TO authenticated WITH CHECK (user_id=(select auth.uid()) AND role<>'admin' AND NOT EXISTS (SELECT 1 FROM public.user_roles existing WHERE existing.user_id=(select auth.uid())));
CREATE OR REPLACE FUNCTION public.demander_suppression_compte() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid:=auth.uid(); _role public.app_role; _nom text; _id uuid;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'non autorise'; END IF;
 SELECT role INTO _role FROM public.user_roles WHERE user_id=_uid AND role IN ('famille','maitre') LIMIT 1;
 IF _role IS NULL THEN RAISE EXCEPTION 'Seuls les comptes famille et maître peuvent faire cette demande.'; END IF;
 SELECT full_name INTO _nom FROM public.profiles WHERE id=_uid;
 PERFORM pg_advisory_xact_lock(hashtextextended('suppression:'||_uid::text,0));
 SELECT id INTO _id FROM public.demandes_suppression WHERE user_id=_uid AND statut='en_attente';
 IF _id IS NOT NULL THEN RETURN _id; END IF;
 INSERT INTO public.demandes_suppression(user_id,nom_complet,role) VALUES(_uid,coalesce(nullif(trim(_nom),''),'Compte'),_role) RETURNING id INTO _id;
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.demander_suppression_compte() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.demander_suppression_compte() TO authenticated;
CREATE OR REPLACE FUNCTION public.queue_deletion_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _recipients uuid[];
BEGIN
 SELECT coalesce(array_agg(user_id),'{}'::uuid[]) INTO _recipients FROM public.user_roles WHERE role='admin';
 INSERT INTO public.alertes(type,message,severite,demande_id) VALUES('Demande de suppression',NEW.nom_complet||' demande la suppression de son compte.','danger',NEW.id) ON CONFLICT(demande_id) WHERE demande_id IS NOT NULL DO NOTHING;
 INSERT INTO public.push_events(kind,resource_id,actor_id,recipient_ids,body,path) VALUES('suppression_demandee',NEW.id,NEW.user_id,_recipients,NEW.nom_complet||' demande la suppression de son compte.','/admin') ON CONFLICT(kind,resource_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_deletion_request() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER queue_deletion_request AFTER INSERT ON public.demandes_suppression FOR EACH ROW EXECUTE FUNCTION public.queue_deletion_request();
CREATE OR REPLACE FUNCTION public.finaliser_suppression_compte(_user_id uuid,_famille_id uuid,_admin_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _famille_id IS NOT NULL THEN
  DELETE FROM public.enfants WHERE famille_id=_famille_id;
  DELETE FROM public.alertes WHERE famille_id=_famille_id;
  UPDATE public.familles SET user_id=NULL,nom='',telephone=NULL,adresse=NULL,quartier=NULL,actif=false,notes_admin=NULL,latitude=NULL,longitude=NULL,montant_mensuel=0,jour_echeance=NULL,updated_at=now() WHERE id=_famille_id;
 END IF;
 DELETE FROM public.push_devices WHERE user_id=_user_id;
 UPDATE public.push_events SET recipient_ids=array_remove(recipient_ids,_user_id) WHERE _user_id=ANY(recipient_ids);
 DELETE FROM public.push_events WHERE actor_id=_user_id;
 UPDATE public.alertes SET lue=true,verifie_at=coalesce(verifie_at,now()),verifie_par=coalesce(verifie_par,_admin_id) WHERE demande_id IN (SELECT id FROM public.demandes_suppression WHERE user_id=_user_id);
 UPDATE public.demandes_suppression SET user_id=NULL,nom_complet='',message_admin=NULL,statut=CASE WHEN statut='en_attente' THEN 'accepte' ELSE statut END,resolved_by=CASE WHEN statut='en_attente' THEN _admin_id ELSE resolved_by END,resolved_at=CASE WHEN statut='en_attente' THEN now() ELSE resolved_at END,updated_at=now() WHERE user_id=_user_id;
 DELETE FROM public.profiles WHERE id=_user_id;
 DELETE FROM public.user_roles WHERE user_id=_user_id;
END $$;
REVOKE ALL ON FUNCTION public.finaliser_suppression_compte(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finaliser_suppression_compte(uuid,uuid,uuid) TO service_role;