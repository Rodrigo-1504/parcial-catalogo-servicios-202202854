const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const ts = Date.now();
let consultaToken, consultaId;

beforeAll(async () => {
  const hash = await bcrypt.hash('c2pass1234', 10);
  const { rows: p } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ('c2_solo', $1, $2, $3, 'consulta', $4, 'activo') RETURNING id`,
    [`c2_${ts}`, `c2_${ts}@t.local`, hash, p[0].id]
  );
  consultaId = rows[0].id;
  consultaToken = (await request(app).post('/auth/login')
    .send({ usuario: `c2_${ts}`, contraseña: 'c2pass1234' })).body.token;
});

afterAll(async () => {
  await pool.query(`DELETE FROM sesion WHERE usuario_id = $1`, [consultaId]);
  await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [consultaId]);
  await pool.query(`DELETE FROM usuario WHERE id = $1`, [consultaId]);
  await pool.end();
});

test('P-C2: consulta sin rol_ticket NO accede a /indicadores/tablero', async () => {
  const r = await request(app).get('/indicadores/tablero')
    .set('Authorization', `Bearer ${consultaToken}`);
  expect(r.status).toBe(403);
});