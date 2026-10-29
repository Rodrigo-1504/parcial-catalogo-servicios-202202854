const { execSync } = require('child_process');
const path = require('path');
const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const ROOT = path.join(__dirname, '..', '..');
const SEED = 42;
const TARGET = 5000;

let token;

async function ensureAdmin() {
  const { rows } = await pool.query(`SELECT id FROM usuario WHERE login='admin' LIMIT 1`);
  if (rows[0]) return;
  const hash = await bcrypt.hash('adminDemo123', 10);
  let { rows: p } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
  if (!p[0]) {
    const e = (await pool.query(`INSERT INTO empresa (codigo,nombre) VALUES ('P16-EMP','EI') ON CONFLICT DO NOTHING RETURNING id`));
    const eid = e.rows[0]?.id || (await pool.query(`SELECT id FROM empresa WHERE codigo='P16-EMP'`)).rows[0].id;
    const a = (await pool.query(`INSERT INTO area (empresa_id,codigo,nombre) VALUES ($1,'P16-A','A') ON CONFLICT DO NOTHING RETURNING id`, [eid]));
    const aid = a.rows[0]?.id || (await pool.query(`SELECT id FROM area WHERE codigo='P16-A'`)).rows[0].id;
    const d = (await pool.query(`INSERT INTO departamento (area_id,codigo,nombre) VALUES ($1,'P16-D','D') ON CONFLICT DO NOTHING RETURNING id`, [aid]));
    const did = d.rows[0]?.id || (await pool.query(`SELECT id FROM departamento WHERE codigo='P16-D'`)).rows[0].id;
    const s = (await pool.query(`INSERT INTO seccion (departamento_id,codigo,nombre) VALUES ($1,'P16-S','S') ON CONFLICT DO NOTHING RETURNING id`, [did]));
    const sid = s.rows[0]?.id || (await pool.query(`SELECT id FROM seccion WHERE codigo='P16-S'`)).rows[0].id;
    ({ rows: p } = await pool.query(`INSERT INTO puesto (seccion_id,codigo,nombre) VALUES ($1,'P16-P','P') RETURNING id`, [sid]));
  }
  await pool.query(
    `INSERT INTO usuario (nombre,login,email,password_hash,rol,puesto_id,estado)
     VALUES ('Admin','admin','admin@x.local',$1,'administrador',$2,'activo')
     ON CONFLICT (login) DO NOTHING`,
    [hash, p[0].id]
  );
}

// Medición: process.hrtime.bigint() → ms con decimales
async function timed(fn) {
  const t0 = process.hrtime.bigint();
  const out = await fn();
  const t1 = process.hrtime.bigint();
  return { out, ms: Number(t1 - t0) / 1e6 };
}

beforeAll(async () => {
  // Garantizar 5000 (idempotente)
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM cmdb_ci WHERE codigo LIKE $1`,
    [`GEN-${SEED}-%`]
  );
  if (rows[0].n < TARGET) {
    console.log(`[P16] Generando ${TARGET} CIs...`);
    execSync('node scripts/generateCmdb.js', {
      cwd: ROOT, stdio: 'inherit',
      env: { ...process.env, SEED: String(SEED), CMDB_DEVICES: String(TARGET) },
    });
  }

  await ensureAdmin();
  const lr = await request(app).post('/auth/login').send({ usuario: 'admin', contraseña: 'adminDemo123' });
  token = lr.body.token;
}, 300000);

describe('P16 — paginación y filtros con 5000 CIs (tiempos reales)', () => {
  test('total = al menos 5000 CIs generados', async () => {
    const r = await request(app).get('/cmdb/ci?limit=20&page=1').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThanOrEqual(TARGET);
    expect(r.body.items.length).toBe(20);
  });

  test('page=2 devuelve los siguientes 20 sin solapamiento', async () => {
    const p1 = await request(app).get('/cmdb/ci?limit=20&page=1').set('Authorization', `Bearer ${token}`);
    const p2 = await request(app).get('/cmdb/ci?limit=20&page=2').set('Authorization', `Bearer ${token}`);
    const ids1 = p1.body.items.map(i => i.id);
    const ids2 = p2.body.items.map(i => i.id);
    expect(ids1.length).toBe(20);
    expect(ids2.length).toBe(20);
    expect(ids1.some(id => ids2.includes(id))).toBe(false);
  });

  test('filtro por clasificacion_id reduce el total', async () => {
    const cl = (await pool.query(`SELECT id FROM cmdb_clasificacion WHERE activo = true LIMIT 1`)).rows[0];
    const r = await request(app).get(`/cmdb/ci?clasificacion_id=${cl.id}&limit=10`).set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThan(0);
    expect(r.body.total).toBeLessThanOrEqual(5000);
    expect(r.body.items.length).toBe(10);
  });

  test('search por código exacto devuelve el CI', async () => {
    const { rows } = await pool.query(
      `SELECT codigo FROM cmdb_ci WHERE codigo LIKE $1 LIMIT 1`,
      [`GEN-${SEED}-%`]
    );
    const codigo = rows[0].codigo;
    const r = await request(app).get(`/cmdb/ci?search=${encodeURIComponent(codigo)}&limit=5`).set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThanOrEqual(1);
    expect(r.body.items.some(i => i.codigo === codigo)).toBe(true);
  });

  test('mediciones de tiempo reales sobre 5000 CIs (impresas en stdout)', async () => {
    const escenarios = [
      { label: 'page=1 limit=20 sin filtro',     url: '/cmdb/ci?limit=20&page=1' },
      { label: 'page=100 limit=20 sin filtro',   url: '/cmdb/ci?limit=20&page=100' },
      { label: 'page=1 limit=100 sin filtro',    url: '/cmdb/ci?limit=100&page=1' },
      { label: 'search por código',              url: `/cmdb/ci?search=GEN-${SEED}-000100&limit=20` },
    ];

    console.log('\n=== P16 — tiempos medidos (ms) ===');
    const results = [];
    for (const esc of escenarios) {
      // Calentamiento (una llamada previa, no se mide)
      await request(app).get(esc.url).set('Authorization', `Bearer ${token}`);

      // Medición (3 corridas, promediamos)
      const samples = [];
      for (let i = 0; i < 3; i++) {
        const { ms } = await timed(() =>
          request(app).get(esc.url).set('Authorization', `Bearer ${token}`)
        );
        samples.push(ms);
      }
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const min = Math.min(...samples);
      const max = Math.max(...samples);
      console.log(`  ${esc.label}: avg=${avg.toFixed(1)}ms min=${min.toFixed(1)}ms max=${max.toFixed(1)}ms`);
      results.push({ scenario: esc.label, avg_ms: +avg.toFixed(1), min_ms: +min.toFixed(1), max_ms: +max.toFixed(1) });
    }
    console.log('=== fin P16 ===\n');

    // Sanity: cada request responde en menos de 2s (detecta regresiones graves).
    // NO se afirma un SLA de performance — solo un umbral de cordura.
    for (const r of results) {
      expect(r.avg_ms).toBeLessThan(2000);
    }
  }, 60000);
});


afterAll(async () => {
    await pool.end();
});