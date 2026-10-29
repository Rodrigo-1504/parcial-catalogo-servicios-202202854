-- Migración 017: corrige permiso_requerido de en_analisis → en_aprobacion.
-- Bug: migración 010 asignó 'aprobar' por error; el agente que prepara la
-- solicitud debe poder hacer en_analisis → en_aprobacion (permiso 'atender').
-- La aprobación REAL (aprobador) ocurre en en_aprobacion → aprobado|rechazado.
BEGIN;

UPDATE ticket_transicion tr
   SET permiso_requerido = 'atender'
  FROM proceso p, ticket_estado eo, ticket_estado ed
 WHERE tr.proceso_id = p.id
   AND tr.estado_origen_id = eo.id AND eo.codigo = 'en_analisis'
   AND tr.estado_destino_id = ed.id AND ed.codigo = 'en_aprobacion'
   AND tr.permiso_requerido <> 'atender';

COMMIT;