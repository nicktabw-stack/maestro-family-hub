DROP FUNCTION public.demander_suppression_compte();
CREATE FUNCTION public.creer_demande_suppression(_user_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _role public.app_role; _nom text; _id uuid;
BEGIN
 IF _user_id IS NULL THEN RAISE EXCEPTION 'non autorise'; END IF;
 SELECT role INTO _role FROM public.user_roles WHERE user_id=_user_id AND role IN ('famille','maitre') LIMIT 1;
 IF _role IS NULL THEN RAISE EXCEPTION 'Seuls les comptes famille et maître peuvent faire cette demande.'; END IF;
 SELECT full_name INTO _nom FROM public.profiles WHERE id=_user_id;
 PERFORM pg_advisory_xact_lock(hashtextextended('suppression:'||_user_id::text,0));
 SELECT id INTO _id FROM public.demandes_suppression WHERE user_id=_user_id AND statut='en_attente';
 IF _id IS NOT NULL THEN RETURN _id; END IF;
 INSERT INTO public.demandes_suppression(user_id,nom_complet,role) VALUES(_user_id,coalesce(nullif(trim(_nom),''),'Compte'),_role) RETURNING id INTO _id;
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.creer_demande_suppression(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creer_demande_suppression(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.protect_profile_account_fields() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.protect_family_account_fields() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.protect_teacher_account_fields() FROM PUBLIC,anon,authenticated;