/**
 * tests/integration/colas.test.js
 *
 * Prerrequisitos:
 *   - Migración 012 aplicada (bypass de bitácora por SET LOCAL app.bitacora_cleanup)
 *   - src/app.js con handler que preserva err.status
 *   - Rutas montadas: app.use(require('./routes/colas'))
 *
 * Ejecutar:
 *   docker compose exec app npm test -- tests/integration/colas.test.js
 */
const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const PWD = 'test12345';
const ADMIN_PWD = 'adminDemo123';
const ts = Date.now();
const COLA1_COD = `TEST-C1-${ts}`;
const COLA2_COD = `TEST-C2-${ts}`;
const COLA3_COD = `TEST-C3-${ts}`;

let adminToken, agente1Id, agente2Id, agente1Token, agente2Token, puestoId;
let cola1, cola2, cola3;

// ============================================================
// Helpers de autenticación
// ============================================================
function extractToken(res) {
  const b = res.body || {};
  return b.token || b.access_token || b.accessToken || b.jwt;
}

async function login(usuario, password = PWD) {
  const r = await request(app)
    .post('/auth/login')
    .send({ usuario, contraseña: password });
  const token = extractToken(r);
  if (r.status !== 200 || !token) {
    throw new Error(
      `login(${usuario}) falló: status=${r.status} body=${JSON.stringify(r.body)}`
    );
  }
  return token;
}

// ============================================================
// Bootstrap de la BD de test
// ============================================================
async function ensureBootstrap() {
  const { rows: exist } = await pool.query(`SELECT id FROM puesto ORDER BY id LIMIT 1`);
  if (exist[0]) return exist[0].id;

  const { rows: emp } = await pool.query(
    `INSERT INTO empresa (codigo, nombre) VALUES ('TEST-EMP', 'Empresa Test')
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`
  );
  const { rows: area } = await pool.query(
    `INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1, 'TEST-AREA', 'Area Test')
     ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [emp[0].id]
  );
  const { rows: depto } = await pool.query(
    `INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1, 'TEST-DEP', 'Depto Test')
     ON CONFLICT (area_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [area[0].id]
  );
  const { rows: sec } = await pool.query(
    `INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1, 'TEST-SEC', 'Seccion Test')
     ON CONFLICT (departamento_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [depto[0].id]
  );
  const { rows: pos } = await pool.query(
    `INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1, 'TEST-POS', 'Puesto Test')
     ON CONFLICT (seccion_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [sec[0].id]
  );
  return pos[0].id;
}

async function ensureAdminTest(puestoId) {
  const hash = await bcrypt.hash(ADMIN_PWD, 10);
  const { rows: exist } = await pool.query(`SELECT id FROM usuario WHERE login = 'admin'`);
  if (exist[0]) {
    await pool.query(
      `UPDATE usuario SET password_hash = $1, rol = 'administrador', estado = 'activo' WHERE id = $2`,
      [hash, exist[0].id]
    );
    return exist[0].id;
  }
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ('Administrador', 'admin', 'admin@test.local', $1, 'administrador', $2, 'activo')
     RETURNING id`,
    [hash, puestoId]
  );
  return rows[0].id;
}

async function crearUsuario(loginName, rol, rolesTicket = [], puestoId) {
  const hash = await bcrypt.hash(PWD, 10);
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ($1, $2, $3, $4, $5, $6, 'activo') RETURNING id`,
    [loginName, loginName, `${loginName}@test.local`, hash, rol, puestoId]
  );
  const userId = rows[0].id;
  for (const codigo of rolesTicket) {
    const rt = await pool.query(
      `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
       SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo = $2`,
      [userId, codigo]
    );
    if (rt.rowCount === 0) {
      throw new Error(`rol_ticket '${codigo}' no existe en la BD de test`);
    }
  }
  return userId;
}

// ============================================================
// Helpers de creación
// ============================================================
async function crearCola(codigo, procesoCodigo) {
  const r = await request(app)
    .post('/admin/colas')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      codigo,
      nombre: `Cola ${codigo}`,
      proceso: procesoCodigo,
      ordenamiento: 'prioridad_antiguedad',
      nivel_soporte: 1,
      objetivo_primera_atencion_min: 60,
      objetivo_resolucion_min: 480,
    });
  if (r.status !== 201 || !r.body?.id) {
    throw new Error(
      `crearCola(${codigo}) falló: status=${r.status} body=${JSON.stringify(r.body)}`
    );
  }
  return r.body.id;
}

