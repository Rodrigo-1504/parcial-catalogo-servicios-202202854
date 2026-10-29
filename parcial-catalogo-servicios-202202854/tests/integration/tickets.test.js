const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const PWD = 'test12345';
const ts = Date.now();
const errMsg = (b) => (b && (b.message || b.error || b.detail)) || JSON.stringify(b);

let adminToken, solToken, agToken;
let adminId, solId, agId, colaId, servicioN1Id, servicioN2Id;
let tipoId, canalId, prioridadId, ciId;
let seccionId;

// ============================================================
// Helpers idempotentes (crean lo que falte, no rompen si existe)
// ============================================================
async function ensureHierarchy() {
  const { rows: e } = await pool.query(
    `INSERT INTO empresa (codigo, nombre) VALUES ('T-EMP', 'Empresa Test')
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`
  );
  const { rows: a } = await pool.query(
    `INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1, 'T-AREA', 'Área Test')
     ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [e[0].id]
  );
  const { rows: d } = await pool.query(
    `INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1, 'T-DEPTO', 'Depto Test')
     ON CONFLICT (area_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [a[0].id]
  );
  const { rows: s } = await pool.query(
    `INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1, 'T-SECC', 'Sección Test')
     ON CONFLICT (departamento_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [d[0].id]
  );
  const { rows: p } = await pool.query(
    `INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1, 'T-PUESTO', 'Puesto Test')
     ON CONFLICT (seccion_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [s[0].id]
  );
  return { empresaId: e[0].id, areaId: a[0].id, deptoId: d[0].id, seccionId: s[0].id, puestoId: p[0].id };
}

async function ensureAdmin(puestoId) {
  const hash = await bcrypt.hash('adminDemo123', 10);
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ('Admin Test', 'admin', 'admin@test.local', $1, 'administrador', $2, 'activo')
     ON CONFLICT (login) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           rol = 'administrador',
           estado = 'activo'
     RETURNING id`,
    [hash, puestoId]
  );
  return rows[0].id;
}

async function crearUsuario(login, rol, rolesTicket, puestoId) {
  const hash = await bcrypt.hash(PWD, 10);
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ($1, $2, $3, $4, $5, $6, 'activo') RETURNING id`,
    [login, login, `${login}@t.local`, hash, rol, puestoId]
  );
  for (const codigo of rolesTicket) {
    await pool.query(
      `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
       SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo = $2
       ON CONFLICT (usuario_id, rol_ticket_id) DO UPDATE SET activo = true`,
      [rows[0].id, codigo]
    );
  }
  return rows[0].id;
}

