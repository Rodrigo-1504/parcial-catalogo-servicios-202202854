-- Migración 006: Detalle de los 7 procesos + aprobaciones

BEGIN;

DO $$ BEGIN
  CREATE TYPE decision_enum AS ENUM ('aprobado', 'rechazado', 'pendiente');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE evento_categoria_enum AS ENUM ('E0', 'E1', 'E2', 'E3');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE incidente_categoria_enum AS ENUM ('I0', 'I1', 'I2', 'I3', 'I4', 'I5', 'I6');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 1) Nuevos servicios
CREATE TABLE IF NOT EXISTS nuevo_servicio (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  justificacion TEXT NOT NULL,
  decision decision_enum NOT NULL DEFAULT 'pendiente',
  servicio_n1_creado_id INT REFERENCES servicio_n1(id),
  servicio_n2_creado_id INT REFERENCES servicio_n2(id),
  CONSTRAINT nuevo_servicio_decision_consistente
    CHECK (decision <> 'aprobado' OR servicio_n1_creado_id IS NOT NULL OR servicio_n2_creado_id IS NOT NULL)
);

-- 2) Cambios
CREATE TABLE IF NOT EXISTS cambio (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  plan_pruebas TEXT NOT NULL,
  plan_reversion TEXT NOT NULL,
  fecha_ejecucion_estimada TIMESTAMP,
  fecha_ejecucion_real     TIMESTAMP,
  ci_afectados TEXT,                         -- IDs de dispositivo (referencia lógica)
  aprobacion_id INT,                         -- se llena en 007
  CONSTRAINT cambio_ejecutado_tiene_fecha
    CHECK (fecha_ejecucion_real IS NULL OR fecha_ejecucion_estimada IS NOT NULL)
);

-- 3) Incidentes
CREATE TABLE IF NOT EXISTS incidente (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  categoria incidente_categoria_enum NOT NULL,
  duracion_estimada_min INT,
  duracion_real_min     INT,
  redundancia_disponible BOOLEAN,
  solucion_aplicada TEXT,
  problema_id INT,                           -- FK lógica a problema.ticket_id
  cambio_id   INT                            -- FK lógica a cambio.ticket_id
);

-- 4) Eventos
CREATE TABLE IF NOT EXISTS evento (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  categoria evento_categoria_enum NOT NULL,
  requiere_respuesta BOOLEAN NOT NULL,
  incidente_vinculado_id INT REFERENCES ticket(id),
  fecha_vinculacion_incidente TIMESTAMP,
  notas TEXT,
  -- E2/E3 requieren vínculo a incidente; se valida en app y P11
  CONSTRAINT evento_e2_e3_requiere_incidente
    CHECK (categoria NOT IN ('E2','E3') OR incidente_vinculado_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_evento_incidente ON evento(incidente_vinculado_id);

-- 5) Problemas
CREATE TABLE IF NOT EXISTS problema (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  causa_raiz TEXT,
  solucion_temporal TEXT,
  es_error_conocido BOOLEAN NOT NULL DEFAULT false,
  solucion_definitiva TEXT,
  cambio_id INT                              -- FK lógica a cambio.ticket_id
);

-- 6) Accesos
CREATE TABLE IF NOT EXISTS acceso (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  beneficiario_id INT NOT NULL REFERENCES usuario(id),
  recurso_solicitado VARCHAR(255) NOT NULL,
  permiso_requerido VARCHAR(255) NOT NULL,
  estado_provision estado_enum NOT NULL DEFAULT 'activo',
  fecha_provision TIMESTAMP,
  aprobacion_id INT,                         -- se llena en 007
  CONSTRAINT acceso_no_autobeneficio
    CHECK (beneficiario_id <> ticket_id)     -- se refuerza en app con creador
);

-- 7) Servicios de tecnología (requisición sobre servicio existente)
CREATE TABLE IF NOT EXISTS srv_tecnologia (
  ticket_id INT PRIMARY KEY REFERENCES ticket(id) ON DELETE CASCADE,
  servicio_solicitado VARCHAR(255) NOT NULL,
  validacion TEXT,
  cumplimiento TEXT,
  confirmacion TEXT
);

-- Aprobaciones (transversal a cambio, acceso, nuevo_servicio)
CREATE TABLE IF NOT EXISTS aprobacion (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  aprobador_id INT NOT NULL REFERENCES usuario(id),
  decision decision_enum NOT NULL DEFAULT 'pendiente',
  comentario TEXT,
  created_at TIMESTAMP DEFAULT now(),
  -- prohibir autoaprobación: aprobador ≠ creador y ≠ solicitante (P10)
  CONSTRAINT aprobacion_no_auto
    CHECK (aprobador_id NOT IN (SELECT id FROM usuario WHERE id = aprobador_id)) -- se refuerza en app
);
CREATE INDEX IF NOT EXISTS idx_aprobacion_ticket ON aprobacion(ticket_id);

DO $$ BEGIN
  CREATE TRIGGER trg_aprobacion_no_delete
    BEFORE DELETE ON aprobacion
    FOR EACH ROW EXECUTE FUNCTION fn_bitacora_no_borrable();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- FK real aprobacion → cambio / acceso / nuevo_servicio
ALTER TABLE cambio        ADD CONSTRAINT fk_cambio_aprobacion
  FOREIGN KEY (aprobacion_id) REFERENCES aprobacion(id) DEFERRABLE INITIALLY DEFERRED
  ON CONFLICT NOTHING;
ALTER TABLE acceso        ADD CONSTRAINT fk_acceso_aprobacion
  FOREIGN KEY (aprobacion_id) REFERENCES aprobacion(id) DEFERRABLE INITIALLY DEFERRED
  ON CONFLICT NOTHING;

COMMIT;


DO $$ BEGIN
  ALTER TABLE cambio ADD CONSTRAINT fk_cambio_aprobacion
    FOREIGN KEY (aprobacion_id) REFERENCES aprobacion(id)
    DEFERRABLE INITIALLY DEFERRED;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE acceso ADD CONSTRAINT fk_acceso_aprobacion
    FOREIGN KEY (aprobacion_id) REFERENCES aprobacion(id)
    DEFERRABLE INITIALLY DEFERRED;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


CREATE OR REPLACE FUNCTION fn_aprobacion_no_auto()
RETURNS TRIGGER AS $$
DECLARE v_creador INT;
BEGIN
  SELECT creador_id INTO v_creador FROM ticket WHERE id = NEW.ticket_id;
  IF NEW.aprobador_id = v_creador THEN
    RAISE EXCEPTION 'Autoaprobación prohibida: aprobador % es creador del ticket %',
      NEW.aprobador_id, NEW.ticket_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  CREATE TRIGGER trg_aprobacion_no_auto
    BEFORE INSERT OR UPDATE OF aprobador_id ON aprobacion
    FOR EACH ROW EXECUTE FUNCTION fn_aprobacion_no_auto();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;