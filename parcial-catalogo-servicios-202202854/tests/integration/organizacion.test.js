const { beforeEach, afterEach, describe, expect, test } = require('@jest/globals');
const { app, pool, request, createTestContext, adminToken, cleanupTestContext } = require('./helpers');

let context;
let token;
let createdCompanyId;

beforeEach(async () => {
  context = await createTestContext();
  token = await adminToken(context);
  createdCompanyId = null;
});

afterEach(async () => {
  if (createdCompanyId) await pool.query('DELETE FROM empresa WHERE id = $1', [createdCompanyId]);
  await cleanupTestContext(context);
});

describe('Organización', () => {
  test('P04: crea la jerarquía hasta usuario mediante la API', async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const company = await request(app).post('/admin/empresas').set(headers)
      .send({ codigo: `ORG${context.suffix}`, nombre: 'Empresa API' });
    expect(company.status).toBe(201);
    createdCompanyId = company.body.id;

    const area = await request(app).post('/admin/areas').set(headers)
      .send({ empresa_id: company.body.id, codigo: 'A1', nombre: 'Área API' });
    expect(area.status).toBe(201);

    const department = await request(app).post('/admin/departamentos').set(headers)
      .send({ area_id: area.body.id, codigo: 'D1', nombre: 'Departamento API' });
    expect(department.status).toBe(201);

    const section = await request(app).post('/admin/secciones').set(headers)
      .send({ departamento_id: department.body.id, codigo: 'S1', nombre: 'Sección API' });
    expect(section.status).toBe(201);

    const position = await request(app).post('/admin/puestos').set(headers)
      .send({ seccion_id: section.body.id, codigo: 'P1', nombre: 'Puesto API' });
    expect(position.status).toBe(201);

    const user = await request(app).post('/admin/usuarios').set(headers)
      .send({ nombre: 'Usuario API', login: `usr${context.suffix}`, email: `usr${context.suffix}@test.local`, contraseña: 'Test#Password2026', rol: 'consulta', puesto_id: position.body.id });
    expect(user.status).toBe(201);
    expect(user.body.puesto_id).toBe(position.body.id);
    expect(user.body.password_hash).toBeUndefined();
  });

  test('P05: rechaza códigos duplicados y referencias inexistentes con mensajes claros', async () => {
    const duplicate = await request(app).post('/admin/areas')
      .set('Authorization', `Bearer ${token}`)
      .send({ empresa_id: context.companyId, codigo: 'A', nombre: 'Área duplicada' });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error).toMatch(/código/i);

    const missingParent = await request(app).post('/admin/areas')
      .set('Authorization', `Bearer ${token}`)
      .send({ empresa_id: 2147483000, codigo: 'MISS', nombre: 'Huérfana' });
    expect(missingParent.status).toBe(404);
  });
});
