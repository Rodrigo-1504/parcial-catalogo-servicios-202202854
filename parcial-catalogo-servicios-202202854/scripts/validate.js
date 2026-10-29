#!/usr/bin/env node
/**
 * Valida integridad mínima de la BD activa (catalogo_db en normal, catalogo_test en tests).
 * Exit 0 si todo pasa, exit 1 si algo falla.
 *
 * Uso:
 *   docker compose exec app npm run validate
 *   docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run validate
 */
const pool = require('../src/config/database');

const checks = [
  // Migraciones
  { name: 'migraciones >= 17',            sql: 'SELECT COUNT(*)::int AS n FROM schema_migrations', min: 17 },

  // Catálogos base
  { name: 'proceso = 7',                  sql: 'SELECT COUNT(*)::int AS n FROM proceso WHERE activo = true', exact: 7 },
  { name: 'tipo_ticket = 6',              sql: 'SELECT COUNT(*)::int AS n FROM tipo_ticket WHERE activo = true', exact: 6 },
  { name: 'ticket_estado = 12',           sql: 'SELECT COUNT(*)::int AS n FROM ticket_estado WHERE activo = true', exact: 12 },
  { name: 'cola activa >= 7',             sql: 'SELECT COUNT(*)::int AS n FROM cola WHERE activo = true', min: 7 },
  { name: 'proceso_tipo_ticket >= 7',     sql: 'SELECT COUNT(*)::int AS n FROM proceso_tipo_ticket WHERE activo = true', min: 7 },

  // CMDB
  { name: 'cmdb_tipo_ci = 2',             sql: 'SELECT COUNT(*)::int AS n FROM cmdb_tipo_ci WHERE activo = true', exact: 2 },
  { name: 'cmdb_clasificacion >= 2',      sql: 'SELECT COUNT(*)::int AS n FROM cmdb_clasificacion WHERE activo = true', min: 2 },
  { name: 'cmdb_tipo_relacion >= 5',      sql: 'SELECT COUNT(*)::int AS n FROM cmdb_tipo_relacion WHERE activo = true', min: 5 },

  // Fase 8
  { name: 'nivel_soporte_config = 5',     sql: 'SELECT COUNT(*)::int AS n FROM nivel_soporte_config', exact: 5 },
  { name: 'faq_articulo >= 7',            sql: 'SELECT COUNT(*)::int AS n FROM faq_articulo WHERE publicado = true', min: 7 },

  // Cuenta demo
  { name: 'admin activo',                 sql: "SELECT COUNT(*)::int AS n FROM usuario WHERE login = 'admin' AND estado = 'activo'", exact: 1 },

  // Integridad referencial (0 huérfanos)
  { name: 'servicio_n2 con N1 válido',    sql: 'SELECT COUNT(*)::int AS n FROM servicio_n2 sn2 LEFT JOIN servicio_n1 sn1 ON sn1.id = sn2.n1_id WHERE sn1.id IS NULL', exact: 0 },
  { name: 'ticket con cola válida',       sql: 'SELECT COUNT(*)::int AS n FROM ticket t LEFT JOIN cola c ON c.id = t.cola_id WHERE c.id IS NULL', exact: 0 },
  { name: 'ticket con estado válido',     sql: 'SELECT COUNT(*)::int AS n FROM ticket t LEFT JOIN ticket_estado te ON te.id = t.estado_id WHERE te.id IS NULL', exact: 0 },
  { name: 'cmdb_ci con clasificación',    sql: 'SELECT COUNT(*)::int AS n FROM cmdb_ci ci LEFT JOIN cmdb_clasificacion cl ON cl.id = ci.clasificacion_id WHERE cl.id IS NULL', exact: 0 },

  // Invariantes de negocio
  { name: 'servicio_n2 con min > max',    sql: 'SELECT COUNT(*)::int AS n FROM servicio_n2 WHERE minimo IS NOT NULL AND maximo IS NOT NULL AND minimo > maximo', exact: 0 },
  { name: 'ticket sin CI sin motivo',     sql: "SELECT COUNT(*)::int AS n FROM ticket t WHERE NOT EXISTS (SELECT 1 FROM ticket_ci tc WHERE tc.ticket_id = t.id AND tc.activo = true) AND (t.motivo_sin_ci IS NULL OR TRIM(t.motivo_sin_ci) = '')", exact: 0 },
];

(async () => {
  let failed = 0;
  const results = [];
  for (const c of checks) {
    try {
      const { rows } = await pool.query(c.sql);
      const n = rows[0].n;
      const ok = c.exact !== undefined ? n === c.exact : n >= c.min;
      const sym = ok ? '✓' : '✗';
      const exp = c.exact !== undefined ? `= ${c.exact}` : `>= ${c.min}`;
      console.log(`  ${sym} ${c.name}: ${n} (${exp})`);
      results.push({ name: c.name, value: n, ok });
      if (!ok) failed++;
    } catch (e) {
      console.log(`  ✗ ${c.name}: ERROR ${e.message}`);
      results.push({ name: c.name, error: e.message, ok: false });
      failed++;
    }
  }
  await pool.end();
  console.log('');
  console.log(failed === 0
    ? `✓ Validación OK (${results.length} chequeos)`
    : `✗ Validación FALLÓ (${failed}/${results.length} chequeos)`);
  process.exit(failed > 0 ? 1 : 0);
})();