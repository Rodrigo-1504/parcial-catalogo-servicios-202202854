-- Migración 007: CMDB (tipo_ci, clasificacion_ci, dispositivo)

BEGIN;

DO $$ BEGIN
  CREATE TYPE origen_dato_enum AS ENUM ('importado', 'generado', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Tipo de CI (lista plana): valores observados Hardware/Software en CMDB.xlsx
CREATE TABLE IF NOT EXISTS tipo_ci (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  atributos_requeridos JSONB,                -- ej. ["numero_serie","version"]
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO tipo_ci (nombre) VALUES ('Hardware'), ('Software')
ON CONFLICT (nombre) DO NOTHING;

-- Clasificación jerárquica de CI (self-ref, padre opcional para permitir raíces)
CREATE TABLE IF NOT EXISTS clasificacion_ci (
  id SERIAL PRIMARY KEY,
  tipo_ci_id INT NOT NULL REFERENCES tipo_ci(id),
  padre_id INT REFERENCES clasificacion_ci(id) ON DELETE RESTRICT,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_clasif_raiz_codigo
  ON clasificacion_ci(codigo) WHERE padre_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_clasif_hijo_codigo
  ON clasificacion_ci(padre_id, codigo) WHERE padre_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_clasif_padre ON clasificacion_ci(padre_id);
CREATE INDEX IF NOT EXISTS idx_clasif_tipo  ON clasificacion_ci(tipo_ci_id);

-- Dispositivo / CI concreto
CREATE TABLE IF NOT EXISTS dispositivo (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(100) NOT NULL UNIQUE,       -- etiqueta operativa (no confundir con serie)
  nombre VARCHAR(255) NOT NULL,
  clasificacion_id INT NOT NULL REFERENCES clasificacion_ci(id),
  estado estado_servicio_enum NOT NULL DEFAULT 'activo',
  ubicacion VARCHAR(255),
  responsable_usuario_id INT REFERENCES usuario(id),
  numero_serie VARCHAR(100),
  version VARCHAR(50),
  fecha_adquisicion DATE,
  fecha_vencimiento DATE,
  licencia VARCHAR(100),
  nivel_seguridad VARCHAR(50),
  cumplimiento VARCHAR(50),
  estado_config VARCHAR(50),
  ip INET,                                   -- opcional (enunciado prohíbe exigir)
  mac MACADDR,
  origen origen_dato_enum NOT NULL DEFAULT 'manual',
  import_log_id INT REFERENCES import_log(id),
  notas TEXT,
  created_at TIMESTAMP DEFAULT now(),
  CONSTRAINT dispositivo_codigo_no_vacio CHECK (length(trim(codigo)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_dispositivo_clasif ON dispositivo(clasificacion_id);
CREATE INDEX IF NOT EXISTS idx_dispositivo_estado ON dispositivo(estado);
CREATE INDEX IF NOT EXISTS idx_dispositivo_responsable ON dispositivo(responsable_usuario_id);

COMMIT;