async function crearTicket(colaId, prioridadCodigo = 'media') {
  if (!colaId) throw new Error(`crearTicket: colaId inválido (${colaId})`);
  const { rows: u } = await pool.query(`SELECT id FROM usuario WHERE login = 'admin' LIMIT 1`);
  if (!u[0]) throw new Error('crearTicket: usuario admin no existe');

  const { rows } = await pool.query(
    `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
                         tipo_ticket_id, proceso_id, cola_id, estado_id,
                         prioridad_id, canal_id)
     SELECT $1, 'test', $2, $2,
            (SELECT id FROM tipo_ticket WHERE codigo='incidente'),
            c.proceso_id, c.id,
            (SELECT id FROM ticket_estado WHERE codigo='nuevo'),
            (SELECT id FROM ticket_prioridad WHERE codigo=$3),
            (SELECT id FROM ticket_canal WHERE codigo='portal')
       FROM cola c WHERE c.id = $4
     RETURNING id, numero`,
    [`Ticket test ${ts}`, u[0].id, prioridadCodigo, colaId]
  );
  if (!rows[0]) {
    throw new Error(
      `crearTicket: INSERT sin resultado (colaId=${colaId}, prioridad=${prioridadCodigo}). ` +
      `Verifique que cola exista y prioridad/canal/estado/tipo_ticket estén seedeados.`
    );
  }
  return rows[0].id;
}

