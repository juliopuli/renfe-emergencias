-- =====================================================================
-- Migración v3: Permitir a SuperAdmin/Admin cambiar el PIN de otros usuarios
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_update_staff_pin(
  p_admin_pin TEXT,
  p_staff_id BIGINT,
  p_new_pin TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_target public.staff_users%ROWTYPE;
  v_clean_new TEXT;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  SELECT * INTO v_target FROM public.staff_users WHERE id = p_staff_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Usuario no encontrado');
  END IF;

  -- Permisos:
  -- 1) SuperAdmin puede cambiar el PIN de cualquier usuario (incluido él mismo, Admins y otros SuperAdmins)
  -- 2) Admin puede cambiar su propio PIN o el de Gestores de su misma provincia
  -- 3) Gestor solo puede cambiar su propio PIN
  IF v_user.role = 'superadmin' THEN
    -- permitido
  ELSIF v_user.role = 'admin' THEN
    IF v_target.id <> v_user.id AND NOT (v_target.role = 'gestor' AND v_target.province = v_user.province) THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo puedes cambiar el PIN de gestores de tu provincia o el tuyo propio');
    END IF;
  ELSE
    IF v_target.id <> v_user.id THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo puedes cambiar tu propio PIN');
    END IF;
  END IF;

  v_clean_new := trim(COALESCE(p_new_pin, ''));
  IF v_clean_new = '' THEN
    v_clean_new := public._generate_unique_staff_pin();
  ELSE
    IF length(v_clean_new) < 4 OR length(v_clean_new) > 12 THEN
      RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nuevo PIN debe tener entre 4 y 12 caracteres');
    END IF;
    IF EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_clean_new AND id <> v_target.id) THEN
      RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Ese PIN ya está en uso por otro usuario');
    END IF;
  END IF;

  UPDATE public.staff_users SET pin = v_clean_new WHERE id = v_target.id;

  RETURN jsonb_build_object(
    'ok', true,
    'staff_id', v_target.id,
    'new_pin', v_clean_new,
    'is_self', (v_target.id = v_user.id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_staff_pin(TEXT, BIGINT, TEXT) TO anon, authenticated;
