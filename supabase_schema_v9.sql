-- ============================================================
-- Convenio Renfe · Unidad de Emergencias — Esquema v9
-- Permite únicamente al SuperAdmin eliminar una intervención
-- y todo su contenido (registros de reparto e informe).
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_delete_intervention(
  p_admin_pin TEXT,
  p_id BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_int  public.interventions%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF v_user.role <> 'superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo el SuperAdmin puede eliminar intervenciones');
  END IF;

  SELECT * INTO v_int FROM public.interventions WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
  END IF;

  -- Eliminar todos los registros de reparto asociados y después la intervención
  DELETE FROM public.distributions WHERE intervention_id = p_id;
  DELETE FROM public.interventions WHERE id = p_id;

  RETURN jsonb_build_object(
    'ok', true,
    'deleted_id', p_id,
    'title', v_int.title
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_intervention(TEXT, BIGINT) TO anon, authenticated;
