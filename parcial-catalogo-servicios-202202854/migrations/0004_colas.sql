-- Migración 004: Colas de atención y permisos por cola

BEGIN;

DO $$ BEGIN
  CREATE TYPE proceso_ticket_enum AS ENUM (
    'nuevos_servicios', 'cambios', 'incidentes', 'eventos',
    'problemas', 'accesos', 'servicios_tecnologia'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE permiso_cola_enum AS ENUM (
    'consultar', 'atender', 'transferir', 'aprobar', 'administrar'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- COLA: una por proceso como mínimo; un proceso puede tener varias
CREATE TABLE IF NOT EXISTS cola (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL,
  descripcion TEXT,
  proceso proceso_ticket_enum NOT NULL,
  nivel_soporte INT NOT NULL DEFAULT 1 CHECK (nivel_soporte BETWEEN 0 AND 4),
  reglas_ordenamiento TEXT,                 -- ej. "prioridad ASC, created_at ASC"
  objetivo_primera_atencion_min INT,
  objetivo_resolucion_min INT,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cola_proceso ON cola(proceso);
CREATE INDEX IF NOT EXISTS idx_cola_estado  ON cola(estado);

-- PERMISO_COLA: asignación a rol y/o usuario, con permiso granular
CREATE TABLE IF NOT EXISTS permiso_cola (
  id SERIAL PRIMARY KEY,
  cola_id INT NOT NULL REFERENCES cola(id) ON DELETE CASCADE,
  rol rol_enum,
  usuario_id INT REFERENCES usuario(id),
  permiso permiso_cola_enum NOT NULL,
  created_at TIMESTAMP DEFAULT now(),
  CONSTRAINT permiso_cola_destinatario_check
    CHECK (rol IS NOT NULL OR usuario_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_permiso_cola_rol
  ON permiso_cola(cola_id, rol, permiso) WHERE rol IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_permiso_cola_usuario
  ON permiso_cola(cola_id, usuario_id, permiso) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_permiso_cola_rol     ON permiso_cola(rol);
CREATE INDEX IF NOT EXISTS idx_permiso_cola_usuario ON permiso_cola(usuario_id);

COMMIT;