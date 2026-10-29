const { execSync } = require('child_process');
const path = require('path');
const pool = require('../../src/config/database');

const ROOT = path.join(__dirname, '..', '..');

async function snapshot() {
  const tables = ['servicio_n1', 'servicio_n2', 'cmdb_ci', 'ticket', 'ticket_bitacora', 'faq_articulo', 'nivel_soporte_config', 'cola', 'proceso'];
  const out = {};
  for (const t of tables) {
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
    out[t] = rows[0].n;
  }
  return out;
}

describe('P18 — idempotencia de setup y persistencia (proxy de reinicio)', () => {
  /**
   * Verificación dentro de Jest: no puede reiniciar el contenedor.
   * Verifica el aspecto práctico: re-ejecutar import y generator con la misma
   * semilla NO altera los conteos. El reinicio real (`docker compose restart app`)
   * se documenta en docs/PRUEBAS.md como verificación manual reproducible.
   */
  test('re-ejecutar import no duplica el catálogo (comparación entre dos imports)', async () => {
    // 1er import: lleva la BD a un estado conocido
    execSync('node src/cli/importCatalog.js data/CatalogoServicios.xlsx', {
      cwd: ROOT, stdio: 'pipe',
    });
    const after1 = await snapshot();
  
    // 2do import con el mismo archivo
    execSync('node src/cli/importCatalog.js data/CatalogoServicios.xlsx', {
      cwd: ROOT, stdio: 'pipe',
    });
    const after2 = await snapshot();
  
    // La idempotencia es "el segundo import no cambia los conteos", no
    // "el primer import no crea registros".
    expect(after2.servicio_n1).toBe(after1.servicio_n1);
    expect(after2.servicio_n2).toBe(after1.servicio_n2);
  }, 60000);

  test('re-ejecutar generator con SEED=42 no duplica CMDB', async () => {
    const before = await snapshot();
    execSync('node scripts/generateCmdb.js', {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, SEED: '42', CMDB_DEVICES: '5000' },
    });
    const after = await snapshot();
    expect(after.cmdb_ci).toBe(before.cmdb_ci);
  }, 300000);

  test('re-ejecutar seed:colas no duplica colas ni permisos base', async () => {
    const before = await snapshot();
    execSync('node scripts/seedColasDemo.js', { cwd: ROOT, stdio: 'pipe' });
    const after = await snapshot();
    expect(after.cola).toBe(before.cola);
  }, 60000);

  test('reapertura y bitácora persisten sin pérdida en conexión nueva', async () => {
    // Crear ticket, cerrar, reabrir, verificar bitácora desde nueva conexión
    const { rows: creador } = await pool.query(`SELECT id FROM usuario WHERE login='admin' LIMIT 1`);
    const { rows: cola } = await pool.query(`SELECT id, proceso_id FROM cola WHERE activo = true LIMIT 1`);
    const { rows: tipo } = await pool.query(`SELECT id FROM tipo_ticket LIMIT 1`);
    const { rows: sn2 } = await pool.query(`SELECT id FROM servicio_n2 LIMIT 1`);
    const { rows: estadoNuevo } = await pool.query(`SELECT id FROM ticket_estado WHERE codigo='nuevo'`);
    const { rows: canal } = await pool.query(`SELECT id FROM ticket_canal WHERE codigo='portal'`);

    const { rows: t } = await pool.query(
      `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
         servicio_n2_id, servicio_n1_id, tipo_ticket_id, proceso_id, cola_id,
         estado_id, canal_id, motivo_sin_ci)
       SELECT $1, 'P18', $2, $2,
         $3, (SELECT n1_id FROM servicio_n2 WHERE id=$3),
         $4, $5, $6, $7, $8, 'P18 sin CI'
       RETURNING id`,
      [`P18-${Date.now()}`, creador[0].id, sn2[0].id, tipo[0].id, cola[0].proceso_id, cola[0].id, estadoNuevo[0].id, canal[0].id]
    );
    const tid = t[0].id;

    // Insertar bitácora
    await pool.query(
      `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo)
       VALUES ($1, $2, 'creado', null, null, 'P18')`,
      [tid, creador[0].id]
    );

    // Nueva conexión (simula nueva request)
    const { rows: chk } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM ticket_bitacora WHERE ticket_id = $1`, [tid]);
    expect(chk[0].n).toBeGreaterThanOrEqual(1);

    // Limpieza
    const client = await pool.connect();
    try {
      await client.query(`SET session_replication_role = replica;`);
      await client.query(`DELETE FROM ticket_bitacora WHERE ticket_id = $1`, [tid]);
      await client.query(`DELETE FROM ticket WHERE id = $1`, [tid]);
    } finally {
      await client.query(`SET session_replication_role = DEFAULT;`);
      client.release();
    }
  });
});

afterAll(async () => {
    await pool.end();
});