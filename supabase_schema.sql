-- =====================================================================
-- Asistencia en Vía (Renfe Emergencias) — Esquema Supabase PostgreSQL
-- Seguro para frontend público en GitHub Pages (RLS + RPC SECURITY DEFINER)
-- =====================================================================

-- 1. Tablas
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT INTO public.app_settings (key, value)
VALUES ('admin_pin', '123456')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.interventions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pin TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  train_number TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.distributions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_uuid TEXT UNIQUE NOT NULL,
  intervention_id BIGINT NOT NULL REFERENCES public.interventions(id) ON DELETE CASCADE,
  operator_label TEXT NOT NULL DEFAULT '',
  person_type TEXT NOT NULL CHECK (person_type IN ('hombre', 'mujer', 'nino', 'nina')),
  agua SMALLINT NOT NULL DEFAULT 0,
  barrita SMALLINT NOT NULL DEFAULT 0,
  manta SMALLINT NOT NULL DEFAULT 0,
  toallitas SMALLINT NOT NULL DEFAULT 0,
  manta_sirius SMALLINT NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interventions_pin ON public.interventions(pin);
CREATE INDEX IF NOT EXISTS idx_distributions_intervention ON public.distributions(intervention_id);

-- 2. Activar Row Level Security (bloquea acceso directo a tablas desde anon)
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distributions ENABLE ROW LEVEL SECURITY;

