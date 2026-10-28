-- Migración 008: Relaciones técnicas, servicios↔CI, ticket↔CI e historial CI

BEGIN;

DO $$ BEGIN
  CREATE TYPE tipo_relacion_ci_enum AS ENUM (
    'depende_de', 'conectado_a', 'alojado_en', 'usa', 'contiene'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE tipo_ticket_ci_enum AS ENUM ('afectado', 'impactado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS relacion_ci (
  id SERIAL PRIMARY KEY,
  origen_id  INT NOT NULL REFERENCES dispositivo(id),
  destino_id INT NOT NULL REFERENCES dispositivo(id),
  tipo_relacion tipo_relacion_ci_enum NOT NULL,
  creado_por_id INT REFERENCES usuario(id),
  estado estado_enum NOT NULL DEFAULT 'activo',
  notas TEXT,
  created_at TIMESTAMP DEFAULT now(),
  CONSTRAINT relacion_no_autoref CHECK (origen_id <> destino_id)
);
CREATE INDEX IF NOT EXISTS idx_relacion_origen  ON relacion_ci(origen_id);
CREATE INDEX IF NOT EXISTS idx_relacion_destino ON relacion_ci(destino_id);

CREATE TABLE IF NOT EXISTS servicio_ci (
  id SERIAL PRIMARY KEY,
  servicio_n2_id INT NOT NULL REFERENCES servicio_n2(id) ON DELETE CASCADE,
  ci_id INT NOT NULL REFERENCES dispositivo(id) ON DELETE CASCADE,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (servicio_n2_id, ci_id)
);
CREATE INDEX IF NOT EXISTS idx_servicio_ci_servicio ON servicio_ci(servicio_n2_id);
CREATE INDEX IF NOT EXISTS idx_servicio_ci_ci       ON servicio_ci(ci_id);

CREATE TABLE IF NOT EXISTS ticket_ci (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  ci_id INT NOT NULL REFERENCES dispositivo(id),
  tipo tipo_ticket_ci_enum NOT NULL DEFAULT 'afectado',
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (ticket_id, ci_id, tipo)
);
CREATE INDEX IF NOT EXISTS idx_ticket_ci_ticket ON ticket_ci(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_ci_ci     ON ticket_ci(ci_id);

-- Historial CI: solo INSERT
CREATE TABLE IF NOT EXISTS historial_ci (
  id SERIAL PRIMARY KEY,
  ci_id INT NOT NULL REFERENCES dispositivo(id) ON DELETE CASCADE,
  actor_id INT REFERENCES usuario(id),
  campo VARCHAR(100) NOT NULL,
  valor_anterior TEXT,
  valor_nuevo TEXT,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_historial_ci_ci ON historial_ci(ci_id);

DO $$ BEGIN
  CREATE TRIGGER trg_historial_ci_no_update
    BEFORE UPDATE ON historial_ci
    FOR EACH ROW EXECUTE FUNCTION fn_bitacora_no_borrable();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_historial_ci_no_delete
    BEFORE DELETE ON historial_ci
    FOR EACH ROW EXECUTE FUNCTION fn_bitacora_no_borrable();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;