-- Migración 018: sesion.token pasa de VARCHAR(255) a TEXT.
-- Motivo: JWT con jti (UUID) + payload de login/rol alcanza ~250–260 chars,
-- superando el límite de 255 e impidiendo registrar la sesión.
-- TEXT no tiene límite práctico; UNIQUE sobre TEXT funciona normal en PostgreSQL
-- (btree, límite por índice ~2700 bytes, muy por encima de un JWT).
BEGIN;

ALTER TABLE sesion ALTER COLUMN token TYPE TEXT;

COMMIT;