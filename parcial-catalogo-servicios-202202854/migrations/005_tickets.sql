-- Migración 005: Tickets, bitácora, comentarios, adjuntos, transferencias

BEGIN;

DO $$ BEGIN
  CREATE TYPE tipo_ticket_enum AS ENUM (
    'solicitud_acceso', 'evento', 'incidente',
    'solicitud_cambio', 'requisicion_servicio', 'problema',
    'nuevo_servicio'          -- subtipo de requisicion_servicio (decisión del proyecto)
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_ticket_enum AS ENUM (
    'nuevo', 'en_cola', 'asignado', 'en_progreso', 'en_espera',
    'resuelto', 'cerrado', 'cancelado', 'reabierto'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE prioridad_ticket_enum AS ENUM (
    'baja', 'media', 'alta', 'critica'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE impacto_ticket_enum AS ENUM (
    'individual', 'grupal', 'organizacional'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE urgencia_ticket_enum AS ENUM (
    'baja', 'media', 'alta'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE canal_ticket_enum AS ENUM (
    'portal', 'telefono', 'correo', 'presencial', 'monitoreo', 'api'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS ticket (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,       -- p. ej. "TK-2026-00001"
  titulo VARCHAR(255) NOT NULL,
  descripcion TEXT NOT NULL,
  tipo tipo_ticket_enum NOT NULL,
  proceso proceso_ticket_enum NOT NULL,
  estado estado_ticket_enum NOT NULL DEFAULT 'nuevo',
  prioridad prioridad_ticket_enum NOT NULL DEFAULT 'media',
  impacto impacto_ticket_enum,
  urgencia urgencia_ticket_enum,
  canal canal_ticket_enum NOT NULL DEFAULT 'portal',

  solicitante_id INT NOT NULL REFERENCES usuario(id),
  creador_id     INT NOT NULL REFERENCES usuario(id),
  servicio_n1_id INT REFERENCES servicio_n1(id),   -- derivado del N2 si aplica
  servicio_n2_id INT REFERENCES servicio_n2(id),
  cola_id        INT REFERENCES cola(id),
  responsable_id INT REFERENCES usuario(id),

  motivo_sin_ci TEXT,                       -- obligatorio si no hay ticket_ci activo

  fecha_resolucion TIMESTAMP,
  fecha_cierre     TIMESTAMP,
  fecha_reabierto  TIMESTAMP,
  intentos_reabierto INT NOT NULL DEFAULT 0 CHECK (intentos_reabierto >= 0),

  -- N2 implica N1 coherente
  CONSTRAINT ticket_n2_requiere_n1 CHECK (servicio_n2_id IS NULL OR servicio_n1_id IS NOT NULL),
  -- cierre solo si hubo resolución
  CONSTRAINT ticket_cierre_requiere_resolucion
    CHECK (fecha_cierre IS NULL OR fecha_resolucion IS NOT NULL),

  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ticket_estado    ON ticket(estado);
CREATE INDEX IF NOT EXISTS idx_ticket_cola      ON ticket(cola_id);
CREATE INDEX IF NOT EXISTS idx_ticket_proceso   ON ticket(proceso);
CREATE INDEX IF NOT EXISTS idx_ticket_responsable ON ticket(responsable_id);
CREATE INDEX IF NOT EXISTS idx_ticket_solicitante ON ticket(solicitante_id);
CREATE INDEX IF NOT EXISTS idx_ticket_creado    ON ticket(created_at);

-- Trigger DEFERRABLE: valida motivo_sin_ci al COMMIT (permite insertar ticket_ci en la misma tx)
CREATE OR REPLACE FUNCTION fn_check_ticket_motivo_sin_ci()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.motivo_sin_ci IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM ticket_ci
       WHERE ticket_id = NEW.id AND estado = 'activo'
     ) THEN
    RAISE EXCEPTION
      'Ticket % sin CI activo y sin motivo_sin_ci (obligatorio cuando no hay CIs)', NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  CREATE CONSTRAINT TRIGGER trg_ticket_motivo_sin_ci
    AFTER INSERT OR UPDATE OF motivo_sin_ci ON ticket
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION fn_check_ticket_motivo_sin_ci();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Bitácora: solo INSERT (historial no borrable)
CREATE TABLE IF NOT EXISTS ticket_bitacora (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  actor_id INT REFERENCES usuario(id),
  tipo_accion VARCHAR(50) NOT NULL,          -- creacion, clasificacion, asignacion, transferencia, escalamiento, resolucion, cierre, reapertura, ...
  campo VARCHAR(100),
  valor_anterior TEXT,
  valor_nuevo TEXT,
  observacion TEXT,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bitacora_ticket ON ticket_bitacora(ticket_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_actor  ON ticket_bitacora(actor_id);

CREATE OR REPLACE FUNCTION fn_bitacora_no_borrable()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ticket_bitacora es append-only: % no permitido', TG_OP;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  CREATE TRIGGER trg_bitacora_no_update
    BEFORE UPDATE ON ticket_bitacora
    FOR EACH ROW EXECUTE FUNCTION fn_bitacora_no_borrable();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_bitacora_no_delete
    BEFORE DELETE ON ticket_bitacora
    FOR EACH ROW EXECUTE FUNCTION fn_bitacora_no_borrable();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Comentarios: visibles al solicitante vs notas internas
CREATE TABLE IF NOT EXISTS ticket_comentario (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  autor_id INT NOT NULL REFERENCES usuario(id),
  contenido TEXT NOT NULL,
  es_interno BOOLEAN NOT NULL DEFAULT false,
  visible_solicitante BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  CONSTRAINT comentario_interno_no_visible
    CHECK (NOT es_interno OR NOT visible_solicitante)
);
CREATE INDEX IF NOT EXISTS idx_comentario_ticket ON ticket_comentario(ticket_id);

-- Adjuntos: metadatos, hash para deduplicación, validaciones en app
CREATE TABLE IF NOT EXISTS ticket_adjunto (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  nombre_original VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  tamano_bytes BIGINT NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 10 * 1024 * 1024),
  hash_sha256 CHAR(64) NOT NULL,
  ruta_almacenamiento TEXT NOT NULL,
  subido_por_id INT NOT NULL REFERENCES usuario(id),
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_adjunto_ticket ON ticket_adjunto(ticket_id);
CREATE INDEX IF NOT EXISTS idx_adjunto_hash   ON ticket_adjunto(hash_sha256);

-- Transferencias con motivo y trazabilidad (para P08)
CREATE TABLE IF NOT EXISTS ticket_transferencia (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  de_cola_id INT REFERENCES cola(id),
  a_cola_id  INT NOT NULL REFERENCES cola(id),
  de_responsable_id INT REFERENCES usuario(id),
  a_responsable_id  INT REFERENCES usuario(id),
  motivo TEXT NOT NULL,
  actor_id INT NOT NULL REFERENCES usuario(id),
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_transferencia_ticket ON ticket_transferencia(ticket_id);

COMMIT;