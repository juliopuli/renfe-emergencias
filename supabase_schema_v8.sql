-- =====================================================================
-- Migración v8: Permitir modificar totales (personas y productos) en intervenciones cerradas
-- =====================================================================

ALTER TABLE public.interventions
  ADD COLUMN IF NOT EXISTS manual_stats JSONB DEFAULT NULL;

-- Actualizar _intervention_stats para usar manual_stats si existen
CREATE OR REPLACE FUNCTION public._intervention_stats(p_int_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_manual JSONB;
  v_h INT;
  v_m INT;
  v_no INT;
  v_na INT;
  v_ops INT;
  v_calc JSONB;
BEGIN
  SELECT manual_stats INTO v_manual FROM public.interventions WHERE id = p_int_id;

  IF v_manual IS NOT NULL THEN
    v_h := GREATEST(0, COALESCE((v_manual->'personas'->>'hombre')::INT, 0));
    v_m := GREATEST(0, COALESCE((v_manual->'personas'->>'mujer')::INT, 0));
    v_no := GREATEST(0, COALESCE((v_manual->'personas'->>'nino')::INT, 0));
    v_na := GREATEST(0, COALESCE((v_manual->'personas'->>'nina')::INT, 0));

    SELECT COUNT(DISTINCT NULLIF(trim(operator_label), ''))
    INTO v_ops
    FROM public.distributions
    WHERE intervention_id = p_int_id;

    RETURN jsonb_build_object(
      'total_personas', v_h + v_m + v_no + v_na,
      'is_manual', true,
      'personas', jsonb_build_object(
        'hombre', v_h,
        'mujer', v_m,
        'nino', v_no,
        'nina', v_na
      ),
      'productos', jsonb_build_object(
        'agua', GREATEST(0, COALESCE((v_manual->'productos'->>'agua')::INT, 0)),
        'barrita', GREATEST(0, COALESCE((v_manual->'productos'->>'barrita')::INT, 0)),
        'manta', GREATEST(0, COALESCE((v_manual->'productos'->>'manta')::INT, 0)),
        'toallitas', GREATEST(0, COALESCE((v_manual->'productos'->>'toallitas')::INT, 0)),
        'manta_sirius', GREATEST(0, COALESCE((v_manual->'productos'->>'manta_sirius')::INT, 0))
      ),
      'operadores_identificados', COALESCE(v_ops, 0)
    );
  END IF;

  SELECT jsonb_build_object(
    'total_personas', COUNT(*),
    'is_manual', false,
    'personas', jsonb_build_object(
      'hombre', COALESCE(SUM(CASE WHEN person_type = 'hombre' THEN 1 ELSE 0 END), 0),
      'mujer', COALESCE(SUM(CASE WHEN person_type = 'mujer' THEN 1 ELSE 0 END), 0),
      'nino', COALESCE(SUM(CASE WHEN person_type = 'nino' THEN 1 ELSE 0 END), 0),
      'nina', COALESCE(SUM(CASE WHEN person_type = 'nina' THEN 1 ELSE 0 END), 0)
    ),
    'productos', jsonb_build_object(
      'agua', COALESCE(SUM(agua), 0),
      'barrita', COALESCE(SUM(barrita), 0),
      'manta', COALESCE(SUM(manta), 0),
      'toallitas', COALESCE(SUM(toallitas), 0),
      'manta_sirius', COALESCE(SUM(manta_sirius), 0)
    ),
    'operadores_identificados', COUNT(DISTINCT NULLIF(trim(operator_label), ''))
  )
  INTO v_calc
  FROM public.distributions
  WHERE intervention_id = p_int_id;

  RETURN v_calc;
END;
$$;

REVOKE ALL ON FUNCTION public._intervention_stats(BIGINT) FROM PUBLIC, anon, authenticated;

-- Nuevo RPC para modificar los totales en una intervención cerrada
CREATE OR REPLACE FUNCTION public.admin_update_closed_stats(
  p_admin_pin TEXT,
  p_id BIGINT,
  p_stats JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_int public.interventions%ROWTYPE;
  v_clean JSONB;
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

  IF v_int.status <> 'closed' THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Solo se pueden editar los totales cuando la intervención está cerrada');
  END IF;

  v_clean := jsonb_build_object(
    'personas', jsonb_build_object(
      'hombre', GREATEST(0, COALESCE((p_stats->'personas'->>'hombre')::INT, 0)),
      'mujer', GREATEST(0, COALESCE((p_stats->'personas'->>'mujer')::INT, 0)),
      'nino', GREATEST(0, COALESCE((p_stats->'personas'->>'nino')::INT, 0)),
      'nina', GREATEST(0, COALESCE((p_stats->'personas'->>'nina')::INT, 0))
    ),
    'productos', jsonb_build_object(
      'agua', GREATEST(0, COALESCE((p_stats->'productos'->>'agua')::INT, 0)),
      'barrita', GREATEST(0, COALESCE((p_stats->'productos'->>'barrita')::INT, 0)),
      'manta', GREATEST(0, COALESCE((p_stats->'productos'->>'manta')::INT, 0)),
      'toallitas', GREATEST(0, COALESCE((p_stats->'productos'->>'toallitas')::INT, 0)),
      'manta_sirius', GREATEST(0, COALESCE((p_stats->'productos'->>'manta_sirius')::INT, 0))
    )
  );

  UPDATE public.interventions
  SET manual_stats = v_clean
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

GRANT EXECUTE ON FUNCTION public.admin_update_closed_stats(TEXT, BIGINT, JSONB) TO anon, authenticated;
