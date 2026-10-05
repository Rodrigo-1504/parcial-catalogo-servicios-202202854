const { beforeEach, afterEach, describe, expect, test } = require('@jest/globals');
const { app, request, createTestContext, login, cleanupTestContext } = require('./helpers');

let context;

beforeEach(async () => {
  context = await createTestContext();
});

afterEach(async () => {
  await cleanupTestContext(context);
});

describe('Autenticación y autorización', () => {
  test('P01: acepta credenciales válidas y rechaza credenciales inválidas', async () => {
    const valid = await login(context.consultant.login);
    expect(valid.status).toBe(200);
    expect(typeof valid.body.token).toBe('string');

    const invalid = await login(context.consultant.login, 'incorrecta');
    expect(invalid.status).toBe(401);
  });

  test('P02: rechaza solicitudes sin token, tokens revocados y usuarios inactivos', async () => {
    expect((await request(app).get('/me')).status).toBe(401);

    const activeLogin = await login(context.consultant.login);
    const logout = await request(app).post('/auth/logout')
      .set('Authorization', `Bearer ${activeLogin.body.token}`);
    expect(logout.status).toBe(200);
    expect((await request(app).get('/me')
      .set('Authorization', `Bearer ${activeLogin.body.token}`)).status).toBe(401);

    expect((await login(context.inactive.login)).status).toBe(401);
  });

  test('P03: rol consulta puede leer y no puede modificar servicios', async () => {
    const auth = await login(context.consultant.login);
    const token = auth.body.token;
    const denied = await request(app).post('/admin/servicios-n1')
      .set('Authorization', `Bearer ${token}`)
      .send({ codigo: `X${context.suffix}`, nombre: 'No permitido', estado: true });
    expect(denied.status).toBe(403);

    const readable = await request(app).get('/catalogo/servicios-n1')
      .set('Authorization', `Bearer ${token}`);
    expect(readable.status).toBe(200);
    expect(Array.isArray(readable.body)).toBe(true);
  });
});
