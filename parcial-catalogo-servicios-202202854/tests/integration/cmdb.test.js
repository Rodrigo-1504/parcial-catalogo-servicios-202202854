const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');

let tokenAdmin;

beforeAll(async () => {
  await pool.query(`DELETE FROM cmdb_relacion WHERE origen_ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'TEST_%')`);
  await pool.query(`DELETE FROM cmdb_ci WHERE codigo LIKE 'TEST_%'`);
  await pool.query(`DELETE FROM cmdb_clasificacion WHERE codigo LIKE 'TEST_%'`);
  const r = await request(app).post('/auth/login')
    .send({ usuario: 'admin', contraseña: 'adminDemo123' });
  tokenAdmin = r.body.token;
});

afterAll(async () => {
  const client = await pool.connect();
  try {
    await client.query(`SET session_replication_role = replica;`);
    try {
      await client.query(
        `DELETE FROM cmdb_relacion
          WHERE origen_ci_id  IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'TEST_%')
             OR destino_ci_id IN (SELECT id FROM cmdb_ci WHERE codigo LIKE 'TEST_%')`
      );
      await client.query(`DELETE FROM cmdb_ci WHERE codigo LIKE 'TEST_%'`);
      await client.query(`DELETE FROM cmdb_clasificacion WHERE codigo LIKE 'TEST_%'`);
    } finally {
      await client.query(`SET session_replication_role = DEFAULT;`);
    }
  } finally {
    client.release();
  }
  await pool.end();
});

async function crearClasifBase() {
  const { rows } = await pool.query(
    `SELECT id FROM cmdb_clasificacion WHERE codigo = 'TEST_HW' LIMIT 1`
  );
  if (rows[0]) return rows[0].id;

  const tipoId = (await pool.query(
    `SELECT id FROM cmdb_tipo_ci WHERE codigo = 'Hardware'`
  )).rows[0].id;

  const r = await request(app)
    .post('/admin/cmdb/clasificaciones')
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({ codigo: 'TEST_HW', nombre: 'Hardware de prueba', tipo_ci_id: tipoId });

  if (r.status !== 201) {
    throw new Error(`crearClasifBase falló: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return r.body.id;
}

async function crearCI(codigo, clasifId) {
  const r = await request(app)
    .post('/admin/cmdb/ci')
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({ codigo, nombre: `CI ${codigo}`, clasificacion_id: clasifId });
  if (r.status !== 201) {
    throw new Error(`crearCI(${codigo}) falló: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return r.body.id;
}

async function crearRel(origen, destino, tipo) {
  if (!Number.isInteger(origen) || !Number.isInteger(destino)) {
    throw new Error(`crearRel: ids inválidos (origen=${origen}, destino=${destino})`);
  }
  return request(app)
    .post('/admin/cmdb/relaciones')
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({ origen_ci_id: origen, destino_ci_id: destino, tipo_relacion: tipo });
}

// ============================================================
// P04 — Jerarquía CMDB: padre inexistente y ciclos
// ============================================================
describe('CMDB — clasificación', () => {
  test('rechaza padre inexistente', async () => {
    const tipoId = (await pool.query(`SELECT id FROM cmdb_tipo_ci WHERE codigo='Hardware'`)).rows[0].id;
    const r = await request(app)
      .post('/admin/cmdb/clasificaciones')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ codigo: 'TEST_ORPHAN', nombre: 'X', padre_id: 999999, tipo_ci_id: tipoId });
    expect(r.status).toBe(400);
    expect(r.body.message || r.body.error).toMatch(/Padre no existe/);
  });

  test('rechaza ciclo en clasificación', async () => {
    const a = await crearClasifBase();
    const b = await request(app)
      .post('/admin/cmdb/clasificaciones')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ codigo: 'TEST_HW_HIJO', nombre: 'Hijo', padre_id: a,
              tipo_ci_id: (await pool.query(`SELECT id FROM cmdb_tipo_ci WHERE codigo='Hardware'`)).rows[0].id });
    // Intentar poner A como hijo de B → ciclo
    const r = await request(app)
      .put(`/admin/cmdb/clasificaciones/${a}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ padre_id: b.body.id });
    expect(r.status).toBe(400);
    expect(r.body.message || r.body.error).toMatch(/Ciclo/);
  });
});

// ============================================================
// Aceptación — GRAFO SIN CICLO
// ============================================================
describe('CMDB — grafo sin ciclo', () => {
  test('cadena A→B→C depende_de: se acepta y el recorrido alcanza B y C', async () => {
    const cl = await crearClasifBase();
    const A = await crearCI('TEST_A', cl);
    const B = await crearCI('TEST_B', cl);
    const C = await crearCI('TEST_C', cl);
    expect((await crearRel(A, B, 'depende_de')).status).toBe(201);
    expect((await crearRel(B, C, 'depende_de')).status).toBe(201);

    const r = await request(app)
      .get(`/cmdb/ci/${A}/afectados`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(r.status).toBe(200);
    expect(r.body.cis_alcanzados).toBe(3);           // A, B, C
    expect(r.body.iteraciones).toBeGreaterThanOrEqual(3);
  });
});

// ============================================================
// Aceptación — GRAFO CON CICLO
// ============================================================
describe('CMDB — grafo con ciclo', () => {
  test('dependencia que cerraría ciclo dirigido se rechaza con 409', async () => {
    const cl = await crearClasifBase();
    const A = await crearCI('TEST_CA', cl);
    const B = await crearCI('TEST_CB', cl);
    expect((await crearRel(A, B, 'depende_de')).status).toBe(201);
    // B→A cerraría ciclo
    const r = await crearRel(B, A, 'depende_de');
    expect(r.status).toBe(409);
    expect(r.body.message || r.body.error).toMatch(/Ciclo/);
  });

  test('conectado_a admite ciclo y el recorrido TERMINA (Set de visitados)', async () => {
    const cl = await crearClasifBase();
    const A = await crearCI('TEST_LA', cl);
    const B = await crearCI('TEST_LB', cl);
    const C = await crearCI('TEST_LC', cl);
    expect((await crearRel(A, B, 'conectado_a')).status).toBe(201);
    expect((await crearRel(B, C, 'conectado_a')).status).toBe(201);
    expect((await crearRel(C, A, 'conectado_a')).status).toBe(201);   // ciclo permitido

    const r = await request(app)
      .get(`/cmdb/ci/${A}/afectados`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(r.status).toBe(200);
    expect(r.body.cis_alcanzados).toBe(3);           // A, B, C — no se cuelga
    // Si no hubiera visitados, este test haría timeout
  });
});

// ============================================================
// Consulta de un CI (clasificación, atributos, relaciones, servicios, historial)
// ============================================================
describe('CMDB — consulta completa', () => {
  test('GET /cmdb/ci/:id devuelve todas las secciones', async () => {
    const cl = await crearClasifBase();
    const A = await crearCI('TEST_FULL', cl);
    const r = await request(app)
      .get(`/cmdb/ci/${A}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(r.status).toBe(200);
    expect(r.body).toHaveProperty('ci');
    expect(r.body).toHaveProperty('clasificacion');
    expect(r.body).toHaveProperty('atributos');
    expect(r.body.relaciones).toEqual(expect.objectContaining({
      salientes: expect.any(Array),
      entrantes: expect.any(Array),
    }));
    expect(r.body).toHaveProperty('servicios');
    expect(r.body).toHaveProperty('historial');
  });
});