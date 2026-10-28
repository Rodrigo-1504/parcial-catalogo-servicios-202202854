-- ============================================================
-- Migración 010: Transiciones base por proceso
-- ============================================================
BEGIN;

-- Baseline común a los 7 procesos
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido)
SELECT p.id, eo.id, ed.id, 'atender'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE (eo.codigo, ed.codigo) IN (
  ('nuevo','asignado'),('asignado','en_analisis'),
  ('en_analisis','en_progreso'),('en_progreso','resuelto'),
  ('resuelto','cerrado'),('resuelto','reabierto'),('cerrado','reabierto')
)
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO NOTHING;

-- Procesos con aprobación
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido)
SELECT p.id, eo.id, ed.id, 'aprobar'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE p.codigo IN ('nuevos_servicios','cambios','accesos')
  AND (eo.codigo, ed.codigo) IN (
    ('en_analisis','en_aprobacion'),
    ('en_aprobacion','aprobado'),
    ('en_aprobacion','rechazado')
  )
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO NOTHING;

-- Cambios: aprobado → en_progreso
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido)
SELECT p.id, eo.id, ed.id, 'atender'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE p.codigo = 'cambios' AND eo.codigo='aprobado' AND ed.codigo='en_progreso'
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO NOTHING;

COMMIT;