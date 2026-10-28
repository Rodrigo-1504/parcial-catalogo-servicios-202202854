-- ============================================================
-- Migración 007: Tickets, CI, comentarios, adjuntos
-- ============================================================
BEGIN;

CREATE SEQUENCE IF NOT EXISTS ticket_numero_seq START 1;

CREATE TABLE IF NOT EXISTS ticket (
  id SERIAL PRIMARY KEY,
  numero VARCHAR(20) NOT NULL UNIQUE
    DEFAULT ('TK-' || LPAD(nextval('ticket_numero_seq')::text, 6, '0')),
  titulo VARCHAR(255) NOT NULL,
  descripcion TEXT NOT NULL,
  solicitante_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creador_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  servicio_n2_id INT REFERENCES servicio_n2(id) ON DELETE RESTRICT,
  servicio_n1_id INT REFERENCES servicio_n1(id) ON DELETE RESTRICT, -- derivado
  tipo_ticket_id INT NOT NULL REFERENCES tipo_ticket(id) ON DELETE RESTRICT,
  subtipo VARCHAR(50),
  proceso_id INT NOT NULL REFERENCES proceso(id) ON DELETE RESTRICT,
  cola_id INT NOT NULL REFERENCES cola(id) ON DELETE RESTRICT,
  responsable_id INT REFERENCES usuario(id) ON DELETE RESTRICT,
  estado_id INT NOT NULL REFERENCES ticket_estado(id) ON DELETE RESTRICT,
  prioridad_id INT REFERENCES ticket_prioridad(id) ON DELETE RESTRICT,
  impacto_id INT REFERENCES ticket_impacto(id) ON DELETE RESTRICT,
  urgencia_id INT REFERENCES ticket_urgencia(id) ON DELETE RESTRICT,
  canal_id INT NOT NULL REFERENCES ticket_canal(id) ON DELETE RESTRICT,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT now(),
  fecha_primera_atencion TIMESTAMP,
  fecha_resolucion TIMESTAMP,
  fecha_cierre TIMESTAMP,
  resolucion TEXT,
  motivo_sin_ci TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ticket_cola       ON ticket(cola_id);
CREATE INDEX IF NOT EXISTS idx_ticket_estado     ON ticket(estado_id);
CREATE INDEX IF NOT EXISTS idx_ticket_proceso    ON ticket(proceso_id);
CREATE INDEX IF NOT EXISTS idx_ticket_solicitante ON ticket(solicitante_id);
CREATE INDEX IF NOT EXISTS idx_ticket_responsable ON ticket(responsable_id);
CREATE INDEX IF NOT EXISTS idx_ticket_serv_n2    ON ticket(servicio_n2_id);
CREATE INDEX IF NOT EXISTS idx_ticket_fecha_cre  ON ticket(fecha_creacion);
CREATE INDEX IF NOT EXISTS idx_ticket_prioridad  ON ticket(prioridad_id);
CREATE INDEX IF NOT EXISTS idx_ticket_activo     ON ticket(activo);

-- M2M ticket ↔ CI
CREATE TABLE IF NOT EXISTS ticket_ci (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  ci_id INT NOT NULL REFERENCES cmdb_ci(id) ON DELETE RESTRICT,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (ticket_id, ci_id)
);
CREATE INDEX IF NOT EXISTS idx_ticket_ci_ci ON ticket_ci(ci_id);

-- Ticket ↔ ticket
CREATE TABLE IF NOT EXISTS ticket_relacion (
  id SERIAL PRIMARY KEY,
  ticket_origen_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  ticket_destino_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  tipo_relacion VARCHAR(50) NOT NULL CHECK (tipo_relacion IN
    ('padre','hijo','relacionado','duplicado','bloqueado_por','bloquea','causa')),
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  CHECK (ticket_origen_id != ticket_destino_id),
  UNIQUE (ticket_origen_id, ticket_destino_id, tipo_relacion)
);
CREATE INDEX IF NOT EXISTS idx_ticket_rel_origen  ON ticket_relacion(ticket_origen_id);
CREATE INDEX IF NOT EXISTS idx_ticket_rel_destino ON ticket_relacion(ticket_destino_id);

-- Comentarios (es_interno distingue nota interna)
CREATE TABLE IF NOT EXISTS ticket_comentario (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  autor_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  contenido TEXT NOT NULL,
  es_interno BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ticket_com_ticket ON ticket_comentario(ticket_id);

-- Adjuntos (validación de tamaño y tipo en app; límite duro en BD)
CREATE TABLE IF NOT EXISTS ticket_adjunto (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  nombre_original VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  tamano_bytes BIGINT NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 10485760),
  ruta_almacenamiento VARCHAR(500) NOT NULL,
  checksum_sha256 VARCHAR(64),
  autor_id INT NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ticket_adj_ticket ON ticket_adjunto(ticket_id);

COMMIT;