async function ensureServicio(seccionId) {
  const { rows: n1 } = await pool.query(
    `INSERT INTO servicio_n1 (codigo, nombre) VALUES ('TEST-N1', 'Servicio N1 prueba')
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`
  );
  const { rows: n2 } = await pool.query(
    `INSERT INTO servicio_n2 (n1_id, codigo, nombre, estado, seccion_responsable_id)
     VALUES ($1, 'TEST-N2', 'Servicio N2 prueba', 'activo', $2)
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [n1[0].id, seccionId]
  );
  return { n1Id: n1[0].id, n2Id: n2[0].id };
}

async function login(loginName) {
  const r = await request(app).post('/auth/login').send({ usuario: loginName, contraseña: PWD });
  return r.body.token;
}

// ============================================================
// Setup
// ============================================================
beforeAll(async () => {
  const h = await ensureHierarchy();
  seccionId = h.seccionId;

  adminId = await ensureAdmin(h.puestoId);
  solId = await crearUsuario(`t_sol_${ts}`, 'consulta', [], h.puestoId);
  agId  = await crearUsuario(`t_ag_${ts}`,  'consulta', ['agente'], h.puestoId);

  const svc = await ensureServicio(h.seccionId);
  servicioN1Id = svc.n1Id;
  servicioN2Id = svc.n2Id;

  const { rows: colaRows } = await pool.query(
    `SELECT c.id FROM cola c JOIN proceso p ON p.id = c.proceso_id
      WHERE p.codigo = 'incidentes' AND c.activo = true LIMIT 1`
  );
  if (!colaRows[0]) throw new Error('No hay cola para proceso incidentes (¿migración 009 aplicada?)');
  colaId = colaRows[0].id;

  const { rows: tt } = await pool.query(`SELECT id FROM tipo_ticket WHERE codigo='incidente'`);
  tipoId = tt[0].id;
  const { rows: cc } = await pool.query(`SELECT id FROM ticket_canal WHERE codigo='portal'`);
  canalId = cc[0].id;
  const { rows: pr } = await pool.query(`SELECT id FROM ticket_prioridad WHERE codigo='media'`);
  prioridadId = pr[0].id;

  const { rows: cl } = await pool.query(`SELECT id FROM cmdb_clasificacion WHERE codigo='HW' LIMIT 1`);
  if (!cl[0]) throw new Error('No hay clasificación HW (¿migración 006 aplicada?)');
  const { rows: ci } = await pool.query(
    `INSERT INTO cmdb_ci (codigo, nombre, clasificacion_id, activo)
     VALUES ($1, 'CI Test', $2, true)
     ON CONFLICT (codigo) DO UPDATE SET activo = true RETURNING id`,
    [`T-CI-${ts}`, cl[0].id]
  );
  ciId = ci[0].id;

  await pool.query(
    `INSERT INTO cola_permiso (cola_id, rol_ticket_id, puede_consultar, puede_atender, puede_transferir, activo)
     SELECT $1, rt.id, true, true, true, true
       FROM rol_ticket rt WHERE rt.codigo = 'agente'
     ON CONFLICT (cola_id, rol_ticket_id) WHERE rol_ticket_id IS NOT NULL
     DO UPDATE
       SET puede_consultar = true, puede_atender = true, puede_transferir = true, activo = true`,
    [colaId]
  );

  adminToken = (await request(app).post('/auth/login')
    .send({ usuario: 'admin', contraseña: 'adminDemo123' })).body.token;
  solToken = await login(`t_sol_${ts}`);
  agToken  = await login(`t_ag_${ts}`);

  if (!adminToken) throw new Error('Login admin falló');
  if (!solToken)   throw new Error('Login sol falló');
  if (!agToken)    throw new Error('Login ag falló');
}, 30000);

// ============================================================
// Cleanup tolerante (ticket_bitacora es append-only por trigger)
// ============================================================
afterAll(async () => {
  try {
    await pool.query(`ALTER TABLE ticket_bitacora DISABLE TRIGGER trg_bitacora_no_delete`);
    await pool.query(
      `DELETE FROM ticket_bitacora
        WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`
    );
  } catch (e) {
    console.warn('Cleanup de bitácora omitido (trigger inmutable no deshabilitable):', e.message);
  } finally {
    await pool.query(`ALTER TABLE ticket_bitacora ENABLE TRIGGER trg_bitacora_no_delete`).catch(() => {});
  }
  await pool.query(`DELETE FROM ticket_comentario WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`).catch(() => {});
  await pool.query(`DELETE FROM ticket_adjunto    WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`).catch(() => {});
  await pool.query(`DELETE FROM ticket_ci         WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`).catch(() => {});
  await pool.query(`DELETE FROM ticket_relacion   WHERE ticket_origen_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`).catch(() => {});
  await pool.query(`DELETE FROM ticket            WHERE titulo LIKE 'TEST-%'`).catch(() => {});
  await pool.query(`DELETE FROM cmdb_ci WHERE codigo = $1`, [`T-CI-${ts}`]).catch(() => {});
  await pool.query(`DELETE FROM cola_permiso WHERE cola_id = $1`, [colaId]).catch(() => {});
  if (solId) await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [solId]).catch(() => {});
  if (agId)  await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [agId]).catch(() => {});
  if (solId) await pool.query(`DELETE FROM usuario WHERE id = $1`, [solId]).catch(() => {});
  if (agId)  await pool.query(`DELETE FROM usuario WHERE id = $1`, [agId]).catch(() => {});
  await pool.end();
});

// ============================================================
// P05
// ============================================================
describe('P05 — creación de tickets: referencias válidas e inválidas', () => {
  const payload = (overrides = {}) => ({
    titulo: `TEST-P05 ${ts}`,
    descripcion: 'Ticket de prueba',
    servicio_n2_id: servicioN2Id,
    cola_id: colaId,
    tipo_ticket_id: tipoId,
    canal_id: canalId,
    prioridad_id: prioridadId,
    motivo_sin_ci: 'No aplica CI en esta prueba',
    ...overrides,
  });

  test('crear con datos válidos (sin CI + motivo) → 201', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`).send(payload());
    expect(r.status).toBe(201);
    expect(r.body).toHaveProperty('id');
    expect(r.body).toHaveProperty('numero');
    expect(r.body.servicio_n1_id).toBeTruthy();
    expect(r.body.estado_codigo).toBe('nuevo');
  });

  test('rechaza servicio_n2 inexistente → 400', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`).send(payload({ servicio_n2_id: 99999999 }));
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/servicio/i);
  });

  test('rechaza cola inexistente → 400', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`).send(payload({ cola_id: 99999999 }));
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/cola/i);
  });

  test('rechaza tipo_ticket inexistente → 400', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`).send(payload({ tipo_ticket_id: 99999999 }));
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/tipo/i);
  });

  test('rechaza CI inexistente → 400', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`)
      .send({ ...payload({ motivo_sin_ci: undefined }), ci_ids: [99999999] });
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/CI/i);
  });

  test('rechaza ticket sin CI y sin motivo → 400', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`)
      .send({ ...payload(), motivo_sin_ci: undefined });
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/motivo_sin_ci/i);
  });

  test('crea ticket con CI válido → 201 sin motivo_sin_ci', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`)
      .send({ ...payload({ motivo_sin_ci: undefined }), ci_ids: [ciId] });
    expect(r.status).toBe(201);
    expect(r.body.cis.length).toBe(1);
    expect(r.body.motivo_sin_ci).toBeNull();
  });

  test('solicitante no ve tickets de otros solicitantes → 403', async () => {
    const { rows } = await pool.query(
      `SELECT id FROM ticket WHERE titulo LIKE 'TEST-P05%' AND solicitante_id = $1 LIMIT 1`,
      [solId]
    );
    const otroSolId = await crearUsuario(`t_sol2_${ts}`, 'consulta', [], (await pool.query(
      `SELECT id FROM puesto LIMIT 1`)).rows[0].id);
    const otroTok = await login(`t_sol2_${ts}`);
    const r = await request(app).get(`/tickets/${rows[0].id}`)
      .set('Authorization', `Bearer ${otroTok}`);
    expect(r.status).toBe(403);
    await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [otroSolId]).catch(() => {});
    await pool.query(`DELETE FROM usuario WHERE id = $1`, [otroSolId]).catch(() => {});
  });
});

