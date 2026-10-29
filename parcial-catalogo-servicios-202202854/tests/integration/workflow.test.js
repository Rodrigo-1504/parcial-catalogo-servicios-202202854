const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');

const PWD = 'wf12345678';
const ts = Date.now();
let adminToken, solToken, agToken, apToken;
let solId, agId, apId;
let procesoMap = {};

const PROCESOS = [
  'nuevos_servicios','cambios','incidentes','eventos',
  'problemas','accesos','servicios_tecnologia',
];

async function ensurePuesto() {
  // Idempotente: crea empresa→area→departamento→seccion→puesto mínimos
  const { rows: p } = await pool.query(`SELECT id FROM puesto ORDER BY id LIMIT 1`);
  if (p[0]) return p[0].id;

  const e = (await pool.query(
    `INSERT INTO empresa (codigo, nombre) VALUES ($1,$2)
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    ['WF-EMP', 'Empresa WF'])).rows[0].id;
  const a = (await pool.query(
    `INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [e, 'WF-AREA', 'Área WF'])).rows[0].id;
  const d = (await pool.query(
    `INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (area_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [a, 'WF-DEP', 'Depto WF'])).rows[0].id;
  const s = (await pool.query(
    `INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (departamento_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [d, 'WF-SEC', 'Sección WF'])).rows[0].id;
  const pu = (await pool.query(
    `INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (seccion_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [s, 'WF-PUE', 'Puesto WF'])).rows[0].id;
  return pu;
}

async function ensureServicioN2() {
  // Idempotente: si ya hay un N2 utilizable, lo devuelve; si no, crea WF-N1 + WF-N1.01.
  const { rows: existing } = await pool.query(
    `SELECT id FROM servicio_n2 WHERE estado <> 'inactivo' ORDER BY id LIMIT 1`
  );
  if (existing[0]) return existing[0].id;

  const n1 = (await pool.query(
    `INSERT INTO servicio_n1 (codigo, nombre, estado)
     VALUES ($1, $2, 'activo')
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre
     RETURNING id`,
    ['WF-N1', 'Servicio WF N1']
  )).rows[0].id;

  const n2 = (await pool.query(
    `INSERT INTO servicio_n2 (codigo, nombre, n1_id, estado)
     VALUES ($1, $2, $3, 'activo')
     ON CONFLICT (codigo) DO UPDATE SET n1_id = EXCLUDED.n1_id, estado = 'activo'
     RETURNING id`,
    ['WF-N1.01', 'Servicio WF N1.01', n1]
  )).rows[0].id;

  return n2;
}

async function crearUsuario(login, rol, rolesTicket = []) {
  const hash = await bcrypt.hash(PWD, 10);
  const puestoId = await ensurePuesto();
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ($1, $2, $3, $4, $5, $6, 'activo') RETURNING id`,
    [login, login, `${login}@wf.local`, hash, rol, puestoId]
  );
  for (const c of rolesTicket) {
    await pool.query(
      `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
       SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo = $2`,
      [rows[0].id, c]
    );
  }
  return rows[0].id;
}

async function login(login) {
  const r = await request(app).post('/auth/login').send({ usuario: login, contraseña: PWD });
  if (!r.body.token) throw new Error(`login ${login} falló: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token;
}

async function findProcesoInfo(codigo) {
  const { rows } = await pool.query(
    `SELECT p.id AS proceso_id,
            (SELECT c.id FROM cola c WHERE c.proceso_id = p.id AND c.activo LIMIT 1) AS cola_id,
            (SELECT ptt.tipo_ticket_id FROM proceso_tipo_ticket ptt WHERE ptt.proceso_id = p.id LIMIT 1) AS tipo_ticket_id
       FROM proceso p WHERE p.codigo = $1`,
    [codigo]
  );
  if (!rows[0]) throw new Error(`Proceso '${codigo}' no existe. Falta seed de migración 004.`);
  return rows[0];
}

async function crearTicket(procesoCodigo, extraDetalle = {}, extra = {}) {
  const info = procesoMap[procesoCodigo];
  if (!info || !info.cola_id) throw new Error(`Sin cola activa para '${procesoCodigo}'. Falta seed de colas (mig. 009).`);
  if (!info.tipo_ticket_id) throw new Error(`Sin tipo_ticket para '${procesoCodigo}'. Falta seed de migración 004.`);

  const servicioId = await ensureServicioN2();

  const r = await request(app).post('/tickets')
    .set('Authorization', `Bearer ${solToken}`)
    .send({
      titulo: `TEST-${procesoCodigo}-${ts}`,
      descripcion: `P09/P10 en ${procesoCodigo}`,
      servicio_n2_id: servicioId,
      cola_id: info.cola_id,
      tipo_ticket_id: info.tipo_ticket_id,
      motivo_sin_ci: 'sin CI en esta prueba',
      ...extra,
    });
  if (r.status !== 201) {
    throw new Error(`create falló (${procesoCodigo}): ${r.status} ${JSON.stringify(r.body)}`);
  }

  if (Object.keys(extraDetalle).length > 0) {
    await pool.query(
      `UPDATE ticket SET detalle = detalle || $1::jsonb WHERE id = $2`,
      [JSON.stringify(extraDetalle), r.body.id]
    );
  }
  return r.body.id;
}

async function transit(ticketId, destinoCodigo, detalle, token = agToken, extra = {}) {
  return request(app).post(`/tickets/${ticketId}/transicion`)
    .set('Authorization', `Bearer ${token}`)
    .send({ destino_codigo: destinoCodigo, detalle, ...extra });
}

beforeAll(async () => {
  // Verificar admin en BD de test
  const loginResp = await request(app).post('/auth/login')
    .send({ usuario: 'admin', contraseña: 'adminDemo123' });
  if (loginResp.status !== 200 || !loginResp.body?.token) {
    throw new Error(
      `Fixtures rotos: admin no existe en catalogo_test (status=${loginResp.status}). ` +
      `Ejecuta: docker compose exec -e POSTGRES_TEST_DB=catalogo_test app npm run seed`
    );
  }
  adminToken = loginResp.body.token;

  // Verificar procesos (faltantes → error claro)
  for (const codigo of PROCESOS) {
    procesoMap[codigo] = await findProcesoInfo(codigo);
  }

  // Crear usuarios del test
  solId = await crearUsuario(`wf_sol_${ts}`, 'consulta', []);
  agId  = await crearUsuario(`wf_ag_${ts}`,  'consulta', ['agente']);
  apId  = await crearUsuario(`wf_ap_${ts}`,  'consulta', ['agente','aprobador']);
  solToken = await login(`wf_sol_${ts}`);
  agToken  = await login(`wf_ag_${ts}`);
  apToken  = await login(`wf_ap_${ts}`);

  // Verificar usuario_rol_ticket
  for (const [uid, rol] of [[agId,'agente'], [apId,'aprobador'], [apId,'agente']]) {
    const { rows } = await pool.query(
      `SELECT 1 FROM usuario_rol_ticket urt
         JOIN rol_ticket rt ON rt.id = urt.rol_ticket_id
        WHERE urt.usuario_id = $1 AND rt.codigo = $2 AND urt.activo = true`,
      [uid, rol]
    );
    if (!rows[0]) throw new Error(`Fixtures: usuario ${uid} sin rol_ticket '${rol}'`);
  }

  // Insertar permisos — VERIFICANDO status
  for (const [codigo, info] of Object.entries(procesoMap)) {
    if (!info.cola_id) continue;

    const r1 = await request(app).post(`/admin/colas/${info.cola_id}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol_ticket_id: 'agente', puede_consultar: true, puede_atender: true, puede_transferir: true });
    if (![200, 201, 409].includes(r1.status)) {
      throw new Error(`Permiso agente en ${codigo} falló: ${r1.status} ${JSON.stringify(r1.body)}`);
    }

    const r2 = await request(app).post(`/admin/colas/${info.cola_id}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol_ticket_id: 'aprobador', puede_consultar: true, puede_atender: true, puede_aprobar: true });
    if (![200, 201, 409].includes(r2.status)) {
      throw new Error(`Permiso aprobador en ${codigo} falló: ${r2.status} ${JSON.stringify(r2.body)}`);
    }
  }

  // Verificar que efectivamente quedaron
  const { rows: verify } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM cola_permiso WHERE rol_ticket_id IS NOT NULL`
  );
  if (verify[0].n === 0) throw new Error('Fixtures: 0 permisos con rol_ticket_id');
});

