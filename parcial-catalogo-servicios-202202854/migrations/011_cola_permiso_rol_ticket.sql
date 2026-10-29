-- Migración 011: cola_permiso soporta rol base, rol_ticket y usuario (mutuamente excluyentes)
BEGIN;

ALTER TABLE cola_permiso
  ADD COLUMN IF NOT EXISTS rol_ticket_id INT REFERENCES rol_ticket(id) ON DELETE CASCADE;

ALTER TABLE cola_permiso DROP CONSTRAINT IF EXISTS cola_permiso_check;
ALTER TABLE cola_permiso ADD CONSTRAINT cola_permiso_check CHECK (
  (rol IS NOT NULL AND usuario_id IS NULL AND rol_ticket_id IS NULL) OR
  (rol IS NULL AND usuario_id IS NOT NULL AND rol_ticket_id IS NULL) OR
  (rol IS NULL AND usuario_id IS NULL AND rol_ticket_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cola_permiso_rol_ticket
  ON cola_permiso(cola_id, rol_ticket_id) WHERE rol_ticket_id IS NOT NULL;

COMMIT;