#!/usr/bin/env node
/**
 * Elimina los CIs generados por scripts/generateCmdb.js (codigo LIKE 'GEN-%').
 * NUNCA se ejecuta desde docker compose up ni npm run migrate.
 *
 * Uso:
 *   CONFIRM=yes node scripts/cleanCmdbGenerated.js
 *   node scripts/cleanCmdbGenerated.js --yes
 */
const pool = require('../src/config/database');

async function main() {
  const confirm = process.argv.includes('--yes') || process.env.CONFIRM === 'yes';
  if (!confirm) {
    console.error('Este script elimina CIs generados (codigo LIKE \'GEN-%\').');
    console.error('Ejecutar con --yes o CONFIRM=yes para confirmar.');
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    // Orden FK-safe
    const t1 = await client.query(
      `DELETE FROM ticket_ci
       WHERE ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'GEN-%')`
    );
    const t2 = await client.query(
      `DELETE FROM cmdb_relacion
       WHERE origen_ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'GEN-%')
          OR destino_ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'GEN-%')`
    );
    const t3 = await client.query(
      `DELETE FROM cmdb_atributo_valor
       WHERE ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'GEN-%')`
    );
    const t4 = await client.query(
      `DELETE FROM cmdb_ci WHERE codigo LIKE 'GEN-%'`
    );
    console.log(
      `Eliminados: ${t4.rowCount} CIs, ${t3.rowCount} atributos, ` +
      `${t2.rowCount} relaciones, ${t1.rowCount} vínculos ticket-CI`
    );
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();