afterAll(async () => {
  const client = await pool.connect();
  try {
    // Bypass de triggers de usuario SOLO para limpieza de test
    await client.query(`SET session_replication_role = replica;`);
    try {
      await client.query(`DELETE FROM ticket_aprobacion       WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM nuevo_servicio_vinculo   WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket_bitacora          WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket_comentario        WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket_adjunto           WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket_ci                WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket_relacion
                            WHERE ticket_origen_id  IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')
                               OR ticket_destino_id IN (SELECT id FROM ticket WHERE titulo LIKE 'TEST-%')`);
      await client.query(`DELETE FROM ticket WHERE titulo LIKE 'TEST-%'`);
    } finally {
      await client.query(`SET session_replication_role = DEFAULT;`);
    }
  } finally {
    client.release();
  }

  // NO borrar cola_permiso: los del seed 009 (admin/consulta) son legítimos.
  // Borrar SOLO los fixtures del test (rol_ticket_id no nulo en colas del seed).
  await pool.query(`
    DELETE FROM cola_permiso cp
     USING rol_ticket rt
     WHERE cp.rol_ticket_id = rt.id
       AND rt.codigo IN ('agente','aprobador')
  `).catch(() => {});

  if (solId) {
    await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id IN ($1,$2,$3)`, [solId, agId, apId]).catch(() => {});
    await pool.query(`DELETE FROM usuario WHERE id IN ($1,$2,$3)`, [solId, agId, apId]).catch(() => {});
  }

  await pool.query(`DELETE FROM servicio_n2 WHERE codigo = 'WF-N1.01'`).catch(() => {});
  await pool.query(`DELETE FROM servicio_n1 WHERE codigo = 'WF-N1' AND NOT EXISTS (
    SELECT 1 FROM servicio_n2 WHERE n1_id = servicio_n1.id
  )`).catch(() => {});

  await pool.end();
});

// ============================================================
// P09 — Ruta completa por proceso
// ============================================================
describe('P09 — ruta completa por proceso', () => {
  test('nuevos_servicios: nuevo → en_analisis → en_aprobacion → aprobado → en_progreso → resuelto → cerrado', async () => {
    const t = await crearTicket('nuevos_servicios');
    expect((await transit(t, 'en_analisis')).status).toBe(200);
    expect((await transit(t, 'en_aprobacion', { analisis_viabilidad: 'Viable' })).status).toBe(200);

    const sn2 = await ensureServicioN2();
    const link = await request(app).post(`/tickets/${t}/nuevo-servicio`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ servicio_n2_id: sn2 });
    expect(link.status).toBe(201);

    const ap = await request(app).post(`/tickets/${t}/aprobar`)
      .set('Authorization', `Bearer ${apToken}`).send({ comentario: 'ok' });
    expect(ap.status).toBe(200);

    expect((await transit(t, 'en_progreso')).status).toBe(200);
    expect((await transit(t, 'resuelto', { implementacion: 'Servicio desplegado', resolucion: 'Implementado' })).status).toBe(200);
    const fin = await transit(t, 'cerrado');
    expect(fin.status).toBe(200);
    expect(fin.body.estado_codigo).toBe('cerrado');
  });

  test('cambios: requiere CI + pruebas + reversión; no ejecuta sin aprobación', async () => {
    const t = await crearTicket('cambios');
    await transit(t, 'en_analisis');

    const sinDatos = await transit(t, 'en_aprobacion');
    expect(sinDatos.status).toBe(400);
    const msg = sinDatos.body?.message ?? sinDatos.body?.error ?? JSON.stringify(sinDatos.body);
    expect(msg).toMatch(/CI afectados|plan de pruebas|reversión/i);

    const conDatos = await transit(t, 'en_aprobacion', {
      ci_afectados: [1], plan_pruebas: 'Suite X', plan_reversion: 'Rollback Y',
    });
    expect(conDatos.status).toBe(200);

    await request(app).post(`/tickets/${t}/aprobar`)
      .set('Authorization', `Bearer ${apToken}`).send({ comentario: 'ok' });

    expect((await transit(t, 'en_progreso')).status).toBe(200);
    expect((await transit(t, 'resuelto', { resolucion: 'Aplicado' })).status).toBe(200);
    expect((await transit(t, 'cerrado')).status).toBe(200);
  });

  test('incidentes: nuevo → asignado → en_analisis → en_progreso → resuelto → cerrado', async () => {
    const t = await crearTicket('incidentes');
    expect((await transit(t, 'asignado')).status).toBe(200);
    expect((await transit(t, 'en_analisis')).status).toBe(200);
    expect((await transit(t, 'en_progreso', { clasificacion_i: 'I2' })).status).toBe(200);
    expect((await transit(t, 'resuelto', { solucion_aplicada: 'Reinicio', resolucion: 'OK' })).status).toBe(200);
    const fin = await transit(t, 'cerrado');
    expect(fin.body.estado_codigo).toBe('cerrado');
  });

  test('eventos: E0 → cerrado; E2 exige incidente vinculado antes de en_progreso', async () => {
    const t0 = await crearTicket('eventos');
    expect((await transit(t0, 'en_analisis', { clasificacion_e: 'E0' })).status).toBe(200);
    expect((await transit(t0, 'resuelto', { resolucion: 'Registrado' })).status).toBe(200);
    expect((await transit(t0, 'cerrado')).status).toBe(200);

    const t2 = await crearTicket('eventos');
    await transit(t2, 'en_analisis', { clasificacion_e: 'E2' });
    const sin = await transit(t2, 'en_progreso');
    expect(sin.status).toBe(400);

    const inc = await crearTicket('incidentes');
    // El evento es el "origen" lógico del incidente; usamos `es_incidente_de` desde el incidente
    await request(app).post(`/tickets/${inc}/vincular`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ tipo_relacion: 'es_incidente_de', ticket_destino_id: t2 });

    expect((await transit(t2, 'en_progreso')).status).toBe(200);
    expect((await transit(t2, 'resuelto', { resolucion: 'Escalado' })).status).toBe(200);
    expect((await transit(t2, 'cerrado')).status).toBe(200);
  });

  test('problemas: requiere incidente y cambio; cierra', async () => {
    const prob = await crearTicket('problemas');
    await transit(prob, 'en_analisis');

    const sinInc = await transit(prob, 'en_progreso');
    expect(sinInc.status).toBe(400);

    const inc = await crearTicket('incidentes');
    const chg = await crearTicket('cambios');

    // problema.causa → incidente (problema es origen semántico)
    await request(app).post(`/tickets/${prob}/vincular`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ tipo_relacion: 'causa', ticket_destino_id: inc });

    // cambio.soluciona → problema (el cambio es el origen semántico)
    await request(app).post(`/tickets/${chg}/vincular`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ tipo_relacion: 'soluciona', ticket_destino_id: prob });

    expect((await transit(prob, 'en_progreso')).status).toBe(200);
    expect((await transit(prob, 'resuelto', { resolucion: 'Solucionado' })).status).toBe(200);
    expect((await transit(prob, 'cerrado')).status).toBe(200);
  });

  test('accesos: aprobador ≠ solicitante (autoaprobación 403)', async () => {
    const t = await crearTicket('accesos');
    expect((await transit(t, 'en_aprobacion')).status).toBe(200);

    const auto = await request(app).post(`/tickets/${t}/aprobar`)
      .set('Authorization', `Bearer ${solToken}`).send({ comentario: 'x' });
    expect(auto.status).toBeGreaterThanOrEqual(400);

    const ok = await request(app).post(`/tickets/${t}/aprobar`)
      .set('Authorization', `Bearer ${apToken}`).send({ comentario: 'ok' });
    expect(ok.status).toBe(200);

    expect((await transit(t, 'en_progreso')).status).toBe(200);
    expect((await transit(t, 'resuelto', { provision: 'Provisión OK', resolucion: 'OK' })).status).toBe(200);
    expect((await transit(t, 'cerrado')).status).toBe(200);
  });

  test('servicios_tecnologia: flujo completo con servicio existente', async () => {
    const sn2 = await ensureServicioN2();
    const t = await crearTicket('servicios_tecnologia');
    await pool.query(`UPDATE ticket SET detalle = jsonb_set(detalle, '{servicio_solicitado_id}', $1::jsonb) WHERE id = $2`, [String(sn2), t]);
    expect((await transit(t, 'en_analisis')).status).toBe(200);
    expect((await transit(t, 'en_progreso')).status).toBe(200);
    expect((await transit(t, 'resuelto', { cumplimiento: 'Entregado', resolucion: 'OK' })).status).toBe(200);
    expect((await transit(t, 'cerrado')).status).toBe(200);
  });
});

// ============================================================
// P10 — Transición inválida por proceso (400 + sin cambio)
// ============================================================
describe('P10 — transición inválida por proceso', () => {
  for (const codigo of PROCESOS) {
    test(`${codigo}: transición inexistente → 400 y estado intacto`, async () => {
      const t = await crearTicket(codigo);
      const antes = (await pool.query(`SELECT estado_id FROM ticket WHERE id=$1`, [t])).rows[0].estado_id;
      const r = await transit(t, 'aprobado');
      expect(r.status).toBe(400);
      const msg = r.body?.message ?? r.body?.error ?? r.body?.mensaje ?? JSON.stringify(r.body);
      expect(msg).toMatch(/no permitida|inválid/i);
      const despues = (await pool.query(`SELECT estado_id FROM ticket WHERE id=$1`, [t])).rows[0].estado_id;
      expect(despues).toBe(antes);
      
    });
  }
});