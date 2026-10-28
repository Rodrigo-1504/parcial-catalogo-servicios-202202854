-- ============================================================
-- Migración 008: Bitácora inmutable + triggers (no UPDATE/DELETE, anti-ciclos, updated_at)
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS ticket_bitacora (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE RESTRICT,
  actor_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  fecha TIMESTAMP NOT NULL DEFAULT now(),
  accion VARCHAR(50) NOT NULL,
  campo VARCHAR(100),
  valor_anterior TEXT,
  valor_nuevo TEXT,
  motivo TEXT,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bitacora_ticket ON ticket_bitacora(ticket_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_actor  ON ticket_bitacora(actor_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_fecha  ON ticket_bitacora(fecha);

-- Trigger: bitácora inmutable
CREATE OR REPLACE FUNCTION fn_prevent_bitacora_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora es inmutable: no se permite % sobre ticket_bitacora', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bitacora_no_update ON ticket_bitacora;
CREATE TRIGGER trg_bitacora_no_update
BEFORE UPDATE ON ticket_bitacora
FOR EACH ROW EXECUTE FUNCTION fn_prevent_bitacora_modification();

DROP TRIGGER IF EXISTS trg_bitacora_no_delete ON ticket_bitacora;
CREATE TRIGGER trg_bitacora_no_delete
BEFORE DELETE ON ticket_bitacora
FOR EACH ROW EXECUTE FUNCTION fn_prevent_bitacora_modification();

-- Trigger: sin ciclos en cmdb_clasificacion
CREATE OR REPLACE FUNCTION fn_prevent_clasificacion_cycle()
RETURNS TRIGGER AS $$
DECLARE
  current_id INT;
  visited INT[] := ARRAY[]::INT[];
BEGIN
  IF NEW.padre_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.padre_id = NEW.id THEN
    RAISE EXCEPTION 'Ciclo detectado: un nodo no puede ser su propio padre';
  END IF;
  current_id := NEW.padre_id;
  WHILE current_id IS NOT NULL LOOP
    IF current_id = NEW.id THEN
      RAISE EXCEPTION 'Ciclo detectado en cmdb_clasificacion (nodo %)', NEW.id;
    END IF;
    IF current_id = ANY(visited) THEN
      RAISE EXCEPTION 'Ciclo preexistente detectado en cmdb_clasificacion';
    END IF;
    visited := array_append(visited, current_id);
    SELECT padre_id INTO current_id FROM cmdb_clasificacion WHERE id = current_id;
    EXIT WHEN NOT FOUND;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cmdb_clasif_no_cycle ON cmdb_clasificacion;
CREATE TRIGGER trg_cmdb_clasif_no_cycle
BEFORE INSERT OR UPDATE OF padre_id ON cmdb_clasificacion
FOR EACH ROW EXECUTE FUNCTION fn_prevent_clasificacion_cycle();

-- Trigger: updated_at automático
CREATE OR REPLACE FUNCTION fn_update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cmdb_ci_updated ON cmdb_ci;
CREATE TRIGGER trg_cmdb_ci_updated
BEFORE UPDATE ON cmdb_ci
FOR EACH ROW EXECUTE FUNCTION fn_update_timestamp();

CREATE OR REPLACE FUNCTION fn_ticket_updated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.fecha_actualizacion = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ticket_updated ON ticket;
CREATE TRIGGER trg_ticket_updated
BEFORE UPDATE ON ticket
FOR EACH ROW EXECUTE FUNCTION fn_ticket_updated();

COMMIT;