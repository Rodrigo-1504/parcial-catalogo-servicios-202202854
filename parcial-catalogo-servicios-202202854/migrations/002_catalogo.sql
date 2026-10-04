-- Migración 002: Catálogos controlados y tablas de servicios N1 y N2

BEGIN;

-- Tabla CAT_CLASE
CREATE TABLE IF NOT EXISTS cat_clase (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE
);
INSERT INTO cat_clase (nombre) VALUES
  ('A DEMANDA'),
  ('RECURRENTE')
ON CONFLICT (nombre) DO NOTHING;

-- Tabla CAT_CRITICIDAD
CREATE TABLE IF NOT EXISTS cat_criticidad (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE
);
INSERT INTO cat_criticidad (nombre) VALUES
  ('Very Low'),
  ('Low'),
  ('Normal'),
  ('High'),
  ('Very High')
ON CONFLICT (nombre) DO NOTHING;

-- Tabla CAT_TIPO
CREATE TABLE IF NOT EXISTS cat_tipo (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE
);
INSERT INTO cat_tipo (nombre) VALUES
  ('Back End'),
  ('Demostration'),
  ('End User Service'),
  ('Front End'),
  ('IT Management'),
  ('IT Operational'),
  ('Other'),
  ('Project'),
  ('Reporting'),
  ('Training'),
  ('Underpinning Contract')
ON CONFLICT (nombre) DO NOTHING;

-- Tabla SERVICIO_N1
CREATE TABLE IF NOT EXISTS servicio_n1 (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL,
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_servicio_n1_codigo ON servicio_n1(codigo);
CREATE INDEX IF NOT EXISTS idx_servicio_n1_estado ON servicio_n1(estado);

-- Tabla SERVICIO_N2
CREATE TABLE IF NOT EXISTS servicio_n2 (
  id SERIAL PRIMARY KEY,
  n1_id INT NOT NULL REFERENCES servicio_n1(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL,
  clase_id INT REFERENCES cat_clase(id),
  criticidad_id INT REFERENCES cat_criticidad(id),
  tipo_id INT REFERENCES cat_tipo(id),
  descripcion TEXT,
  metrica VARCHAR(100),
  minimo INT,
  maximo INT,
  seccion_responsable_id INT REFERENCES seccion(id),
  usuario_responsable_id INT REFERENCES usuario(id),
  estado estado_servicio_enum NOT NULL DEFAULT 'activo',
  excel_origen TEXT,
  created_at TIMESTAMP DEFAULT now(),
  CONSTRAINT minimo_maximo_check CHECK (minimo IS NULL OR maximo IS NULL OR minimo <= maximo)
);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_codigo ON servicio_n2(codigo);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_n1 ON servicio_n2(n1_id);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_estado ON servicio_n2(estado);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_clase ON servicio_n2(clase_id);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_criticidad ON servicio_n2(criticidad_id);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_tipo ON servicio_n2(tipo_id);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_seccion ON servicio_n2(seccion_responsable_id);
CREATE INDEX IF NOT EXISTS idx_servicio_n2_usuario_responsable ON servicio_n2(usuario_responsable_id);

COMMIT;
