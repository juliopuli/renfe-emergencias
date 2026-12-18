-- =====================================================================
-- Migración v4: Permitir a Admin y SuperAdmin editar datos iniciales de intervención
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_update_intervention(
  p_admin_pin TEXT,
  p_id BIGINT,
  p_location TEXT,
  p_province TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_int public.interventions%ROWTYPE;
  v_clean_loc TEXT;
  v_new_prov TEXT;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF v_user.role = 'gestor' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo Admin y SuperAdmin pueden editar los datos iniciales');
  END IF;

  SELECT * INTO v_int FROM public.interventions WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
  END IF;

  IF v_user.role = 'admin' AND v_int.province <> v_user.province THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo puedes editar intervenciones de tu provincia');
  END IF;

  v_clean_loc := trim(COALESCE(p_location, ''));
  IF v_clean_loc = '' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El lugar de intervención es obligatorio');
  END IF;

  IF v_user.role = 'superadmin' THEN
    v_new_prov := trim(COALESCE(p_province, ''));
    IF v_new_prov = '' THEN
      v_new_prov := v_int.province;
    END IF;
  ELSE
    v_new_prov := v_int.province;
  END IF;

  UPDATE public.interventions
  SET title = v_clean_loc,
      location = v_clean_loc,
      province = v_new_prov
  WHERE id = p_id
  RETURNING * INTO v_int;

  RETURN jsonb_build_object(
    'ok', true,
    'intervention', jsonb_build_object(
      'id', v_int.id,
      'pin', v_int.pin,
      'title', v_int.title,
      'train_number', v_int.train_number,
      'location', v_int.location,
      'province', v_int.province,
      'notes', v_int.notes,
      'status', v_int.status,
      'created_at', v_int.created_at,
      'closed_at', v_int.closed_at,
      'stats', public._intervention_stats(v_int.id)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_intervention(TEXT, BIGINT, TEXT, TEXT) TO anon, authenticated;
