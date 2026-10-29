-- Migración 015: eventos, incidentes y notificaciones internas
BEGIN;

-- ============================================================
-- EVENTOS
-- ============================================================
CREATE TABLE IF NOT EXISTS evento_detalle (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL UNIQUE REFERENCES ticket(id) ON DELETE CASCADE,
  clasificacion_e VARCHAR(3) NOT NULL CHECK (clasificacion_e IN ('E0','E1','E2','E3')),
  evento_externo_id VARCHAR(120) NOT NULL UNIQUE,
  interrupcion VARCHAR(20) CHECK (interrupcion IN ('ninguna','degradacion','interrupcion')),
  incidente_vinculado_id INT REFERENCES ticket(id) ON DELETE SET NULL,
  procesado_en TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT ev_e23_requiere_incidente CHECK (
    (clasificacion_e IN ('E0','E1'))
    OR (clasificacion_e IN ('E2','E3'))
  )
);
CREATE INDEX IF NOT EXISTS idx_evento_ext ON evento_detalle(evento_externo_id);
CREATE INDEX IF NOT EXISTS idx_evento_incidente ON evento_detalle(incidente_vinculado_id);

-- ============================================================
-- INCIDENTES
-- ============================================================
CREATE TABLE IF NOT EXISTS incidente_detalle (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL UNIQUE REFERENCES ticket(id) ON DELETE CASCADE,
  clasificacion_i VARCHAR(3) NOT NULL CHECK (clasificacion_i IN ('I0','I1','I2','I3','I4','I5','I6')),
  es_seguridad BOOLEAN NOT NULL DEFAULT false,
  interrupcion VARCHAR(20) NOT NULL CHECK (interrupcion IN ('ninguna','degradacion','interrupcion')),
  duracion_estimada_min INT CHECK (duracion_estimada_min IS NULL OR duracion_estimada_min >= 0),
  duracion_real_min INT CHECK (duracion_real_min IS NULL OR duracion_real_min >= 0),
  redundancia VARCHAR(20) CHECK (redundancia IN ('con_redundancia','sin_redundancia')),
  prioridad_calculada VARCHAR(10) CHECK (prioridad_calculada IN ('baja','media','alta')),
  motivo_clasificacion TEXT,
  actualizado_en TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_incidente_clasif ON incidente_detalle(clasificacion_i);
CREATE INDEX IF NOT EXISTS idx_incidente_duracion_real ON incidente_detalle(duracion_real_min);

-- ============================================================
-- NOTIFICACIONES
-- ============================================================
CREATE TABLE IF NOT EXISTS notificacion (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  destino_usuario_id INT REFERENCES usuario(id) ON DELETE CASCADE,
  tipo VARCHAR(40) NOT NULL,
  mensaje TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  clave_idempotencia VARCHAR(200) UNIQUE,
  leida BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notif_ticket ON notificacion(ticket_id);
CREATE INDEX IF NOT EXISTS idx_notif_destino ON notificacion(destino_usuario_id) WHERE leida = false;
CREATE INDEX IF NOT EXISTS idx_notif_tipo ON notificacion(tipo);

COMMIT;