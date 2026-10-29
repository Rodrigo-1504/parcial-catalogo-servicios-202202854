-- Migración 012: reglas de ciclo de vida + transiciones faltantes
BEGIN;

-- 1) Ticket sin CI requiere motivo_sin_ci (defensa en profundidad; el servicio valida antes)
CREATE OR REPLACE FUNCTION fn_validate_motivo_sin_ci()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM ticket_ci WHERE ticket_id = NEW.id AND activo = true
  ) AND (NEW.motivo_sin_ci IS NULL OR TRIM(NEW.motivo_sin_ci) = '') THEN
    RAISE EXCEPTION 'Ticket % sin CI requiere motivo_sin_ci registrado', NEW.id
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_motivo_sin_ci ON ticket;
CREATE CONSTRAINT TRIGGER trg_validate_motivo_sin_ci
AFTER INSERT OR UPDATE ON ticket
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION fn_validate_motivo_sin_ci();

-- 2) Transiciones faltantes para los flujos de Fase 5 (todos los procesos)
INSERT INTO ticket_transicion (proceso_id, estado_origen_id, estado_destino_id, permiso_requerido)
SELECT p.id, eo.id, ed.id, 'atender'
FROM proceso p, ticket_estado eo, ticket_estado ed
WHERE (eo.codigo, ed.codigo) IN (
  ('nuevo','en_analisis'),
  ('nuevo','en_progreso'),
  ('reabierto','asignado'),
  ('reabierto','en_analisis'),
  ('reabierto','en_progreso'),
  ('asignado','en_progreso'),
  ('en_analisis','resuelto'),
  ('en_espera','en_progreso'),
  ('en_espera','resuelto')
)
ON CONFLICT (proceso_id, estado_origen_id, estado_destino_id) DO NOTHING;

COMMIT;