const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const ts = Date.now();
let adminToken, ticketId;

beforeAll(async () => {
  const { rows: exists } = await pool.query(`SELECT id FROM usuario WHERE login='admin' LIMIT 1`);
  if (!exists[0]) {
    const hash = await bcrypt.hash('adminDemo123', 10);
    const { rows: p } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
    await pool.query(
      `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
       VALUES ('Admin','admin','admin@c3.local',$1,'administrador',$2,'activo')`,
      [hash, p[0].id]
    );
  }
  const lr = await request(app).post('/auth/login').send({ usuario: 'admin', contraseña: 'adminDemo123' });
  adminToken = lr.body.token;

  const { rows } = await pool.query(
    `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
       servicio_n2_id, servicio_n1_id, tipo_ticket_id, proceso_id, cola_id,
       estado_id, canal_id, motivo_sin_ci)
     SELECT $1, 'C3-test',
       (SELECT id FROM usuario WHERE login='admin'),
       (SELECT id FROM usuario WHERE login='admin'),
       (SELECT id FROM servicio_n2 LIMIT 1),
       (SELECT id FROM servicio_n1 LIMIT 1),
       (SELECT id FROM tipo_ticket WHERE codigo='incidente'),
       (SELECT id FROM proceso WHERE codigo='incidentes'),
       (SELECT id FROM cola WHERE codigo='COLA-INCIDENTES'),
       (SELECT id FROM ticket_estado WHERE codigo='nuevo'),
       (SELECT id FROM ticket_canal WHERE codigo='portal'),
       'motivo c3' RETURNING id`,
    [`C3-${ts}`]
  );
  ticketId = rows[0].id;
});

afterAll(async () => {
  // Bypass del trigger de bitácora inmutable (mismo patrón que eventos-incidentes.test.js)
  const client = await pool.connect();
  try {
    await client.query(`SET session_replication_role = replica;`);
    await client.query(`DELETE FROM ticket_adjunto  WHERE ticket_id = $1`, [ticketId]);
    await client.query(`DELETE FROM ticket_bitacora WHERE ticket_id = $1`, [ticketId]);
    await client.query(`DELETE FROM ticket          WHERE id        = $1`, [ticketId]);
  } finally {
    await client.query(`SET session_replication_role = DEFAULT;`);
    client.release();
  }
  await pool.end();
});

test('P-C3: rechaza .exe disfrazado de application/pdf', async () => {
  const exeBytes = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'binary');
  const r = await request(app)
    .post(`/tickets/${ticketId}/adjuntos`)
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('archivo', exeBytes, { filename: 'evil.pdf', contentType: 'application/pdf' });

  expect(r.status).toBe(400);
  // El error handler global devuelve { error }, no { message }
  const msg = r.body?.message ?? r.body?.error ?? JSON.stringify(r.body);
  expect(msg).toMatch(/contenido real|magic|coincide/i);
});

test('P-C3b: acepta un PDF real', async () => {
  const realPdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n', 'binary'),
    Buffer.from('%\xE2\xE3\xCF\xD3\n', 'binary'),
    Buffer.from('1 0 obj<</Type/Catalog>>endobj\n%%EOF\n', 'binary'),
  ]);
  const r = await request(app)
    .post(`/tickets/${ticketId}/adjuntos`)
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('archivo', realPdf, { filename: 'doc.pdf', contentType: 'application/pdf' });

  expect(r.status).toBe(201);
});