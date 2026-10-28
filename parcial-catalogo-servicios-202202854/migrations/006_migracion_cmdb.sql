-- ============================================================
-- Migración 006: CMDB — clasificación, CI, atributos, relaciones
-- ============================================================
BEGIN;

-- Tipo de CI (valores observados en CMDB.xlsx C5/C6)
CREATE TABLE IF NOT EXISTS cmdb_tipo_ci (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO cmdb_tipo_ci (codigo, nombre) VALUES
  ('Hardware','Hardware'),('Software','Software')
ON CONFLICT (codigo) DO NOTHING;

-- Clasificación jerárquica (self-referencing)
CREATE TABLE IF NOT EXISTS cmdb_clasificacion (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  padre_id INT REFERENCES cmdb_clasificacion(id) ON DELETE RESTRICT,
  tipo_ci_id INT NOT NULL REFERENCES cmdb_tipo_ci(id) ON DELETE RESTRICT,
  nivel INT NOT NULL CHECK (nivel >= 1),
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  CHECK (padre_id IS NULL OR padre_id != id)
);
CREATE INDEX IF NOT EXISTS idx_cmdb_clasif_padre ON cmdb_clasificacion(padre_id);

-- Seed: dos raíces citando CMDB.xlsx C5/C6 (no se inventan niveles)
INSERT INTO cmdb_clasificacion (codigo, nombre, padre_id, tipo_ci_id, nivel, descripcion)
SELECT 'HW','Hardware',NULL, tc.id, 1, 'Tipo de CI Hardware — CMDB.xlsx hoja CMDB, celda C5'
FROM cmdb_tipo_ci tc WHERE tc.codigo = 'Hardware'
ON CONFLICT (codigo) DO NOTHING;
INSERT INTO cmdb_clasificacion (codigo, nombre, padre_id, tipo_ci_id, nivel, descripcion)
SELECT 'SW','Software',NULL, tc.id, 1, 'Tipo de CI Software — CMDB.xlsx hoja CMDB, celda C6'
FROM cmdb_tipo_ci tc WHERE tc.codigo = 'Software'
ON CONFLICT (codigo) DO NOTHING;

-- CI: TODOS los campos originales del Excel + id/codigo/estado (agregados)
CREATE TABLE IF NOT EXISTS cmdb_ci (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,                              -- AGREGADO
  nombre VARCHAR(255) NOT NULL,                                    -- ORIGINAL B4
  clasificacion_id INT NOT NULL REFERENCES cmdb_clasificacion(id) ON DELETE RESTRICT, -- DERIVADO de C4 (Tipo de CI)
  descripcion TEXT,                                                -- ORIGINAL D4
  numero_serie VARCHAR(100),                                       -- ORIGINAL E4
  version VARCHAR(50),                                             -- ORIGINAL F4
  fecha_adquisicion DATE,                                          -- ORIGINAL G4
  estado_actual VARCHAR(50),                                       -- ORIGINAL H4
  relaciones_texto TEXT,                                           -- ORIGINAL I4 (texto tal cual, no M2M)
  padres_hijos_texto TEXT,                                         -- ORIGINAL J4 (texto tal cual)
  ubicacion_fisica VARCHAR(255),                                   -- ORIGINAL K4
  propietario_responsable VARCHAR(255),                            -- ORIGINAL L4
  fecha_cambio DATE,                                               -- ORIGINAL M4
  descripcion_cambio TEXT,                                         -- ORIGINAL N4
  documentacion TEXT,                                              -- ORIGINAL O4
  enlaces_incidentes_problemas TEXT,                               -- ORIGINAL P4
  niveles_seguridad VARCHAR(50),                                   -- ORIGINAL Q4
  cumplimiento VARCHAR(50),                                        -- ORIGINAL R4
  estado_configuracion VARCHAR(50),                                -- ORIGINAL S4
  numero_licencia VARCHAR(100),                                    -- ORIGINAL T4
  fecha_vencimiento DATE,                                          -- ORIGINAL U4
  activo BOOLEAN NOT NULL DEFAULT true,                            -- AGREGADO (baja lógica)
  created_at TIMESTAMP DEFAULT now(),                              -- AGREGADO
  updated_at TIMESTAMP DEFAULT now()                               -- AGREGADO
);
CREATE INDEX IF NOT EXISTS idx_cmdb_ci_clasif ON cmdb_ci(clasificacion_id);
CREATE INDEX IF NOT EXISTS idx_cmdb_ci_activo ON cmdb_ci(activo);
CREATE INDEX IF NOT EXISTS idx_cmdb_ci_nombre ON cmdb_ci(nombre);

-- Atributos por clase (extensión)
CREATE TABLE IF NOT EXISTS cmdb_atributo_definicion (
  id SERIAL PRIMARY KEY,
  clasificacion_id INT NOT NULL REFERENCES cmdb_clasificacion(id) ON DELETE CASCADE,
  nombre VARCHAR(100) NOT NULL,
  tipo_dato VARCHAR(20) NOT NULL CHECK (tipo_dato IN ('texto','numero','fecha','booleano','ip','email','url')),
  requerido BOOLEAN NOT NULL DEFAULT false,
  orden INT NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (clasificacion_id, nombre)
);
CREATE TABLE IF NOT EXISTS cmdb_atributo_valor (
  id SERIAL PRIMARY KEY,
  ci_id INT NOT NULL REFERENCES cmdb_ci(id) ON DELETE CASCADE,
  definicion_id INT NOT NULL REFERENCES cmdb_atributo_definicion(id) ON DELETE CASCADE,
  valor TEXT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE (ci_id, definicion_id)
);

-- Tipo de relación técnica
CREATE TABLE IF NOT EXISTS cmdb_tipo_relacion (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  direccional BOOLEAN NOT NULL DEFAULT true,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO cmdb_tipo_relacion (codigo, nombre, descripcion, direccional) VALUES
  ('depende_de','Depende de','A depende de B', true),
  ('conectado_a','Conectado a','A está conectado a B', false),
  ('alojado_en','Alojado en','A está alojado en B', true),
  ('parte_de','Parte de','A es parte de B', true),
  ('usa','Usa','A usa B', true)
ON CONFLICT (codigo) DO NOTHING;

-- Relación técnica M2M
CREATE TABLE IF NOT EXISTS cmdb_relacion (
  id SERIAL PRIMARY KEY,
  origen_ci_id INT NOT NULL REFERENCES cmdb_ci(id) ON DELETE CASCADE,
  destino_ci_id INT NOT NULL REFERENCES cmdb_ci(id) ON DELETE CASCADE,
  tipo_relacion_id INT NOT NULL REFERENCES cmdb_tipo_relacion(id) ON DELETE RESTRICT,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  CHECK (origen_ci_id != destino_ci_id),
  UNIQUE (origen_ci_id, destino_ci_id, tipo_relacion_id)
);
CREATE INDEX IF NOT EXISTS idx_cmdb_rel_origen  ON cmdb_relacion(origen_ci_id);
CREATE INDEX IF NOT EXISTS idx_cmdb_rel_destino ON cmdb_relacion(destino_ci_id);

COMMIT;