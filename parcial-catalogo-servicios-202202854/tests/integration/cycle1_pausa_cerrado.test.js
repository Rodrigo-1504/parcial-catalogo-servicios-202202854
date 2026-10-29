const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const ts = Date.now();
let adminToken, ticketId;

beforeAll(async () => {
  // Asegurar admin
  const { rows: exists } = await pool.query(`SELECT id FROM usuario WHERE login='admin' LIMIT 1`);
  if (!exists[0]) {
    const hash = await bcrypt.hash('adminDemo123', 10);
    const { rows: p } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
    await pool.query(
      `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
       VALUES ('Admin','admin','admin@c1.local',$1,'administrador',$2,'activo')`,
      [hash, p[0].id]
    );
  }
  const lr = await request(app).post('/auth/login').send({ usuario: 'admin', contraseña: 'adminDemo123' });
  adminToken = lr.body.token;

  const { rows } = await pool.query(
    `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
       servicio_n2_id, servicio_n1_id, tipo_ticket_id, proceso_id, cola_id,
       estado_id, canal_id, motivo_sin_ci, fecha_creacion, fecha_resolucion, fecha_cierre)
     SELECT $1, 'C1-test',
       (SELECT id FROM usuario WHERE login='admin'),
       (SELECT id FROM usuario WHERE login='admin'),
       (SELECT id FROM servicio_n2 LIMIT 1),
       (SELECT id FROM servicio_n1 LIMIT 1),
       (SELECT id FROM tipo_ticket WHERE codigo='incidente'),
       (SELECT id FROM proceso WHERE codigo='incidentes'),
       (SELECT id FROM cola WHERE codigo='COLA-INCIDENTES'),
       (SELECT id FROM ticket_estado WHERE codigo='cerrado'),
       (SELECT id FROM ticket_canal WHERE codigo='portal'),
       'motivo c1',
       now() - interval '2 hour', now() - interval '1 hour', now() - interval '30 minutes'
     RETURNING id`,
    [`C1-${ts}`]
  );
  ticketId = rows[0].id;
});

afterAll(async () => {
  await pool.query(`DELETE FROM ticket_bitacora WHERE ticket_id = $1`, [ticketId]);
  await pool.query(`DELETE FROM ticket_pausa WHERE ticket_id = $1`, [ticketId]);
  await pool.query(`DELETE FROM ticket WHERE id = $1`, [ticketId]);
  await pool.end();
});

test('P-C1: no se puede pausar un ticket cerrado', async () => {
  const r = await request(app).post(`/tickets/${ticketId}/pausar`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ motivo: 'test' });
  expect(r.status).toBe(400);
  expect(r.body.message).toMatch(/estado final/i);
});

test('P-C1b: no se puede reanudar un ticket cerrado', async () => {
  const r = await request(app).post(`/tickets/${ticketId}/reanudar`)
    .set('Authorization', `Bearer ${adminToken}`);
  expect(r.status).toBe(400);
  expect(r.body.message).toMatch(/estado final/i);
});