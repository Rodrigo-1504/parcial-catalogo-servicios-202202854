-- Migración 012: permite bypass del trigger de bitácora con flag de sesión explícito.
-- Producción: el flag no se setea → trigger intacto.
-- Tests: usan SET LOCAL app.bitacora_cleanup = 'on' dentro de una transacción.
BEGIN;

CREATE OR REPLACE FUNCTION fn_prevent_bitacora_modification()
RETURNS TRIGGER AS $$
BEGIN
  IF current_setting('app.bitacora_cleanup', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'La bitácora es inmutable: no se permite % sobre ticket_bitacora', TG_OP;
END;
$$ LANGUAGE plpgsql;

COMMIT;