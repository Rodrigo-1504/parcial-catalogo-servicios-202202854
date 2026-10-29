-- Migración 015: corregir permiso_requerido en transición a en_aprobacion
-- La transición en_analisis → en_aprobacion la ejecuta el AGENTE (atender),
-- no el APROBADOR. Migración 010 la había marcado por error como 'aprobar'.
BEGIN;

UPDATE ticket_transicion tr
   SET permiso_requerido = 'atender'
  FROM proceso p, ticket_estado eo, ticket_estado ed
 WHERE tr.proceso_id = p.id
   AND tr.estado_origen_id = eo.id AND eo.codigo = 'en_analisis'
   AND tr.estado_destino_id = ed.id AND ed.codigo = 'en_aprobacion';

COMMIT;