-- Migración 013: motor de flujos — validaciones declarativas, aprobaciones y vínculos
BEGIN;

-- 1) Extender ticket_transicion con validaciones declarativas
ALTER TABLE ticket_transicion
  ADD COLUMN IF NOT EXISTS validaciones JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS requiere_aprobacion BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS descripcion TEXT;

-- 2) Detalle por proceso en el propio ticket (JSONB, validado por el motor)
ALTER TABLE ticket
  ADD COLUMN IF NOT EXISTS detalle JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3) Registro de aprobaciones (append-only por política)
CREATE TABLE IF NOT EXISTS ticket_aprobacion (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE RESTRICT,
  aprobador_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('aprobado','rechazado')),
  comentario TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (ticket_id, aprobador_id)
);
CREATE INDEX IF NOT EXISTS idx_ticket_aprobacion_ticket ON ticket_aprobacion(ticket_id);

-- 4) Autoaprobación prohibida (aplica a cualquier proceso con aprobación)
CREATE OR REPLACE FUNCTION fn_prevent_autoaprobacion()
RETURNS TRIGGER AS $$
DECLARE v_creador INT; v_solicitante INT;
BEGIN
  SELECT creador_id, solicitante_id INTO v_creador, v_solicitante
    FROM ticket WHERE id = NEW.ticket_id;
  IF NEW.aprobador_id = v_creador OR NEW.aprobador_id = v_solicitante THEN
    RAISE EXCEPTION 'Autoaprobación prohibida (aprobador=creador/solicitante) en ticket %',
      NEW.ticket_id USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_autoaprobacion ON ticket_aprobacion;
CREATE TRIGGER trg_prevent_autoaprobacion
BEFORE INSERT ON ticket_aprobacion
FOR EACH ROW EXECUTE FUNCTION fn_prevent_autoaprobacion();

-- 5) Extender tipos de relación entre tickets
ALTER TABLE ticket_relacion DROP CONSTRAINT IF EXISTS ticket_relacion_tipo_relacion_check;
ALTER TABLE ticket_relacion ADD CONSTRAINT ticket_relacion_tipo_relacion_check
  CHECK (tipo_relacion IN (
    'padre','hijo','relacionado','duplicado',
    'bloqueado_por','bloquea',
    'causa',         -- problema → incidente
    'soluciona',     -- cambio   → problema
    'es_incidente_de'-- incidente → evento/problema
  ));

-- 6) Vínculo nuevo servicio ↔ catálogo (crear o vincular, sin duplicar)
CREATE TABLE IF NOT EXISTS nuevo_servicio_vinculo (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL UNIQUE REFERENCES ticket(id) ON DELETE CASCADE,
  servicio_n2_id INT NOT NULL REFERENCES servicio_n2(id) ON DELETE RESTRICT,
  accion VARCHAR(20) NOT NULL CHECK (accion IN ('creado','vinculado')),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

COMMIT;