-- Migración 014: transiciones enriquecidas para los 7 procesos
BEGIN;

-- Helper: set validaciones a una transición existente
CREATE OR REPLACE FUNCTION _set_validacion(p_proceso VARCHAR, p_origen VARCHAR, p_destino VARCHAR,
                                            p_validaciones JSONB, p_req_aprob BOOLEAN DEFAULT false,
                                            p_desc TEXT DEFAULT NULL) RETURNS void AS $$
BEGIN
  UPDATE ticket_transicion tr
     SET validaciones = p_validaciones,
         requiere_aprobacion = p_req_aprob,
         descripcion = COALESCE(p_desc, tr.descripcion)
    FROM proceso p, ticket_estado eo, ticket_estado ed
   WHERE tr.proceso_id = p.id AND p.codigo = p_proceso
     AND tr.estado_origen_id = eo.id AND eo.codigo = p_origen
     AND tr.estado_destino_id = ed.id AND ed.codigo = p_destino;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- NUEVOS SERVICIOS
-- ============================================================
SELECT _set_validacion('nuevos_servicios','en_analisis','en_aprobacion',
  '[{"campo":"detalle.analisis_viabilidad","op":"not_empty","descripcion":"Análisis de viabilidad requerido"}]'::jsonb,
  false, 'Requiere análisis de viabilidad documentado');

SELECT _set_validacion('nuevos_servicios','en_aprobacion','aprobado','[]'::jsonb, false,
  'Aprobación del nuevo servicio');

-- Al pasar a en_progreso exige vínculo con catálogo (creado o vinculado, sin duplicar)
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido, validaciones, descripcion)
SELECT p.id, eo.id, ed.id, 'atender',
  '[{"campo":"__nuevo_servicio_vinculo","op":"exists","descripcion":"Debe crear o vincular servicio del catálogo antes de implementar"}]'::jsonb,
  'Implementación: servicio del catálogo vinculado'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE p.codigo = 'nuevos_servicios' AND eo.codigo='aprobado' AND ed.codigo='en_progreso'
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO UPDATE
SET validaciones = EXCLUDED.validaciones, descripcion = EXCLUDED.descripcion;

SELECT _set_validacion('nuevos_servicios','en_progreso','resuelto',
  '[{"campo":"detalle.implementacion","op":"not_empty","descripcion":"Detalle de implementación requerido"}]'::jsonb);

-- ============================================================
-- CAMBIOS
-- ============================================================
SELECT _set_validacion('cambios','en_analisis','en_aprobacion',
  '[
    {"campo":"detalle.ci_afectados","op":"array_not_empty","descripcion":"CI afectados requeridos"},
    {"campo":"detalle.plan_pruebas","op":"not_empty","descripcion":"Plan de pruebas requerido"},
    {"campo":"detalle.plan_reversion","op":"not_empty","descripcion":"Plan de reversión requerido"}
   ]'::jsonb, false, 'Evaluación de impacto, riesgo, pruebas y reversión');

-- REGLA DURA: ejecutar requiere aprobación previa
UPDATE ticket_transicion tr
   SET requiere_aprobacion = true,
       descripcion = 'Ejecución solo con aprobación registrada'
  FROM proceso p, ticket_estado eo, ticket_estado ed
 WHERE tr.proceso_id = p.id AND p.codigo = 'cambios'
   AND tr.estado_origen_id = eo.id AND eo.codigo = 'aprobado'
   AND tr.estado_destino_id = ed.id AND ed.codigo = 'en_progreso';

-- ============================================================
-- INCIDENTES
-- ============================================================
SELECT _set_validacion('incidentes','en_analisis','en_progreso',
  '[{"campo":"detalle.clasificacion_i","op":"matches","patron":"^I[0-6]$","descripcion":"Clasificación I0–I6 requerida"}]'::jsonb);

SELECT _set_validacion('incidentes','en_progreso','resuelto',
  '[{"campo":"detalle.solucion_aplicada","op":"not_empty","descripcion":"Solución aplicada requerida"}]'::jsonb);