-- 3. Funciones internas (no expuestas a anon)
CREATE OR REPLACE FUNCTION public._check_admin_pin(p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expected TEXT;
BEGIN
  SELECT value INTO v_expected FROM public.app_settings WHERE key = 'admin_pin';
  RETURN v_expected IS NOT NULL AND trim(COALESCE(p_pin, '')) = v_expected;
END;
$$;

CREATE OR REPLACE FUNCTION public._generate_unique_pin()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin TEXT;
  v_attempt INT;
BEGIN
  FOR v_attempt IN 1..60 LOOP
    v_pin := (floor(random() * 9000 + 1000)::INT)::TEXT;
    IF NOT EXISTS (SELECT 1 FROM public.interventions WHERE pin = v_pin) THEN
      RETURN v_pin;
    END IF;
  END LOOP;
  FOR v_attempt IN 1..60 LOOP
    v_pin := (floor(random() * 900000 + 100000)::INT)::TEXT;
    IF NOT EXISTS (SELECT 1 FROM public.interventions WHERE pin = v_pin) THEN
      RETURN v_pin;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'No se pudo generar un PIN único';
END;
$$;

CREATE OR REPLACE FUNCTION public._intervention_stats(p_int_id BIGINT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total_personas', COUNT(*),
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
  FROM public.distributions
  WHERE intervention_id = p_int_id;
$$;

REVOKE ALL ON FUNCTION public._check_admin_pin(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._generate_unique_pin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._intervention_stats(BIGINT) FROM PUBLIC, anon, authenticated;

-- 4. RPCs para Operadores
CREATE OR REPLACE FUNCTION public.operator_join(p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_int public.interventions%ROWTYPE;
BEGIN
  SELECT * INTO v_int FROM public.interventions WHERE pin = trim(COALESCE(p_pin, ''));
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'PIN incorrecto. Comprueba el código con el gestor.');
  END IF;
  IF v_int.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'status', 409, 'error', 'Esta intervención ya está cerrada.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'intervention', jsonb_build_object(
      'id', v_int.id,
      'pin', v_int.pin,
      'title', v_int.title,
      'train_number', v_int.train_number,
      'location', v_int.location,
      'status', v_int.status,
      'created_at', v_int.created_at
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_distributions_batch(p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_int public.interventions%ROWTYPE;
  v_person TEXT;
  v_prod JSONB;
  v_agua SMALLINT;
  v_barrita SMALLINT;
  v_manta SMALLINT;
  v_toallitas SMALLINT;
  v_sirius SMALLINT;
  v_uuid TEXT;
  v_synced JSONB := '[]'::JSONB;
  v_failed JSONB := '[]'::JSONB;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RETURN jsonb_build_object('synced', v_synced, 'failed', v_failed);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_uuid := COALESCE(NULLIF(trim(v_item->>'client_uuid'), ''), gen_random_uuid()::TEXT);
    SELECT * INTO v_int FROM public.interventions WHERE pin = trim(COALESCE(v_item->>'pin', ''));

    IF NOT FOUND THEN
      v_failed := v_failed || jsonb_build_array(jsonb_build_object('client_uuid', v_uuid, 'error', 'PIN no encontrado', 'status', 404));
      CONTINUE;
    END IF;

    IF v_int.status <> 'active' AND COALESCE((v_item->>'allow_closed_sync')::BOOLEAN, false) = false THEN
      v_failed := v_failed || jsonb_build_array(jsonb_build_object('client_uuid', v_uuid, 'error', 'Esta intervención ya está cerrada', 'status', 409));
      CONTINUE;
    END IF;

    v_person := lower(trim(COALESCE(v_item->>'person_type', '')));
    IF v_person NOT IN ('hombre', 'mujer', 'nino', 'nina') THEN
      v_failed := v_failed || jsonb_build_array(jsonb_build_object('client_uuid', v_uuid, 'error', 'Tipo de persona no válido', 'status', 400));
      CONTINUE;
    END IF;

    v_prod := COALESCE(v_item->'products', '{}'::JSONB);
    v_agua := CASE WHEN COALESCE((v_prod->>'agua')::BOOLEAN, false) THEN 1 ELSE 0 END;
    v_barrita := CASE WHEN COALESCE((v_prod->>'barrita')::BOOLEAN, false) THEN 1 ELSE 0 END;
    v_manta := CASE WHEN COALESCE((v_prod->>'manta')::BOOLEAN, false) THEN 1 ELSE 0 END;
    v_toallitas := CASE WHEN COALESCE((v_prod->>'toallitas')::BOOLEAN, false) THEN 1 ELSE 0 END;
    v_sirius := CASE WHEN COALESCE((v_prod->>'manta_sirius')::BOOLEAN, false) THEN 1 ELSE 0 END;

    IF (v_agua + v_barrita + v_manta + v_toallitas + v_sirius) = 0 THEN
      v_failed := v_failed || jsonb_build_array(jsonb_build_object('client_uuid', v_uuid, 'error', 'Debes seleccionar al menos un producto', 'status', 400));
      CONTINUE;
    END IF;

    INSERT INTO public.distributions (
      client_uuid, intervention_id, operator_label, person_type,
      agua, barrita, manta, toallitas, manta_sirius, recorded_at, synced_at
    ) VALUES (
      v_uuid,
      v_int.id,
      left(trim(COALESCE(v_item->>'operator_label', '')), 60),
      v_person,
      v_agua, v_barrita, v_manta, v_toallitas, v_sirius,
      COALESCE((v_item->>'recorded_at')::TIMESTAMPTZ, now()),
      now()
    )
    ON CONFLICT (client_uuid) DO NOTHING;

    v_synced := v_synced || to_jsonb(v_uuid);
  END LOOP;

  RETURN jsonb_build_object('synced', v_synced, 'failed', v_failed);
END;
$$;

-- 5. RPCs para Gestor / Administrador
CREATE OR REPLACE FUNCTION public.admin_login(p_admin_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public._check_admin_pin(p_admin_pin) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'PIN de gestor incorrecto');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_interventions(p_admin_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_list JSONB;
BEGIN
  IF NOT public._check_admin_pin(p_admin_pin) THEN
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
      'notes', i.notes,
      'status', i.status,
      'created_at', i.created_at,
      'closed_at', i.closed_at,
      'stats', public._intervention_stats(i.id)
    ) AS row_json
    FROM public.interventions i
    ORDER BY (CASE WHEN i.status = 'active' THEN 0 ELSE 1 END), i.created_at DESC
  ) sub;

  RETURN jsonb_build_object('ok', true, 'interventions', v_list);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_intervention(
  p_admin_pin TEXT,
  p_title TEXT,
  p_train_number TEXT DEFAULT '',
  p_location TEXT DEFAULT '',
  p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin TEXT;
  v_int public.interventions%ROWTYPE;
BEGIN
  IF NOT public._check_admin_pin(p_admin_pin) THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  IF trim(COALESCE(p_title, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'El nombre o descripción de la intervención es obligatorio');
  END IF;

  v_pin := public._generate_unique_pin();

  INSERT INTO public.interventions (pin, title, train_number, location, notes, status)
  VALUES (
    v_pin,
    trim(p_title),
    trim(COALESCE(p_train_number, '')),
    trim(COALESCE(p_location, '')),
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
  v_int public.interventions%ROWTYPE;
  v_dists JSONB;
BEGIN
  IF NOT public._check_admin_pin(p_admin_pin) THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  SELECT * INTO v_int FROM public.interventions WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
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
  v_new_status TEXT;
  v_int public.interventions%ROWTYPE;
BEGIN
  IF NOT public._check_admin_pin(p_admin_pin) THEN
    RETURN jsonb_build_object('ok', false, 'status', 401, 'error', 'No autorizado');
  END IF;

  v_new_status := CASE WHEN p_status = 'closed' THEN 'closed' ELSE 'active' END;

  UPDATE public.interventions
  SET status = v_new_status,
      closed_at = CASE WHEN v_new_status = 'closed' THEN now() ELSE NULL END
  WHERE id = p_id
  RETURNING * INTO v_int;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'Intervención no encontrada');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'intervention', jsonb_build_object(
      'id', v_int.id,
      'pin', v_int.pin,
      'title', v_int.title,
      'train_number', v_int.train_number,
      'location', v_int.location,
      'notes', v_int.notes,
      'status', v_int.status,
      'created_at', v_int.created_at,
      'closed_at', v_int.closed_at,
      'stats', public._intervention_stats(v_int.id)
    )
  );
END;
$$;

-- 6. Permisos de ejecución para la clave pública (anon)
GRANT EXECUTE ON FUNCTION public.operator_join(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_distributions_batch(JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_interventions(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_intervention(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_intervention_detail(TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_intervention_status(TEXT, BIGINT, TEXT) TO anon, authenticated;
