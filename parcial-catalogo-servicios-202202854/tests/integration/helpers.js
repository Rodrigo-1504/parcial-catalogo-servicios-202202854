const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../../src/app');
const pool = require('../../src/config/database');

afterAll(async () => {
  await pool.end();
});

async function createTestContext() {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const company = (await pool.query(`INSERT INTO empresa (codigo, nombre)
    VALUES ($1, $2) RETURNING id`, [`T${suffix}`, 'Empresa de prueba'])).rows[0];
  const area = (await pool.query(`INSERT INTO area (empresa_id, codigo, nombre)
    VALUES ($1, $2, $3) RETURNING id`, [company.id, 'A', 'Área de prueba'])).rows[0];
  const department = (await pool.query(`INSERT INTO departamento (area_id, codigo, nombre)
    VALUES ($1, $2, $3) RETURNING id`, [area.id, 'D', 'Departamento de prueba'])).rows[0];
  const sections = await pool.query(`INSERT INTO seccion (departamento_id, codigo, nombre)
    VALUES ($1, 'SA', 'Sección A'), ($1, 'SB', 'Sección B') RETURNING id, codigo`, [department.id]);
  const sectionA = sections.rows.find((section) => section.codigo === 'SA');
  const sectionB = sections.rows.find((section) => section.codigo === 'SB');
  const positions = await pool.query(`INSERT INTO puesto (seccion_id, codigo, nombre)
    VALUES ($1, 'PA', 'Puesto A'), ($2, 'PB', 'Puesto B') RETURNING id, seccion_id`, [sectionA.id, sectionB.id]);
  const positionA = positions.rows.find((position) => position.seccion_id === sectionA.id);
  const positionB = positions.rows.find((position) => position.seccion_id === sectionB.id);
  const passwordHash = await bcrypt.hash('Test#Password2026', 4);
  const users = await pool.query(`INSERT INTO usuario
    (puesto_id, nombre, login, email, password_hash, rol, estado)
    VALUES
      ($1, 'Admin prueba', $3, $4, $6, 'administrador', 'activo'),
      ($1, 'Consulta prueba', $5, $7, $6, 'consulta', 'activo'),
      ($2, 'Inactivo prueba', $8, $9, $6, 'consulta', 'inactivo'),
      ($2, 'Usuario otra sección', $10, $11, $6, 'consulta', 'activo')
    RETURNING id, login, rol, estado`, [
    positionA.id,
    positionB.id,
    `admin${suffix}`,
    `admin${suffix}@test.local`,
    `consulta${suffix}`,
    passwordHash,
    `consulta${suffix}@test.local`,
    `inactivo${suffix}`,
    `inactivo${suffix}@test.local`,
    `otra${suffix}`,
    `otra${suffix}@test.local`
  ]);
  const n1 = (await pool.query(`INSERT INTO servicio_n1 (codigo, nombre, estado)
    VALUES ($1, 'Servicio de prueba', 'activo') RETURNING id, codigo`, [`T${suffix}.N1`])).rows[0];

  return {
    suffix, companyId: company.id, areaId: area.id, departmentId: department.id,
    sectionAId: sectionA.id, sectionBId: sectionB.id,
    positionAId: positionA.id, positionBId: positionB.id,
    admin: users.rows.find((user) => user.rol === 'administrador'),
    consultant: users.rows.find((user) => user.rol === 'consulta' && user.estado === 'activo'),
    inactive: users.rows.find((user) => user.estado === 'inactivo'),
    otherSectionUser: users.rows.find((user) => user.login.startsWith('otra')),
    n1
  };
}

async function login(login, password = 'Test#Password2026') {
  return request(app).post('/auth/login').send({ usuario: login, contraseña: password });
}

async function adminToken(context) {
  const response = await login(context.admin.login);
  if (response.status !== 200) throw new Error(`No se pudo autenticar admin test: ${response.status}`);
  return response.body.token;
}

async function cleanupTestContext(context) {
  if (!context) return;
  await pool.query(`DELETE FROM import_log WHERE n1_id = $1 OR n2_id IN
    (SELECT id FROM servicio_n2 WHERE n1_id = $1)`, [context.n1.id]);
  await pool.query('DELETE FROM servicio_n2 WHERE n1_id = $1', [context.n1.id]);
  await pool.query('DELETE FROM servicio_n1 WHERE id = $1', [context.n1.id]);
  await pool.query('DELETE FROM empresa WHERE id = $1', [context.companyId]);
}

async function cleanupImportedCatalog() {
  const ids = await pool.query(`SELECT id FROM servicio_n1 WHERE codigo LIKE 'SE.%'`);
  const n1Ids = ids.rows.map((row) => row.id);
  if (!n1Ids.length) return;
  const n2 = await pool.query('SELECT id FROM servicio_n2 WHERE n1_id = ANY($1::int[])', [n1Ids]);
  const n2Ids = n2.rows.map((row) => row.id);
  if (n2Ids.length) {
    await pool.query('DELETE FROM import_log WHERE n2_id = ANY($1::int[])', [n2Ids]);
    await pool.query('DELETE FROM mapeo_codigo WHERE n2_id = ANY($1::int[])', [n2Ids]);
    await pool.query('DELETE FROM mapeo_etiqueta WHERE n2_id = ANY($1::int[])', [n2Ids]);
    await pool.query('DELETE FROM servicio_n2 WHERE id = ANY($1::int[])', [n2Ids]);
  }
  await pool.query('DELETE FROM import_log WHERE n1_id = ANY($1::int[])', [n1Ids]);
  await pool.query('DELETE FROM mapeo_codigo WHERE n1_id = ANY($1::int[])', [n1Ids]);
  await pool.query('DELETE FROM mapeo_etiqueta WHERE n1_id = ANY($1::int[])', [n1Ids]);
  await pool.query('DELETE FROM servicio_n1 WHERE id = ANY($1::int[])', [n1Ids]);
}

module.exports = { app, pool, request, createTestContext, login, adminToken, cleanupTestContext, cleanupImportedCatalog };
