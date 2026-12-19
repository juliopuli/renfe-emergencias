-- =====================================================================
-- Migración v6: Restringir PIN de Gestor, Admin y SuperAdmin a 6 dígitos exactos
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_change_own_pin(p_current_pin TEXT, p_new_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_clean_new TEXT;
BEGIN
  v_user := public._get_staff_by_pin(p_current_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'PIN actual incorrecto');
  END IF;

  v_clean_new := trim(COALESCE(p_new_pin, ''));
  IF v_clean_new !~ '^[0-9]{6}$' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nuevo PIN debe tener exactamente 6 dígitos numéricos');
  END IF;

  IF EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_clean_new AND id <> v_user.id) THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Ese PIN ya está en uso por otro usuario');
  END IF;

  UPDATE public.staff_users SET pin = v_clean_new WHERE id = v_user.id;
  RETURN jsonb_build_object('ok', true, 'new_pin', v_clean_new);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_staff(
  p_admin_pin TEXT,
  p_name TEXT,
  p_role TEXT,
  p_province TEXT,
  p_custom_pin TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_target_role TEXT;
  v_target_province TEXT;
  v_pin TEXT;
  v_created public.staff_users%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF v_user.role = 'gestor' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'No tienes permiso para dar de alta usuarios');
  END IF;

  IF trim(COALESCE(p_name, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nombre es obligatorio');
  END IF;

  v_target_role := lower(trim(COALESCE(p_role, 'gestor')));
  IF v_target_role NOT IN ('gestor', 'admin', 'superadmin') THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Perfil no válido');
  END IF;

  IF v_user.role = 'admin' THEN
    IF v_target_role <> 'gestor' THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Un Admin solo puede dar de alta perfiles de Gestor');
    END IF;
    v_target_province := v_user.province;
  ELSE
    IF v_target_role = 'superadmin' THEN
      v_target_province := 'Todas';
    ELSE
      v_target_province := trim(COALESCE(p_province, ''));
      IF v_target_province NOT IN ('Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla') THEN
        RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Selecciona una provincia válida de Andalucía');
      END IF;
    END IF;
  END IF;

  v_pin := trim(COALESCE(p_custom_pin, ''));
  IF v_pin = '' THEN
    v_pin := public._generate_unique_staff_pin();
  ELSE
    IF v_pin !~ '^[0-9]{6}$' THEN
      RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El PIN debe tener exactamente 6 dígitos numéricos');
    END IF;
    IF EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_pin) THEN
      RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Ese PIN ya está asignado a otro usuario');
    END IF;
  END IF;

  INSERT INTO public.staff_users (name, pin, role, province)
  VALUES (trim(p_name), v_pin, v_target_role, v_target_province)
  RETURNING * INTO v_created;

  RETURN jsonb_build_object(
    'ok', true,
    'staff', jsonb_build_object(
      'id', v_created.id,
      'name', v_created.name,
      'pin', v_created.pin,
      'role', v_created.role,
      'province', v_created.province,
      'created_at', v_created.created_at
    )
  );
END;
$$;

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
    IF v_clean_new !~ '^[0-9]{6}$' THEN
      RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nuevo PIN debe tener exactamente 6 dígitos numéricos');
    END IF;
    IF EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_clean_new AND id <> v_target.id) THEN
      RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Ese PIN ya está en uso por otro usuario');
    END IF;
  END IF;

  UPDATE public.staff_users
  SET pin = v_clean_new,
      has_logged_in = CASE WHEN v_target.id = v_user.id THEN true ELSE false END
  WHERE id = v_target.id;

  RETURN jsonb_build_object(
    'ok', true,
    'staff_id', v_target.id,
    'new_pin', v_clean_new,
    'is_self', (v_target.id = v_user.id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_change_own_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_staff(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_staff_pin(TEXT, BIGINT, TEXT) TO anon, authenticated;