// ============================================================
// Cleanup con bypass de bitácora inmutable
// Requiere migración 012 (SET LOCAL app.bitacora_cleanup = 'on')
// ============================================================
async function cleanupTicket(ticketId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL app.bitacora_cleanup = 'on'");
    await client.query('DELETE FROM ticket_bitacora   WHERE ticket_id = $1', [ticketId]);
    await client.query('DELETE FROM ticket_ci         WHERE ticket_id = $1', [ticketId]);
    await client.query('DELETE FROM ticket_comentario WHERE ticket_id = $1', [ticketId]);
    await client.query('DELETE FROM ticket_adjunto    WHERE ticket_id = $1', [ticketId]);
    await client.query(
      'DELETE FROM ticket_relacion WHERE ticket_origen_id = $1 OR ticket_destino_id = $1',
      [ticketId]
    );
    await client.query('DELETE FROM ticket WHERE id = $1', [ticketId]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// ============================================================
// Setup
// ============================================================
beforeAll(async () => {
  const { rows: dbInfo } = await pool.query('SELECT current_database() AS db');
  console.log(`[colas.test] Conectado a BD: ${dbInfo[0].db}`);

  puestoId = await ensureBootstrap();
  const adminId = await ensureAdminTest(puestoId);
  console.log(`[colas.test] admin id=${adminId}, puesto id=${puestoId}`);

  adminToken = await login('admin', ADMIN_PWD);
  console.log(`[colas.test] adminToken obtenido (len=${adminToken.length})`);

  // Pre-flight: verificar que el router de colas está montado
  const smoke = await request(app)
    .get('/colas')
    .set('Authorization', `Bearer ${adminToken}`);
  if (smoke.status === 404) {
    throw new Error(
      "GET /colas devuelve 404. El router routes/colas.js NO está montado en src/app.js. " +
      "Agregar antes del catch-all 404: app.use(require('./routes/colas'));"
    );
  }
  if (smoke.status !== 200) {
    throw new Error(
      `GET /colas falló inesperadamente: status=${smoke.status} body=${JSON.stringify(smoke.body)}`
    );
  }
  console.log(`[colas.test] pre-flight GET /colas OK (${smoke.body?.length ?? '?'} colas)`);

  agente1Id = await crearUsuario(`t_ag1_${ts}`, 'consulta', ['agente'], puestoId);
  agente2Id = await crearUsuario(`t_ag2_${ts}`, 'consulta', ['agente'], puestoId);
  agente1Token = await login(`t_ag1_${ts}`);
  agente2Token = await login(`t_ag2_${ts}`);
  console.log(`[colas.test] agente1=${agente1Id}, agente2=${agente2Id}`);

  cola1 = await crearCola(COLA1_COD, 'incidentes');
  cola2 = await crearCola(COLA2_COD, 'incidentes');
  cola3 = await crearCola(COLA3_COD, 'cambios');
  console.log(`[colas.test] cola1=${cola1}, cola2=${cola2}, cola3=${cola3}`);

  for (const colaId of [cola1, cola2, cola3]) {
    const pr = await request(app)
      .post(`/admin/colas/${colaId}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol_ticket_id: 'agente', puede_consultar: true, puede_atender: true, puede_transferir: true });
    if (pr.status !== 201) {
      throw new Error(
        `permisos cola=${colaId} falló: status=${pr.status} body=${JSON.stringify(pr.body)}`
      );
    }
  }
  console.log('[colas.test] permisos de rol_ticket aplicados');
});

// ============================================================
// Cleanup global
// NOTA: pool.end() funciona con --runInBand (suite única).
// Para correr todas las suites, moverlo a un globalTeardown de Jest.
// ============================================================
afterAll(async () => {
  const colaCodigos = [COLA1_COD, COLA2_COD, COLA3_COD];
  try {
    const { rows: tk } = await pool.query(
      `SELECT id FROM ticket WHERE cola_id IN (SELECT id FROM cola WHERE codigo = ANY($1))`,
      [colaCodigos]
    );
    for (const row of tk) {
      await cleanupTicket(row.id);
    }
    await pool.query(
      `DELETE FROM cola_permiso WHERE cola_id IN (SELECT id FROM cola WHERE codigo = ANY($1))`,
      [colaCodigos]
    );
    await pool.query(`DELETE FROM cola WHERE codigo = ANY($1)`, [colaCodigos]);
    if (agente1Id && agente2Id) {
      await pool.query(
        `DELETE FROM usuario_rol_ticket WHERE usuario_id IN ($1, $2)`,
        [agente1Id, agente2Id]
      );
      await pool.query(
        `DELETE FROM usuario WHERE id IN ($1, $2)`,
        [agente1Id, agente2Id]
      );
    }
  } catch (e) {
    console.error('[colas.test] afterAll cleanup:', e.message);
  } finally {
    await pool.end();
  }
});

// ============================================================
// P06 — permisos de cola
// ============================================================
describe('P06 — permisos de cola', () => {
  test('rol=consulta SIN rol_ticket agente NO puede atender (aunque tenga cola_permiso)', async () => {
    const consultaId = await crearUsuario(`t_consulta_${ts}`, 'consulta', [], puestoId);
    await request(app).post(`/admin/colas/${cola1}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ usuario_id: consultaId, puede_atender: true, puede_consultar: true });
    const t = await crearTicket(cola1);

    const token = await login(`t_consulta_${ts}`);
    const r = await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(403);
    expect(r.body.error || r.body.message).toMatch(/agente|permiso/i);

    await cleanupTicket(t);
    await pool.query(`DELETE FROM cola_permiso WHERE usuario_id = $1`, [consultaId]);
    await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [consultaId]);
    await pool.query(`DELETE FROM usuario WHERE id = $1`, [consultaId]);
  });

  test('agente CON rol_ticket pero SIN cola_permiso en la cola → 403', async () => {
    const nuevaCola = await crearCola(`TEST-CX-${ts}`, 'incidentes');
    const t = await crearTicket(nuevaCola);
    const r = await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${agente1Token}`);
    expect(r.status).toBe(403);
    expect(r.body.error || r.body.message).toMatch(/permiso/i);

    await cleanupTicket(t);
    await pool.query(`DELETE FROM cola WHERE id = $1`, [nuevaCola]);
  });

  test('agente CON rol_ticket Y cola_permiso → 200', async () => {
    const t = await crearTicket(cola1);
    const r = await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${agente1Token}`);
    expect(r.status).toBe(200);
    expect(r.body.responsable_id).toBe(agente1Id);

    await cleanupTicket(t);
  });

  test('usuario_id gana sobre rol_ticket (override específico)', async () => {
    const p = await request(app).post(`/admin/colas/${cola1}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ usuario_id: agente2Id, puede_consultar: true, puede_atender: false });
    expect(p.status).toBe(201);

    const t = await crearTicket(cola1);
    const r = await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${agente2Token}`);
    expect(r.status).toBe(403);

    await cleanupTicket(t);
    await pool.query(`DELETE FROM cola_permiso WHERE id = $1`, [p.body.id]);
  });
});

