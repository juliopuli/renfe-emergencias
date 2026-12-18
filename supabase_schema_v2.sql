-- =====================================================================
-- Migración v2: Roles (Gestor / Admin / SuperAdmin) y Provincias de Andalucía
-- =====================================================================

-- 1. Tabla de usuarios de gestión (Gestor, Admin, SuperAdmin)
CREATE TABLE IF NOT EXISTS public.staff_users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  pin TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('gestor', 'admin', 'superadmin')),
  province TEXT NOT NULL DEFAULT 'Todas',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_users ENABLE ROW LEVEL SECURITY;

-- Migrar el PIN de administrador actual como primer SuperAdmin
INSERT INTO public.staff_users (name, pin, role, province)
SELECT
  'SuperAdmin Principal',
  COALESCE((SELECT value FROM public.app_settings WHERE key = 'admin_pin'), '123456'),
  'superadmin',
  'Todas'
WHERE NOT EXISTS (SELECT 1 FROM public.staff_users WHERE role = 'superadmin');

-- 2. Añadir provincia a las intervenciones
ALTER TABLE public.interventions
  ADD COLUMN IF NOT EXISTS province TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_interventions_province ON public.interventions(province);
CREATE INDEX IF NOT EXISTS idx_staff_users_pin ON public.staff_users(pin);

-- 3. Funciones internas de autorización y generación de PIN de staff
CREATE OR REPLACE FUNCTION public._get_staff_by_pin(p_pin TEXT)
RETURNS public.staff_users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
BEGIN
  SELECT * INTO v_user
  FROM public.staff_users
  WHERE pin = trim(COALESCE(p_pin, ''));
  RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public._generate_unique_staff_pin()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin TEXT;
  v_attempt INT;
BEGIN
  FOR v_attempt IN 1..80 LOOP
    v_pin := (floor(random() * 900000 + 100000)::INT)::TEXT;
    IF NOT EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_pin) THEN
      RETURN v_pin;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'No se pudo generar un PIN de usuario único';
END;
$$;

REVOKE ALL ON FUNCTION public._get_staff_by_pin(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._generate_unique_staff_pin() FROM PUBLIC, anon, authenticated;

-- 4. Login de gestión (devuelve rol y provincia del usuario)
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

-- 5. Cambiar el propio PIN (Gestor, Admin o SuperAdmin)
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
  IF length(v_clean_new) < 4 OR length(v_clean_new) > 12 THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nuevo PIN debe tener entre 4 y 12 caracteres');
  END IF;

  IF EXISTS (SELECT 1 FROM public.staff_users WHERE pin = v_clean_new AND id <> v_user.id) THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Ese PIN ya está en uso por otro usuario');
  END IF;

  UPDATE public.staff_users SET pin = v_clean_new WHERE id = v_user.id;
  RETURN jsonb_build_object('ok', true, 'new_pin', v_clean_new);
END;
$$;

-- 6. Listar usuarios de gestión (SuperAdmin ve todos; Admin ve los de su provincia)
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
        'pin', s.pin,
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
    -- Admin provincial: ve gestores de su misma provincia (y a sí mismo)
    SELECT COALESCE(jsonb_agg(row_json), '[]'::JSONB)
    INTO v_list
    FROM (
      SELECT jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'pin', s.pin,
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

-- 7. Dar de alta Gestor / Admin / SuperAdmin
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
    -- SuperAdmin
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
    IF length(v_pin) < 4 OR length(v_pin) > 12 THEN
      RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El PIN debe tener entre 4 y 12 caracteres');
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

-- 8. Eliminar usuario de gestión
CREATE OR REPLACE FUNCTION public.admin_delete_staff(p_admin_pin TEXT, p_staff_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_target public.staff_users%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF v_user.role = 'gestor' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'No tienes permiso');
  END IF;

  IF v_user.id = p_staff_id THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'No puedes eliminar tu propio usuario');
  END IF;

  SELECT * INTO v_target FROM public.staff_users WHERE id = p_staff_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Usuario no encontrado');
  END IF;

  IF v_user.role = 'admin' AND (v_target.role <> 'gestor' OR v_target.province <> v_user.province) THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'error', 'Solo puedes eliminar gestores de tu provincia');
  END IF;

  DELETE FROM public.staff_users WHERE id = p_staff_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 9. Actualizar RPCs de intervenciones para soportar roles y filtro por provincia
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

-- Sobrecarga con p_province opcional
DROP FUNCTION IF EXISTS public.admin_create_intervention(TEXT, TEXT, TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.admin_create_intervention(
  p_admin_pin TEXT,
  p_title TEXT,
  p_train_number TEXT DEFAULT '',
  p_location TEXT DEFAULT '',
  p_notes TEXT DEFAULT '',
  p_province TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.staff_users%ROWTYPE;
  v_pin TEXT;
  v_prov TEXT;
  v_int public.interventions%ROWTYPE;
BEGIN
  v_user := public._get_staff_by_pin(p_admin_pin);
  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF trim(COALESCE(p_title, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El lugar de intervención es obligatorio');
  END IF;

  IF v_user.role = 'superadmin' THEN
    v_prov := trim(COALESCE(p_province, ''));
  ELSE
    v_prov := v_user.province;
  END IF;

  v_pin := public._generate_unique_pin();

  INSERT INTO public.interventions (pin, title, train_number, location, province, notes, status)
  VALUES (
    v_pin,
    trim(p_title),
    trim(COALESCE(p_train_number, '')),
    trim(COALESCE(p_location, '')),
    v_prov,
    trim(COALESCE(p_notes, '')),
    'active'
  )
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
      'status', v_int.status,
      'created_at', v_int.created_at,
      'closed_at', v_int.closed_at,
      'stats', public._intervention_stats(v_int.id)
    ),
    'distributions', v_dists
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_intervention_status(p_admin_pin TEXT, p_id BIGINT, p_status TEXT)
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
      closed_at = CASE WHEN v_new_status = 'closed' THEN now() ELSE NULL END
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

-- 10. Permisos de ejecución para anon/authenticated
GRANT EXECUTE ON FUNCTION public.admin_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_own_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_staff(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_staff(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_staff(TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_interventions(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_intervention(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_intervention_detail(TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_intervention_status(TEXT, BIGINT, TEXT) TO anon, authenticated;
