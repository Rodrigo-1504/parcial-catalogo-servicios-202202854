-- ============================================================
-- Migración 009: Seed 7 colas por defecto + permisos base
-- ============================================================
BEGIN;

INSERT INTO cola (codigo, nombre, descripcion, proceso_id, nivel_soporte, ordenamiento_id, objetivo_primera_atencion_min, objetivo_resolucion_min)
SELECT 'COLA-' || UPPER(p.codigo),
       'Cola de ' || p.nombre,
       'Cola por defecto del proceso ' || p.nombre,
       p.id, 1, co.id, 60, 480
FROM proceso p
CROSS JOIN cola_ordenamiento co
WHERE co.codigo = 'prioridad_antiguedad'
ON CONFLICT (codigo) DO NOTHING;

-- administrador: todo
INSERT INTO cola_permiso (cola_id, rol, puede_consultar, puede_atender, puede_transferir, puede_aprobar, puede_administrar)
SELECT c.id, 'administrador'::rol_enum, true, true, true, true, true
FROM cola c
WHERE NOT EXISTS (SELECT 1 FROM cola_permiso cp WHERE cp.cola_id=c.id AND cp.rol='administrador');

-- consulta: solo lectura (política: no se eleva por pertenecer a la cola)
INSERT INTO cola_permiso (cola_id, rol, puede_consultar, puede_atender, puede_transferir, puede_aprobar, puede_administrar)
SELECT c.id, 'consulta'::rol_enum, true, false, false, false, false
FROM cola c
WHERE NOT EXISTS (SELECT 1 FROM cola_permiso cp WHERE cp.cola_id=c.id AND cp.rol='consulta');

COMMIT;