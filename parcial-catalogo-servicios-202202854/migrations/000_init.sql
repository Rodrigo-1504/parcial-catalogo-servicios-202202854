-- Migración 000: Inicialización de esquema, ENUMs y tablas de jerarquía organizacional

BEGIN;

-- Control de migraciones (idempotente)
CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  version VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(255),
  executed_at TIMESTAMP DEFAULT now()
);

-- ENUMs
DO $$ BEGIN
  CREATE TYPE estado_enum AS ENUM ('activo', 'inactivo');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE rol_enum AS ENUM ('administrador', 'consulta');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_servicio_enum AS ENUM ('activo', 'inactivo', 'en_revision');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE accion_import_enum AS ENUM ('creado', 'actualizado', 'omitido', 'observado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Tabla EMPRESA
CREATE TABLE IF NOT EXISTS empresa (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_empresa_codigo ON empresa(codigo);
CREATE INDEX IF NOT EXISTS idx_empresa_estado ON empresa(estado);

-- Tabla AREA
CREATE TABLE IF NOT EXISTS area (
  id SERIAL PRIMARY KEY,
  empresa_id INT NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(empresa_id, codigo)
);
CREATE INDEX IF NOT EXISTS idx_area_empresa ON area(empresa_id);
CREATE INDEX IF NOT EXISTS idx_area_estado ON area(estado);

-- Tabla DEPARTAMENTO
CREATE TABLE IF NOT EXISTS departamento (
  id SERIAL PRIMARY KEY,
  area_id INT NOT NULL REFERENCES area(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(area_id, codigo)
);
CREATE INDEX IF NOT EXISTS idx_departamento_area ON departamento(area_id);
CREATE INDEX IF NOT EXISTS idx_departamento_estado ON departamento(estado);

-- Tabla SECCION
CREATE TABLE IF NOT EXISTS seccion (
  id SERIAL PRIMARY KEY,
  departamento_id INT NOT NULL REFERENCES departamento(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(departamento_id, codigo)
);
CREATE INDEX IF NOT EXISTS idx_seccion_departamento ON seccion(departamento_id);
CREATE INDEX IF NOT EXISTS idx_seccion_estado ON seccion(estado);

-- Tabla PUESTO
CREATE TABLE IF NOT EXISTS puesto (
  id SERIAL PRIMARY KEY,
  seccion_id INT NOT NULL REFERENCES seccion(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(seccion_id, codigo)
);
CREATE INDEX IF NOT EXISTS idx_puesto_seccion ON puesto(seccion_id);
CREATE INDEX IF NOT EXISTS idx_puesto_estado ON puesto(estado);

COMMIT;