-- ============================================================
-- EVENTOS
-- ============================================================
SELECT _set_validacion('eventos','nuevo','en_analisis',
  '[{"campo":"detalle.clasificacion_e","op":"matches","patron":"^E[0-3]$","descripcion":"Clasificación E0–E3 requerida"}]'::jsonb);

-- E2/E3 requieren incidente vinculado antes de en_progreso
SELECT _set_validacion('eventos','en_analisis','en_progreso',
  '[{"campo":"__incidente_vinculado","op":"exists","descripcion":"E2/E3 requieren incidente vinculado"}]'::jsonb);

-- ============================================================
-- PROBLEMAS
-- ============================================================
SELECT _set_validacion('problemas','nuevo','en_analisis','[]'::jsonb, false, 'Investigación de causa raíz');

SELECT _set_validacion('problemas','en_analisis','en_progreso',
  '[{"campo":"__incidente_vinculado","op":"exists","descripcion":"Problema requiere al menos un incidente vinculado"}]'::jsonb);

SELECT _set_validacion('problemas','en_progreso','resuelto',
  '[{"campo":"__cambio_soluciona","op":"exists","descripcion":"Problema requiere cambio que implemente la solución definitiva"}]'::jsonb);

-- ============================================================
-- ACCESOS — aprobador ≠ solicitante (trigger en BD) + transiciones
-- ============================================================
SELECT _set_validacion('accesos','nuevo','en_aprobacion','[]'::jsonb, false,
  'Aprobación requerida: el aprobador no puede ser el solicitante');

SELECT _set_validacion('accesos','aprobado','en_progreso',
  '[{"campo":"__aprobacion_vigente","op":"exists","descripcion":"Aprobación vigente requerida antes de provisionar"}]'::jsonb);

SELECT _set_validacion('accesos','en_progreso','resuelto',
  '[{"campo":"detalle.provision","op":"not_empty","descripcion":"Evidencia de provisión/revocación requerida"}]'::jsonb);

-- ============================================================
-- SERVICIOS DE TECNOLOGÍA
-- ============================================================
SELECT _set_validacion('servicios_tecnologia','nuevo','en_analisis',
  '[{"campo":"detalle.servicio_solicitado_id","op":"not_null","descripcion":"Servicio del catálogo requerido"}]'::jsonb);

SELECT _set_validacion('servicios_tecnologia','en_progreso','resuelto',
  '[{"campo":"detalle.cumplimiento","op":"not_empty","descripcion":"Confirmación de cumplimiento requerida"}]'::jsonb);

-- ============================================================
-- Asegurar transiciones de cada proceso (baseline)
-- ============================================================
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido)
SELECT p.id, eo.id, ed.id, 'atender'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE (eo.codigo, ed.codigo) IN (
  ('nuevo','en_analisis'),('nuevo','asignado'),('nuevo','en_aprobacion'),('nuevo','en_progreso'),
  ('asignado','en_analisis'),('asignado','en_progreso'),
  ('en_analisis','en_aprobacion'),('en_analisis','en_progreso'),('en_analisis','resuelto'),
  ('en_aprobacion','aprobado'),('en_aprobacion','rechazado'),
  ('aprobado','en_progreso'),('aprobado','resuelto'),
  ('en_progreso','en_espera'),('en_progreso','resuelto'),
  ('en_espera','en_progreso'),('en_espera','resuelto'),
  ('resuelto','cerrado'),('resuelto','reabierto'),
  ('cerrado','reabierto'),('rechazado','cerrado'),
  ('reabierto','asignado'),('reabierto','en_analisis'),('reabierto','en_progreso')
)
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO NOTHING;

-- Permisos de aprobación
UPDATE ticket_transicion tr
   SET permiso_requerido = 'aprobar'
  FROM proceso p, ticket_estado eo, ticket_estado ed
 WHERE tr.proceso_id = p.id
   AND tr.estado_origen_id = eo.id AND eo.codigo = 'en_aprobacion'
   AND tr.estado_destino_id = ed.id AND ed.codigo IN ('aprobado','rechazado');

DROP FUNCTION IF EXISTS _set_validacion(VARCHAR, VARCHAR, VARCHAR, JSONB, BOOLEAN, TEXT);

COMMIT;