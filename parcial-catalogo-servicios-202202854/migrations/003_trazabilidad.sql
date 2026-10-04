-- Migración 003: Tablas de trazabilidad de importación y mapeos

BEGIN;

-- Tabla IMPORT_LOG
CREATE TABLE IF NOT EXISTS import_log (
  id SERIAL PRIMARY KEY,
  hoja VARCHAR(100) NOT NULL,
  fila_rango VARCHAR(50) NOT NULL,
  n1_id INT REFERENCES servicio_n1(id),
  n2_id INT REFERENCES servicio_n2(id),
  accion accion_import_enum NOT NULL,
  transformaciones TEXT,
  observacion TEXT,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_import_log_hoja ON import_log(hoja);
CREATE INDEX IF NOT EXISTS idx_import_log_n1 ON import_log(n1_id);
CREATE INDEX IF NOT EXISTS idx_import_log_n2 ON import_log(n2_id);
CREATE INDEX IF NOT EXISTS idx_import_log_accion ON import_log(accion);

-- Tabla MAPEO_CODIGO
CREATE TABLE IF NOT EXISTS mapeo_codigo (
  id SERIAL PRIMARY KEY,
  n1_id INT REFERENCES servicio_n1(id),
  n2_id INT REFERENCES servicio_n2(id),
  codigo_original VARCHAR(50) NOT NULL,
  codigo_normalizado VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mapeo_codigo_n1 ON mapeo_codigo(n1_id);
CREATE INDEX IF NOT EXISTS idx_mapeo_codigo_n2 ON mapeo_codigo(n2_id);
CREATE INDEX IF NOT EXISTS idx_mapeo_codigo_original ON mapeo_codigo(codigo_original);

-- Tabla MAPEO_ETIQUETA
CREATE TABLE IF NOT EXISTS mapeo_etiqueta (
  id SERIAL PRIMARY KEY,
  n1_id INT REFERENCES servicio_n1(id),
  n2_id INT REFERENCES servicio_n2(id),
  etiqueta_original VARCHAR(255) NOT NULL,
  etiqueta_corregida VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mapeo_etiqueta_n1 ON mapeo_etiqueta(n1_id);
CREATE INDEX IF NOT EXISTS idx_mapeo_etiqueta_n2 ON mapeo_etiqueta(n2_id);
CREATE INDEX IF NOT EXISTS idx_mapeo_etiqueta_original ON mapeo_etiqueta(etiqueta_original);

-- Tabla EVIDENCIA_CONFLICTO
CREATE TABLE IF NOT EXISTS evidencia_conflicto (
  id SERIAL PRIMARY KEY,
  import_log_id INT NOT NULL REFERENCES import_log(id) ON DELETE CASCADE,
  tipo_conflicto VARCHAR(100) NOT NULL,
  descripcion TEXT NOT NULL,
  resolucion TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evidencia_conflicto_log ON evidencia_conflicto(import_log_id);
CREATE INDEX IF NOT EXISTS idx_evidencia_conflicto_tipo ON evidencia_conflicto(tipo_conflicto);

COMMIT;
