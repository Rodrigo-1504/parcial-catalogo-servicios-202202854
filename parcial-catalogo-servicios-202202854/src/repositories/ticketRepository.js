const pool = require('../config/database');

class TicketRepository {
  // ============================================================
  // Helpers
  // ============================================================
  async transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // ============================================================
  // Búsquedas de catálogos
  // ============================================================
  async findServicioN2ById(id) {
    const { rows } = await pool.query(
      `SELECT sn2.id, sn2.codigo, sn2.nombre, sn2.n1_id, sn2.estado,
              sn1.id AS n1_id, sn1.codigo AS n1_codigo, sn1.nombre AS n1_nombre, sn1.estado AS n1_estado
         FROM servicio_n2 sn2
         JOIN servicio_n1 sn1 ON sn1.id = sn2.n1_id
        WHERE sn2.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findUsuarioById(id) {
    const { rows } = await pool.query(
      `SELECT id, login, nombre, estado, rol FROM usuario WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findColaById(id) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, proceso_id, nivel_soporte, activo FROM cola WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findEstadoByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, es_final FROM ticket_estado WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async findTipoTicketById(id) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre FROM tipo_ticket WHERE id = $1 AND activo = true`,
      [id]
    );
    return rows[0] || null;
  }

  async findPrioridadById(id) {
    const { rows } = await pool.query(`SELECT id, codigo FROM ticket_prioridad WHERE id = $1 AND activo = true`, [id]);
    return rows[0] || null;
  }

  async findImpactoById(id) {
    const { rows } = await pool.query(`SELECT id, codigo FROM ticket_impacto WHERE id = $1 AND activo = true`, [id]);
    return rows[0] || null;
  }

  async findUrgenciaById(id) {
    const { rows } = await pool.query(`SELECT id, codigo FROM ticket_urgencia WHERE id = $1 AND activo = true`, [id]);
    return rows[0] || null;
  }

  async findCanalById(id) {
    const { rows } = await pool.query(`SELECT id, codigo FROM ticket_canal WHERE id = $1 AND activo = true`, [id]);
    return rows[0] || null;
  }

  async findCanalByCodigo(codigo) {
    const { rows } = await pool.query(`SELECT id, codigo FROM ticket_canal WHERE codigo = $1 AND activo = true`, [codigo]);
    return rows[0] || null;
  }

  async findCIById(id) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, activo FROM cmdb_ci WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async validateProcesoTipoTicket(procesoId, tipoTicketId) {
    const { rows } = await pool.query(
      `SELECT 1 FROM proceso_tipo_ticket
        WHERE proceso_id = $1 AND tipo_ticket_id = $2 AND activo = true LIMIT 1`,
      [procesoId, tipoTicketId]
    );
    return rows.length > 0;
  }

  async validateTransition(procesoId, estadoOrigenCodigo, estadoDestinoCodigo) {
    const { rows } = await pool.query(
      `SELECT 1 FROM ticket_transicion tr
         JOIN ticket_estado eo ON eo.id = tr.estado_origen_id
         JOIN ticket_estado ed ON ed.id = tr.estado_destino_id
        WHERE tr.proceso_id = $1 AND eo.codigo = $2 AND ed.codigo = $3 AND tr.activo = true
        LIMIT 1`,
      [procesoId, estadoOrigenCodigo, estadoDestinoCodigo]
    );
    return rows.length > 0;
  }

  // ============================================================
  // Creación
  // ============================================================
  async create(fields, ciIds) {
    return this.transaction(async (client) => {
      const cols = [
        'titulo', 'descripcion', 'solicitante_id', 'creador_id',
        'servicio_n2_id', 'servicio_n1_id', 'tipo_ticket_id', 'subtipo',
        'proceso_id', 'cola_id', 'estado_id', 'prioridad_id', 'impacto_id',
        'urgencia_id', 'canal_id', 'motivo_sin_ci',
      ];
      const vals = cols.map(c => fields[c] !== undefined ? fields[c] : null);
      const ph = cols.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await client.query(
        `INSERT INTO ticket (${cols.join(', ')}) VALUES (${ph}) RETURNING *`,
        vals
      );
      const ticket = rows[0];

      for (const ciId of ciIds || []) {
        await client.query(
          `INSERT INTO ticket_ci (ticket_id, ci_id) VALUES ($1, $2)`,
          [ticket.id, ciId]
        );
      }

      await this._logBitacoraClient(client, {
        ticketId: ticket.id, actorId: fields.creador_id,
        accion: 'creado', campo: null, valorAnterior: null, valorNuevo: ticket.numero,
      });

      return ticket;
    });
  }

  // ============================================================
  // Consulta
  // ============================================================
  async findById(id) {
    const { rows } = await pool.query(
      `SELECT t.*,
              te.codigo AS estado_codigo, te.nombre AS estado_nombre, te.es_final,
              tp.codigo AS prioridad_codigo, tp.nombre AS prioridad_nombre,
              ti.codigo AS impacto_codigo, ti.nombre AS impacto_nombre,
              tu.codigo AS urgencia_codigo, tu.nombre AS urgencia_nombre,
              tt.codigo AS tipo_codigo, tt.nombre AS tipo_nombre,
              c.codigo AS cola_codigo, c.nombre AS cola_nombre, c.nivel_soporte AS cola_nivel,
              p.codigo AS proceso_codigo, p.nombre AS proceso_nombre,
              sn2.codigo AS servicio_n2_codigo, sn2.nombre AS servicio_n2_nombre,
              sn1.codigo AS servicio_n1_codigo, sn1.nombre AS servicio_n1_nombre,
              us.nombre AS solicitante_nombre,
              uc.nombre AS creador_nombre,
              ur.nombre AS responsable_nombre
         FROM ticket t
         LEFT JOIN ticket_estado te ON te.id = t.estado_id
         LEFT JOIN ticket_prioridad tp ON tp.id = t.prioridad_id
         LEFT JOIN ticket_impacto ti ON ti.id = t.impacto_id
         LEFT JOIN ticket_urgencia tu ON tu.id = t.urgencia_id
         LEFT JOIN tipo_ticket tt ON tt.id = t.tipo_ticket_id
         LEFT JOIN cola c ON c.id = t.cola_id
         LEFT JOIN proceso p ON p.id = t.proceso_id
         LEFT JOIN servicio_n2 sn2 ON sn2.id = t.servicio_n2_id
         LEFT JOIN servicio_n1 sn1 ON sn1.id = t.servicio_n1_id
         LEFT JOIN usuario us ON us.id = t.solicitante_id
         LEFT JOIN usuario uc ON uc.id = t.creador_id
         LEFT JOIN usuario ur ON ur.id = t.responsable_id
        WHERE t.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findWithFilters({ user, hasAgente, page = 1, limit = 20, filters = {} }) {
    const cond = [];
    const params = [];
    const push = (sql, val) => { params.push(val); cond.push(sql.replace('?', `$${params.length}`)); };

    // Visibilidad
    if (user.rol === 'administrador') {
      // sin restricción
    } else if (hasAgente) {
      params.push(user.id);
      const pId = params.length;
      params.push(user.rol);
      const pRol = params.length;
      cond.push(`(t.solicitante_id = $${pId} OR t.creador_id = $${pId} OR t.cola_id IN (
        SELECT cp.cola_id FROM cola_permiso cp
        LEFT JOIN rol_ticket rt ON rt.id = cp.rol_ticket_id
        WHERE ((cp.usuario_id = $${pId}) OR (rt.codigo = 'agente') OR (cp.rol = $${pRol}))
          AND cp.puede_consultar = true AND cp.activo = true
      ))`);
    } else {
      params.push(user.id);
      cond.push(`(t.solicitante_id = $${params.length} OR t.creador_id = $${params.length})`);
    }

    // Filtros opcionales
    if (filters.numero) push(`t.numero ILIKE ?`, `%${filters.numero}%`);
    if (filters.servicio_n2_id) push(`t.servicio_n2_id = ?`, filters.servicio_n2_id);
    if (filters.proceso_id) push(`t.proceso_id = ?`, filters.proceso_id);
    if (filters.cola_id) push(`t.cola_id = ?`, filters.cola_id);
    if (filters.estado) push(`t.estado_id = (SELECT id FROM ticket_estado WHERE codigo = ?)`, filters.estado);
    if (filters.prioridad) push(`t.prioridad_id = (SELECT id FROM ticket_prioridad WHERE codigo = ?)`, filters.prioridad);
    if (filters.responsable_id) push(`t.responsable_id = ?`, filters.responsable_id);
    if (filters.fecha_desde) push(`t.fecha_creacion >= ?`, filters.fecha_desde);
    if (filters.fecha_hasta) push(`t.fecha_creacion <= ?`, filters.fecha_hasta);
    if (filters.search) {
      params.push(`%${filters.search}%`);
      const idx = params.length;
      cond.push(`(t.titulo ILIKE $${idx} OR t.descripcion ILIKE $${idx} OR t.numero ILIKE $${idx})`);
    }

    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM ticket t ${where}`, params);
    const total = countRes.rows[0].total;

    const listParams = [...params, limit, (page - 1) * limit];
    const { rows } = await pool.query(
      `SELECT t.id, t.numero, t.titulo, t.estado_id, t.prioridad_id,
              t.fecha_creacion, t.fecha_actualizacion, t.fecha_resolucion, t.fecha_cierre,
              t.solicitante_id, t.creador_id, t.responsable_id, t.cola_id, t.proceso_id,
              t.servicio_n2_id, t.activo,
              te.codigo AS estado_codigo, te.nombre AS estado_nombre,
              tp.codigo AS prioridad_codigo, tp.nombre AS prioridad_nombre,
              c.codigo AS cola_codigo, c.nombre AS cola_nombre,
              p.codigo AS proceso_codigo, p.nombre AS proceso_nombre,
              sn2.codigo AS servicio_n2_codigo, sn2.nombre AS servicio_n2_nombre
         FROM ticket t
         LEFT JOIN ticket_estado te ON te.id = t.estado_id
         LEFT JOIN ticket_prioridad tp ON tp.id = t.prioridad_id
         LEFT JOIN cola c ON c.id = t.cola_id
         LEFT JOIN proceso p ON p.id = t.proceso_id
         LEFT JOIN servicio_n2 sn2 ON sn2.id = t.servicio_n2_id
         ${where}
         ORDER BY t.fecha_creacion DESC, t.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return { items: rows, total, pagina: page, limite: limit };
  }

  // ============================================================
  // Actualizaciones
  // ============================================================
  async updateFields(ticketId, updates) {
    const sets = [];
    const params = [];
    for (const [k, v] of Object.entries(updates)) {
      params.push(v);
      sets.push(`${k} = $${params.length}`);
    }
    params.push(ticketId);
    const { rows } = await pool.query(
      `UPDATE ticket SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  async assignTicketAtomic(ticketId, userId, estadoAsignadoId) {
    const { rows } = await pool.query(
      `UPDATE ticket
          SET responsable_id = $1,
              estado_id = COALESCE($2, estado_id),
              fecha_primera_atencion = COALESCE(fecha_primera_atencion, now()),
              fecha_actualizacion = now()
        WHERE id = $3
          AND responsable_id IS NULL
          AND activo = true
        RETURNING *`,
      [userId, estadoAsignadoId, ticketId]
    );
    return rows[0] || null;
  }

  // ============================================================
  // CI (link/unlink)
  // ============================================================
  async linkCI(ticketId, ciId) {
    const { rows } = await pool.query(
      `INSERT INTO ticket_ci (ticket_id, ci_id) VALUES ($1, $2)
       ON CONFLICT (ticket_id, ci_id) DO UPDATE SET activo = true RETURNING *`,
      [ticketId, ciId]
    );
    return rows[0];
  }

  async unlinkCI(ticketId, ciId) {
    const { rows } = await pool.query(
      `UPDATE ticket_ci SET activo = false
        WHERE ticket_id = $1 AND ci_id = $2 AND activo = true RETURNING *`,
      [ticketId, ciId]
    );
    return rows[0] || null;
  }

  async countActiveCIsForTicket(ticketId) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total FROM ticket_ci WHERE ticket_id = $1 AND activo = true`,
      [ticketId]
    );
    return rows[0].total;
  }

  async getCIsForTicket(ticketId) {
    const { rows } = await pool.query(
      `SELECT ci.id, ci.codigo, ci.nombre, tc.descripcion
         FROM ticket_ci tc
         JOIN cmdb_ci ci ON ci.id = tc.ci_id
        WHERE tc.ticket_id = $1 AND tc.activo = true AND ci.activo = true
        ORDER BY ci.codigo`,
      [ticketId]
    );
    return rows;
  }

  // ============================================================
  // Comentarios
  // ============================================================
  async createComment(ticketId, autorId, contenido, esInterno) {
    const { rows } = await pool.query(
      `INSERT INTO ticket_comentario (ticket_id, autor_id, contenido, es_interno)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticketId, autorId, contenido, esInterno]
    );
    return rows[0];
  }

  async getComments(ticketId, { verInternos }) {
    const where = verInternos ? '' : 'AND es_interno = false';
    const { rows } = await pool.query(
      `SELECT c.id, c.contenido, c.es_interno, c.created_at,
              u.id AS autor_id, u.nombre AS autor_nombre
         FROM ticket_comentario c
         JOIN usuario u ON u.id = c.autor_id
        WHERE c.ticket_id = $1 AND c.activo = true ${where}
        ORDER BY c.created_at ASC`,
      [ticketId]
    );
    return rows;
  }

  // ============================================================
  // Adjuntos
  // ============================================================
  async createAttachment(fields) {
    const { rows } = await pool.query(
      `INSERT INTO ticket_adjunto
         (ticket_id, nombre_original, mime_type, tamano_bytes,
          ruta_almacenamiento, checksum_sha256, autor_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        fields.ticket_id, fields.nombre_original, fields.mime_type,
        fields.tamano_bytes, fields.ruta_almacenamiento,
        fields.checksum_sha256, fields.autor_id,
      ]
    );
    return rows[0];
  }

  async getAttachments(ticketId) {
    const { rows } = await pool.query(
      `SELECT a.id, a.ticket_id, a.nombre_original, a.mime_type, a.tamano_bytes,
              a.checksum_sha256, a.created_at, a.autor_id,
              u.nombre AS autor_nombre
         FROM ticket_adjunto a
         JOIN usuario u ON u.id = a.autor_id
        WHERE a.ticket_id = $1 AND a.activo = true
        ORDER BY a.created_at DESC`,
      [ticketId]
    );
    return rows;
  }

  async getAttachmentById(attachmentId) {
    const { rows } = await pool.query(
      `SELECT * FROM ticket_adjunto WHERE id = $1 AND activo = true`,
      [attachmentId]
    );
    return rows[0] || null;
  }

  // ============================================================
  // Bitácora
  // ============================================================
  async _logBitacoraClient(client, { ticketId, actorId, accion, campo, valorAnterior, valorNuevo, motivo }) {
    await client.query(
      `INSERT INTO ticket_bitacora
         (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo, motivo)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ticketId, actorId, accion, campo || null,
       valorAnterior == null ? null : String(valorAnterior),
       valorNuevo == null ? null : String(valorNuevo),
       motivo || null]
    );
  }

  async logBitacora(entry) {
    await this._logBitacoraClient(pool, entry);
  }

  async getBitacora(ticketId) {
    const { rows } = await pool.query(
      `SELECT b.id, b.accion, b.campo, b.valor_anterior, b.valor_nuevo,
              b.motivo, b.fecha, u.id AS actor_id, u.nombre AS actor_nombre
         FROM ticket_bitacora b
         JOIN usuario u ON u.id = b.actor_id
        WHERE b.ticket_id = $1
        ORDER BY b.fecha ASC, b.id ASC`,
      [ticketId]
    );
    return rows;
  }
}

module.exports = new TicketRepository();