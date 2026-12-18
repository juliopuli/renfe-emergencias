-- =====================================================================
-- Migración v5: Ocultar PIN con asteriscos tras el primer acceso del usuario
-- =====================================================================

ALTER TABLE public.staff_users
  ADD COLUMN IF NOT EXISTS has_logged_in BOOLEAN NOT NULL DEFAULT false;

-- 1. Al iniciar sesión, marcar has_logged_in = true
CREATE OR REPLACE FUNCTION public.admin_login(p_admin_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'PIN de acceso incorrecto');
  END IF;

  IF NOT v_user.has_logged_in THEN
    UPDATE public.staff_users SET has_logged_in = true WHERE id = v_user.id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'user', jsonb_build_object(
      'id', v_user.id,
      'name', v_user.name,
      'role', v_user.role,
      'province', v_user.province
    )
  );
END;
$$;

-- 2. Al listar staff, mostrar PIN real solo si es el propio usuario o aún no ha entrado (has_logged_in = false).
--    Una vez ha entrado la primera vez, devolver '******' (pin_masked = true).
CREATE OR REPLACE FUNCTION public.admin_list_staff(p_admin_pin TEXT)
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

  IF v_user.role = 'gestor' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'No tienes permiso para gestionar usuarios');
  END IF;

  IF v_user.role = 'superadmin' THEN
    SELECT COALESCE(jsonb_agg(row_json), '[]'::JSONB)
    INTO v_list
    FROM (
      SELECT jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'pin', CASE WHEN s.id = v_user.id OR NOT s.has_logged_in THEN s.pin ELSE '******' END,
        'pin_masked', (s.id <> v_user.id AND s.has_logged_in),
        'has_logged_in', s.has_logged_in,
        'role', s.role,
        'province', s.province,
        'created_at', s.created_at
      ) AS row_json
      FROM public.staff_users s
      ORDER BY
        CASE s.role WHEN 'superadmin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
        s.province ASC,
        s.name ASC
    ) sub;
  ELSE
    SELECT COALESCE(jsonb_agg(row_json), '[]'::JSONB)
    INTO v_list
    FROM (
      SELECT jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'pin', CASE WHEN s.id = v_user.id OR NOT s.has_logged_in THEN s.pin ELSE '******' END,
        'pin_masked', (s.id <> v_user.id AND s.has_logged_in),
        'has_logged_in', s.has_logged_in,
        'role', s.role,
        'province', s.province,
        'created_at', s.created_at
      ) AS row_json
      FROM public.staff_users s
      WHERE (s.role = 'gestor' AND s.province = v_user.province)
         OR s.id = v_user.id
      ORDER BY
        CASE s.role WHEN 'admin' THEN 0 ELSE 1 END,
        s.name ASC
    ) sub;
  END IF;

  RETURN jsonb_build_object('ok', true, 'staff', v_list);
END;
$$;

-- 3. Si un Admin/SuperAdmin cambia el PIN de otro usuario, vuelve a quedar visible hasta su primer acceso con ese nuevo PIN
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
    IF length(v_clean_new) < 4 OR length(v_clean_new) > 12 THEN
      RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nuevo PIN debe tener entre 4 y 12 caracteres');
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

GRANT EXECUTE ON FUNCTION public.admin_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_staff(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_staff_pin(TEXT, BIGINT, TEXT) TO anon, authenticated;