// ============================================================
// P15
// ============================================================
describe('P15 — cierre, reapertura y bitácora', () => {
  let ticketId;

  beforeAll(async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`)
      .send({
        titulo: `TEST-P15 ${ts}`,
        descripcion: 'Ticket de prueba P15',
        servicio_n2_id: servicioN2Id,
        cola_id: colaId,
        tipo_ticket_id: tipoId,
        canal_id: canalId,
        prioridad_id: prioridadId,
        motivo_sin_ci: 'Sin CI para P15',
      });
    if (r.status !== 201) {
      throw new Error(`Setup P15 falló: ${r.status} ${JSON.stringify(r.body)}`);
    }
    ticketId = r.body.id;
  });

  test('rechaza resolver sin resolución → 400', async () => {
    await request(app).post(`/tickets/${ticketId}/atender`)
      .set('Authorization', `Bearer ${agToken}`);
    const r2 = await request(app).post(`/tickets/${ticketId}/resolver`)
      .set('Authorization', `Bearer ${agToken}`).send({});
    expect(r2.status).toBe(400);
    expect(errMsg(r2.body)).toMatch(/resolucion/i);
  });

  test('resolver con resolución → 200', async () => {
    const r = await request(app).post(`/tickets/${ticketId}/resolver`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ resolucion: 'Se reinició el servicio afectado' });
    expect(r.status).toBe(200);
    expect(r.body.estado_codigo).toBe('resuelto');
    expect(r.body.resolucion).toBeTruthy();
  });

  test('cerrar sin resolución es imposible', async () => {
    const r = await request(app).post('/tickets')
      .set('Authorization', `Bearer ${solToken}`)
      .send({
        titulo: `TEST-P15b ${ts}`, descripcion: 'sin resolver',
        servicio_n2_id: servicioN2Id, cola_id: colaId, tipo_ticket_id: tipoId,
        canal_id: canalId, prioridad_id: prioridadId, motivo_sin_ci: 'x',
      });
    const tid = r.body.id;
    const r2 = await request(app).post(`/tickets/${tid}/cerrar`)
      .set('Authorization', `Bearer ${agToken}`);
    expect(r2.status).toBe(400);
    expect(errMsg(r2.body)).toMatch(/resuelto|resoluci/i);
    await pool.query(`DELETE FROM ticket WHERE id = $1`, [tid]).catch(() => {});
  });

  test('cerrar tras resolver → 200', async () => {
    const r = await request(app).post(`/tickets/${ticketId}/cerrar`)
      .set('Authorization', `Bearer ${agToken}`);
    expect(r.status).toBe(200);
    expect(r.body.estado_codigo).toBe('cerrado');
    expect(r.body.fecha_cierre).toBeTruthy();
  });

  test('reabrir sin motivo → 400', async () => {
    const r = await request(app).post(`/tickets/${ticketId}/reabrir`)
      .set('Authorization', `Bearer ${solToken}`).send({});
    expect(r.status).toBe(400);
    expect(errMsg(r.body)).toMatch(/motivo/i);
  });

  test('reabrir con motivo → 200 y estado reabierto', async () => {
    const r = await request(app).post(`/tickets/${ticketId}/reabrir`)
      .set('Authorization', `Bearer ${solToken}`)
      .send({ motivo: 'El problema persiste' });
    expect(r.status).toBe(200);
    expect(r.body.estado_codigo).toBe('reabierto');
  });

  test('bitácora registra actor y valores anterior/nuevo', async () => {
    const { rows } = await pool.query(
      `SELECT accion, campo, valor_anterior, valor_nuevo, actor_id
         FROM ticket_bitacora WHERE ticket_id = $1 ORDER BY id`, [ticketId]);
    const acciones = rows.map(r => r.accion);
    expect(acciones).toEqual(expect.arrayContaining(['creado', 'atendido', 'resuelto', 'cerrado', 'reabierto']));

    const reopen = rows.find(r => r.accion === 'reabierto');
    expect(reopen.valor_anterior).toBe('cerrado');
    expect(reopen.valor_nuevo).toBe('reabierto');
    expect(reopen.actor_id).toBe(solId);

    const resolve = rows.find(r => r.accion === 'resuelto' && r.campo === 'resolucion');
    expect(resolve.valor_nuevo).toBe('Se reinició el servicio afectado');
    expect(resolve.actor_id).toBe(agId);
  });

  test('comentarios internos NO visibles al solicitante', async () => {
    await request(app).post(`/tickets/${ticketId}/comentarios`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ contenido: 'Nota interna: revisar logs', es_interno: true });
    await request(app).post(`/tickets/${ticketId}/comentarios`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ contenido: 'Comentario visible', es_interno: false });

    const rSol = await request(app).get(`/tickets/${ticketId}/comentarios`)
      .set('Authorization', `Bearer ${solToken}`);
    expect(rSol.status).toBe(200);
    expect(rSol.body.length).toBe(1);
    expect(rSol.body[0].contenido).toBe('Comentario visible');

    const rAg = await request(app).get(`/tickets/${ticketId}/comentarios`)
      .set('Authorization', `Bearer ${agToken}`);
    expect(rAg.body.length).toBe(2);
  });
});