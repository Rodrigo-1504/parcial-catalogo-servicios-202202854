-- ============================================================
-- Migración 004: Catálogos base para tickets y procesos
-- No modifica 000–003. Idempotente.
-- ============================================================
BEGIN;

-- PROCESO (7 procesos del enunciado)
CREATE TABLE IF NOT EXISTS proceso (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO proceso (codigo, nombre, descripcion) VALUES
  ('nuevos_servicios',    'Gestión de nuevos servicios',        'Solicitud, análisis, aprobación e implementación de nuevos servicios'),
  ('cambios',             'Gestión de cambios',                 'Solicitud, evaluación, aprobación, planificación y ejecución de cambios'),
  ('incidentes',          'Gestión de incidentes',              'Registro, clasificación, diagnóstico y resolución de incidentes'),
  ('eventos',             'Gestión de eventos',                 'Registro, clasificación y respuesta a eventos E0–E3'),
  ('problemas',           'Gestión de problemas',               'Investigación de causa raíz y solución definitiva'),
  ('accesos',             'Gestión de accesos',                 'Solicitudes de acceso, aprobación y provisión/revocación'),
  ('servicios_tecnologia','Gestión de servicios de tecnología', 'Solicitudes sobre servicios existentes')
ON CONFLICT (codigo) DO NOTHING;

-- TIPO_TICKET (6 tipos de la diapositiva 14 de Lección 25)
CREATE TABLE IF NOT EXISTS tipo_ticket (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO tipo_ticket (codigo, nombre, descripcion) VALUES
  ('solicitud_acceso',     'Solicitud de acceso',     'Petición de acceso a recursos o servicios'),
  ('evento',               'Evento',                  'Suceso que puede requerir respuesta (E0–E3)'),
  ('incidente',            'Incidente',               'Interrupción o degradación del servicio (I0–I6)'),
  ('solicitud_cambio',     'Solicitud de cambio',     'RFC para modificar un CI o servicio'),
  ('requisicion_servicio', 'Requisición de servicio', 'Solicitud de un servicio existente o nuevo'),
  ('problema',             'Problema',                'Causa raíz de uno o más incidentes')
ON CONFLICT (codigo) DO NOTHING;

-- Mapeo proceso → tipo de ticket
CREATE TABLE IF NOT EXISTS proceso_tipo_ticket (
  id SERIAL PRIMARY KEY,
  proceso_id INT NOT NULL REFERENCES proceso(id) ON DELETE RESTRICT,
  tipo_ticket_id INT NOT NULL REFERENCES tipo_ticket(id) ON DELETE RESTRICT,
  subtipo VARCHAR(50),
  es_default BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (proceso_id, tipo_ticket_id, subtipo)
);
INSERT INTO proceso_tipo_ticket (proceso_id, tipo_ticket_id, subtipo, es_default)
SELECT p.id, t.id, NULL, true
FROM proceso p
JOIN tipo_ticket t ON (
  (p.codigo = 'nuevos_servicios'     AND t.codigo = 'requisicion_servicio') OR
  (p.codigo = 'cambios'              AND t.codigo = 'solicitud_cambio')     OR
  (p.codigo = 'incidentes'           AND t.codigo = 'incidente')            OR
  (p.codigo = 'eventos'              AND t.codigo = 'evento')               OR
  (p.codigo = 'problemas'            AND t.codigo = 'problema')             OR
  (p.codigo = 'accesos'              AND t.codigo = 'solicitud_acceso')     OR
  (p.codigo = 'servicios_tecnologia' AND t.codigo = 'requisicion_servicio')
)
ON CONFLICT (proceso_id, tipo_ticket_id, subtipo) DO NOTHING;
-- Subtipo explícito para nuevos_servicios y servicios_tecnologia
INSERT INTO proceso_tipo_ticket (proceso_id, tipo_ticket_id, subtipo, es_default)
SELECT p.id, t.id, 'nuevo_servicio', false
FROM proceso p, tipo_ticket t
WHERE p.codigo = 'nuevos_servicios' AND t.codigo = 'requisicion_servicio'
ON CONFLICT DO NOTHING;
INSERT INTO proceso_tipo_ticket (proceso_id, tipo_ticket_id, subtipo, es_default)
SELECT p.id, t.id, 'servicio_tecnologia', false
FROM proceso p, tipo_ticket t
WHERE p.codigo = 'servicios_tecnologia' AND t.codigo = 'requisicion_servicio'
ON CONFLICT DO NOTHING;

-- CANAL
CREATE TABLE IF NOT EXISTS ticket_canal (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO ticket_canal (codigo, nombre) VALUES
  ('portal','Portal del solicitante'),('telefono','Teléfono'),
  ('email','Correo electrónico'),('chat','Chat'),
  ('presencial','Presencial'),('api','API')
ON CONFLICT (codigo) DO NOTHING;

-- PRIORIDAD / IMPACTO / URGENCIA (valores = decisión de proyecto, no de lección)
CREATE TABLE IF NOT EXISTS ticket_prioridad (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  orden INT NOT NULL UNIQUE,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO ticket_prioridad (codigo, nombre, orden) VALUES
  ('critica','Crítica',1),('alta','Alta',2),('media','Media',3),('baja','Baja',4)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS ticket_impacto (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  orden INT NOT NULL UNIQUE,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO ticket_impacto (codigo, nombre, orden) VALUES
  ('bajo','Bajo',1),('medio','Medio',2),('alto','Alto',3),('critico','Crítico',4)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS ticket_urgencia (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  orden INT NOT NULL UNIQUE,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO ticket_urgencia (codigo, nombre, orden) VALUES
  ('baja','Baja',1),('media','Media',2),('alta','Alta',3)
ON CONFLICT (codigo) DO NOTHING;

-- ESTADO
CREATE TABLE IF NOT EXISTS ticket_estado (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  es_final BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO ticket_estado (codigo, nombre, es_final) VALUES
  ('nuevo','Nuevo',false),('asignado','Asignado',false),
  ('en_analisis','En análisis',false),('en_aprobacion','En aprobación',false),
  ('aprobado','Aprobado',false),('rechazado','Rechazado',false),
  ('en_progreso','En progreso',false),('en_espera','En espera',false),
  ('resuelto','Resuelto',false),('cerrado','Cerrado',true),
  ('cancelado','Cancelado',true),('reabierto','Reabierto',false)
ON CONFLICT (codigo) DO NOTHING;

-- TRANSICIÓN (por proceso)
CREATE TABLE IF NOT EXISTS ticket_transicion (
  id SERIAL PRIMARY KEY,
  proceso_id INT NOT NULL REFERENCES proceso(id) ON DELETE RESTRICT,
  estado_origen_id INT NOT NULL REFERENCES ticket_estado(id) ON DELETE RESTRICT,
  estado_destino_id INT NOT NULL REFERENCES ticket_estado(id) ON DELETE RESTRICT,
  permiso_requerido VARCHAR(50) NOT NULL DEFAULT 'atender',
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (proceso_id, estado_origen_id, estado_destino_id),
  CHECK (estado_origen_id != estado_destino_id)
);

-- ROL_TICKET (roles adicionales al rol base del parcial)
CREATE TABLE IF NOT EXISTS rol_ticket (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now()
);
INSERT INTO rol_ticket (codigo, nombre, descripcion) VALUES
  ('solicitante','Solicitante','Crea tickets y consulta los propios'),
  ('agente','Agente','Atiende tickets en colas autorizadas'),
  ('aprobador','Aprobador','Aprueba o rechaza solicitudes'),
  ('observador','Observador','Consulta sin modificar')
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS usuario_rol_ticket (
  id SERIAL PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  rol_ticket_id INT NOT NULL REFERENCES rol_ticket(id) ON DELETE CASCADE,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE (usuario_id, rol_ticket_id)
);

COMMIT;