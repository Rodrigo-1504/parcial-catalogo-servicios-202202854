const { beforeEach, afterEach, describe, expect, test } = require('@jest/globals');
const { app, pool, request, createTestContext, adminToken, cleanupTestContext } = require('./helpers');

let context;
let token;

beforeEach(async () => {
  context = await createTestContext();
  token = await adminToken(context);
});

afterEach(async () => {
  await cleanupTestContext(context);
});

function n2Payload(context, suffix) {
  return {
    codigo_n2: `${context.n1.codigo}.${suffix}`,
    nombre_n2: `Servicio de catálogo ${suffix}`,
    n1_id: context.n1.id,
    clase: 'RECURRENTE',
    criticidad: 'High',
    tipo: 'Backend',
    estado: true
  };
}

describe('Catálogo N1/N2', () => {
  test('P09: rechaza mínimo mayor que máximo al crear N2', async () => {
    const result = await request(app).post('/admin/servicios-n2')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...n2Payload(context, '09'), minimo: 100, maximo: 50 });
    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/mínimo/i);
  });

  test('P10: combina filtros y pagina los resultados N2', async () => {
    const categories = await pool.query(`SELECT
      (SELECT id FROM cat_clase WHERE nombre = 'RECURRENTE') AS recurrente,
      (SELECT id FROM cat_clase WHERE nombre = 'A DEMANDA') AS a_demanda,
      (SELECT id FROM cat_criticidad WHERE nombre = 'High') AS high,
      (SELECT id FROM cat_criticidad WHERE nombre = 'Normal') AS normal,
      (SELECT id FROM cat_tipo WHERE nombre = 'Back End') AS backend`);
    const ids = categories.rows[0];
    for (let index = 1; index <= 30; index += 1) {
      const matching = index % 2 === 0;
      await pool.query(`INSERT INTO servicio_n2
        (n1_id, codigo, nombre, clase_id, criticidad_id, tipo_id, estado)
        VALUES ($1, $2, $3, $4, $5, $6, 'activo')`, [
        context.n1.id,
        `${context.n1.codigo}.${String(index).padStart(2, '0')}`,
        `Servicio de prueba ${index}`,
        matching ? ids.recurrente : ids.a_demanda,
        matching ? ids.high : ids.normal,
        ids.backend
      ]);
    }

    const headers = { Authorization: `Bearer ${token}` };
    const filtered = await request(app)
      .get(`/catalogo/servicios-n2?n1_id=${context.n1.id}&clase=RECURRENTE&criticidad=High&tipo=Backend&estado=true`)
      .set(headers);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(15);
    expect(filtered.body.servicios).toHaveLength(15);
    expect(filtered.body.servicios.every((service) => service.clase === 'RECURRENTE')).toBe(true);
    const detail = await request(app)
      .get(`/catalogo/servicios-n2/${filtered.body.servicios[0].id}`)
      .set(headers);
    expect(detail.status).toBe(200);
    expect(detail.body.n1.codigo).toBe(context.n1.codigo);

    const thirdPage = await request(app)
      .get(`/catalogo/servicios-n2?n1_id=${context.n1.id}&page=3&limit=10&estado=ambos`)
      .set(headers);
    expect(thirdPage.status).toBe(200);
    expect(thirdPage.body.total).toBe(30);
    expect(thirdPage.body.pagina).toBe(3);
    expect(thirdPage.body.limite).toBe(10);
    expect(thirdPage.body.servicios).toHaveLength(10);
  });

  test('P11: rechaza PATCH con usuario de otra sección', async () => {
    const created = await request(app).post('/admin/servicios-n2')
      .set('Authorization', `Bearer ${token}`)
      .send(n2Payload(context, '11'));
    expect(created.status).toBe(201);

    const assigned = await request(app)
      .patch(`/admin/servicios-n2/${created.body.id}/responsables`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seccion_id: context.sectionAId, usuario_id: context.otherSectionUser.id });
    expect(assigned.status).toBe(400);
  });
});
