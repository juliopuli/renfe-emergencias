-- =====================================================================
-- Migración v7: Guardar datos de Bloque 1 y Bloque 4.2 (report_data) en Supabase
-- para que al reabrir y volver a cerrar una intervención salgan prerellenos en cualquier dispositivo
-- =====================================================================

ALTER TABLE public.interventions
  ADD COLUMN IF NOT EXISTS report_data JSONB NOT NULL DEFAULT '{}'::JSONB;

CREATE OR REPLACE FUNCTION public.admin_list_interventions(p_admin_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_list JSONB;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  SELECT COALESCE(jsonb_agg(row_json), '[]'::JSONB)
  INTO v_list
  FROM (
    SELECT jsonb_build_object(
      'id', i.id,
      'pin', i.pin,
      'title', i.title,
      'train_number', i.train_number,
      'location', i.location,
      'province', i.province,
      'notes', i.notes,
      'report_data', COALESCE(i.report_data, '{}'::JSONB),
      'status', i.status,
      'created_at', i.created_at,
      'closed_at', i.closed_at,
      'stats', public._intervention_stats(i.id)
    ) AS row_json
    FROM public.interventions i
    WHERE v_user.role = 'superadmin' OR i.province = v_user.province
    ORDER BY (CASE WHEN i.status = 'active' THEN 0 ELSE 1 END), i.created_at DESC
  ) sub;

  RETURN jsonb_build_object('ok', true, 'interventions', v_list);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_intervention_detail(p_admin_pin TEXT, p_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_int public.interventions%ROWTYPE;
  v_dists JSONB;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  SELECT * INTO v_int FROM public.interventions WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
  END IF;

  IF v_user.role <> 'superadmin' AND v_int.province <> v_user.province THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Esta intervención pertenece a otra provincia');
  END IF;

  SELECT COALESCE(jsonb_agg(d_row), '[]'::JSONB)
  INTO v_dists
  FROM (
    SELECT jsonb_build_object(
      'id', d.id,
      'client_uuid', d.client_uuid,
      'operator_label', d.operator_label,
      'person_type', d.person_type,
      'agua', d.agua,
      'barrita', d.barrita,
      'manta', d.manta,
      'toallitas', d.toallitas,
      'manta_sirius', d.manta_sirius,
      'recorded_at', d.recorded_at,
      'synced_at', d.synced_at
    ) AS d_row
    FROM public.distributions d
    WHERE d.intervention_id = p_id
    ORDER BY d.recorded_at DESC, d.id DESC
    LIMIT 200
  ) sub;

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
      'report_data', COALESCE(v_int.report_data, '{}'::JSONB),
      'status', v_int.status,
      'created_at', v_int.created_at,
      'closed_at', v_int.closed_at,
      'stats', public._intervention_stats(v_int.id)
    ),
    'distributions', v_dists
  );
END;
$$;

DROP FUNCTION IF EXISTS public.admin_set_intervention_status(TEXT, BIGINT, TEXT);
CREATE OR REPLACE FUNCTION public.admin_set_intervention_status(
  p_admin_pin TEXT,
  p_id BIGINT,
  p_status TEXT,
  p_report_data JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_new_status TEXT;
  v_int public.interventions%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  SELECT * INTO v_int FROM public.interventions WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
  END IF;

  IF v_user.role <> 'superadmin' AND v_int.province <> v_user.province THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Esta intervención pertenece a otra provincia');
  END IF;

  v_new_status := CASE WHEN p_status = 'closed' THEN 'closed' ELSE 'active' END;

  UPDATE public.interventions
  SET status = v_new_status,
      closed_at = CASE WHEN v_new_status = 'closed' THEN now() ELSE NULL END,
      report_data = CASE WHEN p_report_data IS NOT NULL THEN p_report_data ELSE report_data END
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
      'report_data', COALESCE(v_int.report_data, '{}'::JSONB),
      'status', v_int.status,
      'created_at', v_int.created_at,
      'closed_at', v_int.closed_at,
      'stats', public._intervention_stats(v_int.id)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_interventions(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_intervention_detail(TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_intervention_status(TEXT, BIGINT, TEXT, JSONB) TO anon, authenticated;