// ============================================================
// P07 — concurrencia atómica
// ============================================================
describe('P07 — concurrencia atómica', () => {
  test('dos agentes asignan el MISMO ticket simultáneamente → exactamente uno gana', async () => {
    const t = await crearTicket(cola1);

    const [r1, r2] = await Promise.all([
      request(app).post(`/agente/tickets/${t}/asignar`).set('Authorization', `Bearer ${agente1Token}`),
      request(app).post(`/agente/tickets/${t}/asignar`).set('Authorization', `Bearer ${agente2Token}`),
    ]);

    const wins = [r1, r2].filter(r => r.status === 200);
    const losses = [r1, r2].filter(r => r.status === 409);
    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(1);

    const { rows } = await pool.query(`SELECT responsable_id FROM ticket WHERE id = $1`, [t]);
    expect(rows[0].responsable_id).toBe(wins[0].body.responsable_id);
    expect([agente1Id, agente2Id]).toContain(rows[0].responsable_id);

    const { rows: log } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM ticket_bitacora
        WHERE ticket_id = $1 AND accion = 'asignado'`,
      [t]
    );
    expect(log[0].n).toBe(1);

    await cleanupTicket(t);
  });

  test('tomar siguiente respeta orden determinista (prioridad crítica primero)', async () => {
    const tBaja  = await crearTicket(cola2, 'baja');
    const tCrit  = await crearTicket(cola2, 'critica');
    const tMedia = await crearTicket(cola2, 'media');
    await pool.query(`UPDATE ticket SET fecha_creacion = now() - interval '10 minutes' WHERE id = $1`, [tBaja]);
    await pool.query(`UPDATE ticket SET fecha_creacion = now() - interval '5 minutes'  WHERE id = $1`, [tMedia]);
    await pool.query(`UPDATE ticket SET fecha_creacion = now() - interval '1 minute'   WHERE id = $1`, [tCrit]);

    const r = await request(app).post(`/agente/colas/${cola2}/tomar`)
      .set('Authorization', `Bearer ${agente1Token}`);
    expect(r.status).toBe(200);
    expect(r.body.id).toBe(tCrit);

    for (const id of [tBaja, tMedia, tCrit]) {
      await cleanupTicket(id);
    }
  });
});

// ============================================================
// P08 — transferencia entre colas
// ============================================================
describe('P08 — transferencia entre colas', () => {
  test('transferir a otra cola del MISMO proceso funciona y registra bitácora', async () => {
    const t = await crearTicket(cola1);
    await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${agente1Token}`);

    const r = await request(app)
      .post(`/agente/tickets/${t}/transferir`)
      .set('Authorization', `Bearer ${agente1Token}`)
      .send({ cola_destino_id: cola2, motivo: 'Requiere segunda línea' });

    expect(r.status).toBe(200);
    expect(r.body.cola_id).toBe(cola2);
    expect(r.body.responsable_id).toBeNull();

    const { rows: log } = await pool.query(
      `SELECT accion, campo, valor_anterior, valor_nuevo, motivo
         FROM ticket_bitacora
        WHERE ticket_id = $1 AND accion = 'transferido'
        ORDER BY id`,
      [t]
    );
    expect(log.length).toBeGreaterThanOrEqual(2);
    expect(log.some(l => l.campo === 'cola_id' && Number(l.valor_nuevo) === cola2)).toBe(true);
    expect(log[0].motivo).toBe('Requiere segunda línea');

    await cleanupTicket(t);
  });

  test('transferir a cola de OTRO proceso es rechazado con 400', async () => {
    const t = await crearTicket(cola1);
    await request(app).post(`/agente/tickets/${t}/asignar`)
      .set('Authorization', `Bearer ${agente1Token}`);

    const r = await request(app)
      .post(`/agente/tickets/${t}/transferir`)
      .set('Authorization', `Bearer ${agente1Token}`)
      .send({ cola_destino_id: cola3, motivo: 'Intento cruzado' });
    expect(r.status).toBe(400);
    expect(r.body.error || r.body.message).toMatch(/proceso/i);

    await cleanupTicket(t);
  });

  test('desactivar cola con tickets activos exige reasignación', async () => {
    const colaDes = await crearCola(`TEST-CD-${ts}`, 'incidentes');
    const t = await crearTicket(colaDes);

    const sinReasig = await request(app)
      .delete(`/admin/colas/${colaDes}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sinReasig.status).toBe(400);
    expect(sinReasig.body.error || sinReasig.body.message).toMatch(/reasignar/i);

    const conReasig = await request(app)
      .delete(`/admin/colas/${colaDes}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reasignar_a_cola_id: cola1, motivo: 'descomisión' });
    expect(conReasig.status).toBe(200);
    expect(conReasig.body.tickets_reasignados).toBe(1);

    const { rows } = await pool.query(`SELECT cola_id FROM ticket WHERE id = $1`, [t]);
    expect(rows[0].cola_id).toBe(cola1);

    await cleanupTicket(t);
    await pool.query(`DELETE FROM cola_permiso WHERE cola_id = $1`, [colaDes]);
    await pool.query(`DELETE FROM cola WHERE id = $1`, [colaDes]);
  });
});