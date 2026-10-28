-- ============================================================
-- Migración 005: Colas y permisos
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS cola_ordenamiento (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO cola_ordenamiento (codigo, nombre, descripcion) VALUES
  ('prioridad_antiguedad','Prioridad y antigüedad','Prioridad desc, luego fecha de creación asc'),
  ('antiguedad','Antigüedad','Fecha de creación ascendente'),
  ('prioridad_sla','Prioridad por SLA','Tiempo restante al objetivo de resolución asc')
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS cola (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  proceso_id INT NOT NULL REFERENCES proceso(id) ON DELETE RESTRICT,
  nivel_soporte INT NOT NULL CHECK (nivel_soporte BETWEEN 0 AND 4),
  ordenamiento_id INT NOT NULL REFERENCES cola_ordenamiento(id),
  objetivo_primera_atencion_min INT CHECK (objetivo_primera_atencion_min > 0),
  objetivo_resolucion_min INT CHECK (objetivo_resolucion_min > 0),
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cola_proceso ON cola(proceso_id);
CREATE INDEX IF NOT EXISTS idx_cola_activo  ON cola(activo);

CREATE TABLE IF NOT EXISTS cola_permiso (
  id SERIAL PRIMARY KEY,
  cola_id INT NOT NULL REFERENCES cola(id) ON DELETE CASCADE,
  rol rol_enum,
  usuario_id INT REFERENCES usuario(id) ON DELETE CASCADE,
  puede_consultar   BOOLEAN NOT NULL DEFAULT false,
  puede_atender     BOOLEAN NOT NULL DEFAULT false,
  puede_transferir  BOOLEAN NOT NULL DEFAULT false,
  puede_aprobar     BOOLEAN NOT NULL DEFAULT false,
  puede_administrar BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  CHECK (
    (rol IS NOT NULL AND usuario_id IS NULL) OR
    (rol IS NULL AND usuario_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cola_permiso_rol
  ON cola_permiso(cola_id, rol) WHERE rol IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cola_permiso_usuario
  ON cola_permiso(cola_id, usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cola_permiso_cola ON cola_permiso(cola_id);

COMMIT;