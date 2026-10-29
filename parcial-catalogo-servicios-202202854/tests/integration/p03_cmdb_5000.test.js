const { execSync } = require('child_process');
const path = require('path');
const pool = require('../../src/config/database');

const ROOT = path.join(__dirname, '..', '..');
const SEED = 42;
const TARGET = 5000;

function generar(seed, count) {
  execSync(`node scripts/generateCmdb.js`, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, SEED: String(seed), CMDB_DEVICES: String(count) },
  });
}

describe('P03 — carga de 5000 dispositivos CMDB únicos (idempotente)', () => {
  beforeAll(async () => {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM cmdb_ci WHERE codigo LIKE $1`,
      [`GEN-${SEED}-%`]
    );
    if (rows[0].n < TARGET) {
      console.log(`[P03] Generando ${TARGET} CIs con SEED=${SEED} (primera vez, puede tardar)...`);
      generar(SEED, TARGET);
    } else {
      console.log(`[P03] ${rows[0].n} CIs ya presentes, se omite generación`);
    }
  }, 300000);

  test(`existen al menos ${TARGET} CIs con SEED=${SEED}`, async () => {
    const { rows } = await pool.query(
      `SELECT COUNT(DISTINCT codigo)::int AS n FROM cmdb_ci WHERE codigo LIKE $1`,
      [`GEN-${SEED}-%`]
    );
    expect(rows[0].n).toBeGreaterThanOrEqual(TARGET);
  });

  test('todos los CIs tienen clasificación, tipo y estado coherente', async () => {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n
         FROM cmdb_ci ci
         JOIN cmdb_clasificacion cl ON cl.id = ci.clasificacion_id
         JOIN cmdb_tipo_ci t ON t.id = cl.tipo_ci_id
        WHERE ci.codigo LIKE $1 AND ci.activo = true AND ci.nombre <> ''`,
      [`GEN-${SEED}-%`]
    );
    expect(rows[0].n).toBeGreaterThanOrEqual(TARGET);
  });

  test('la segunda ejecución del generador NO duplica', async () => {
    const { rows: before } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM cmdb_ci WHERE codigo LIKE $1`,
      [`GEN-${SEED}-%`]
    );
    generar(SEED, TARGET);   // re-ejecución con misma semilla
    const { rows: after } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM cmdb_ci WHERE codigo LIKE $1`,
      [`GEN-${SEED}-%`]
    );
    expect(after[0].n).toBe(before[0].n);
  }, 300000);

  test('existe al menos un CI de tipo Hardware y uno de tipo Software', async () => {
    const { rows } = await pool.query(
      `SELECT t.codigo, COUNT(*)::int AS n
         FROM cmdb_ci ci
         JOIN cmdb_clasificacion cl ON cl.id = ci.clasificacion_id
         JOIN cmdb_tipo_ci t ON t.id = cl.tipo_ci_id
        WHERE ci.codigo LIKE $1
        GROUP BY t.codigo`,
      [`GEN-${SEED}-%`]
    );
    const map = Object.fromEntries(rows.map(r => [r.codigo, r.n]));
    expect(map['Hardware']).toBeGreaterThan(0);
    expect(map['Software']).toBeGreaterThan(0);
  });
});

afterAll(async () => {
    await pool.end();
});