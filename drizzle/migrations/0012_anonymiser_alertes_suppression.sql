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
 UPDATE public.alertes SET lue=true,message='Demande de suppression traitée',verifie_at=coalesce(verifie_at,now()),verifie_par=coalesce(verifie_par,_admin_id) WHERE demande_id IN (SELECT id FROM public.demandes_suppression WHERE user_id=_user_id);
 UPDATE public.demandes_suppression SET user_id=NULL,nom_complet='',message_admin=NULL,statut=CASE WHEN statut='en_attente' THEN 'accepte' ELSE statut END,resolved_by=CASE WHEN statut='en_attente' THEN _admin_id ELSE resolved_by END,resolved_at=CASE WHEN statut='en_attente' THEN now() ELSE resolved_at END,updated_at=now() WHERE user_id=_user_id;
 DELETE FROM public.profiles WHERE id=_user_id;
 DELETE FROM public.user_roles WHERE user_id=_user_id;
END $$;
REVOKE ALL ON FUNCTION public.finaliser_suppression_compte(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finaliser_suppression_compte(uuid,uuid,uuid) TO service_role;