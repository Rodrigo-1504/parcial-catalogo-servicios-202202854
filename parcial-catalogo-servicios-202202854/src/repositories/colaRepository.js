const pool = require('../config/database');

class ColaRepository {
  // ============================================================
  // COLAS — CRUD
  // ============================================================
  async findAll(filters = {}) {
    const cond = []; const params = [];
    if (filters.activo === 'true' || filters.activo === true) cond.push('c.activo = true');
    else if (filters.activo === 'false' || filters.activo === false) cond.push('c.activo = false');
    if (filters.proceso_id) { params.push(filters.proceso_id); cond.push(`c.proceso_id = $${params.length}`); }
    if (filters.search) {
      params.push(`%${filters.search}%`);
      cond.push(`(c.codigo ILIKE $${params.length} OR c.nombre ILIKE $${params.length})`);
    }
    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT c.id, c.codigo, c.nombre, c.descripcion, c.proceso_id, c.nivel_soporte,
              c.ordenamiento_id, c.objetivo_primera_atencion_min, c.objetivo_resolucion_min,
              c.activo, c.created_at,
              p.codigo AS proceso_codigo, p.nombre AS proceso_nombre,
              co.codigo AS ordenamiento_codigo, co.nombre AS ordenamiento_nombre
         FROM cola c
         JOIN proceso p ON p.id = c.proceso_id
         JOIN cola_ordenamiento co ON co.id = c.ordenamiento_id
         ${where}
         ORDER BY c.codigo`,
      params
    );
    return rows;
  }

  async findById(id) {
    const { rows } = await pool.query(
      `SELECT c.*, p.codigo AS proceso_codigo, p.nombre AS proceso_nombre,
              co.codigo AS ordenamiento_codigo
         FROM cola c
         JOIN proceso p ON p.id = c.proceso_id
         JOIN cola_ordenamiento co ON co.id = c.ordenamiento_id
        WHERE c.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findByCodigo(codigo) {
    const { rows } = await pool.query(`SELECT id FROM cola WHERE codigo = $1`, [codigo]);
    return rows[0] || null;
  }

  async findProcesoByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre FROM proceso WHERE codigo = $1 AND activo = true`,
      [codigo]
    );
    return rows[0] || null;
  }

  async findOrdenamientoByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo FROM cola_ordenamiento WHERE codigo = $1 AND activo = true`,
      [codigo]
    );
    return rows[0] || null;
  }

  async create(fields) {
    const { rows } = await pool.query(
      `INSERT INTO cola (codigo, nombre, descripcion, proceso_id, nivel_soporte,
                         ordenamiento_id, objetivo_primera_atencion_min, objetivo_resolucion_min)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        fields.codigo, fields.nombre, fields.descripcion || null,
        fields.proceso_id, fields.nivel_soporte, fields.ordenamiento_id,
        fields.objetivo_primera_atencion_min || null,
        fields.objetivo_resolucion_min || null,
      ]
    );
    return rows[0];
  }

  async update(id, fields) {
    const allowed = ['codigo', 'nombre', 'descripcion', 'proceso_id', 'nivel_soporte',
                     'ordenamiento_id', 'objetivo_primera_atencion_min',
                     'objetivo_resolucion_min', 'activo'];
    const sets = []; const params = [];
    for (const f of allowed) {
      if (fields[f] !== undefined) { params.push(fields[f]); sets.push(`${f} = $${params.length}`); }
    }
    if (sets.length === 0) return null;
    params.push(id);
    const { rows } = await pool.query(
      `UPDATE cola SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  // ============================================================
  // PERMISOS DE COLA
  // ============================================================
  async findPermisosByCola(colaId) {
    const { rows } = await pool.query(
      `SELECT cp.id, cp.cola_id, cp.rol, cp.usuario_id, cp.rol_ticket_id,
              cp.puede_consultar, cp.puede_atender, cp.puede_transferir,
              cp.puede_aprobar, cp.puede_administrar, cp.activo, cp.created_at,
              u.nombre AS usuario_nombre, u.login AS usuario_login,
              rt.codigo AS rol_ticket_codigo, rt.nombre AS rol_ticket_nombre
         FROM cola_permiso cp
         LEFT JOIN usuario u ON u.id = cp.usuario_id
         LEFT JOIN rol_ticket rt ON rt.id = cp.rol_ticket_id
        WHERE cp.cola_id = $1
        ORDER BY cp.rol NULLS LAST, rt.codigo NULLS LAST, u.login NULLS LAST`,
      [colaId]
    );
    return rows;
  }

  async findPermisoById(id) {
    const { rows } = await pool.query(`SELECT * FROM cola_permiso WHERE id = $1`, [id]);
    return rows[0] || null;
  }

  async findPermisoByTarget(colaId, target) {
    let query, params;
    if (target.rol) {
      query = `SELECT * FROM cola_permiso WHERE cola_id = $1 AND rol = $2 LIMIT 1`;
      params = [colaId, target.rol];
    } else if (target.usuario_id) {
      query = `SELECT * FROM cola_permiso WHERE cola_id = $1 AND usuario_id = $2 LIMIT 1`;
      params = [colaId, target.usuario_id];
    } else {
      query = `SELECT * FROM cola_permiso WHERE cola_id = $1 AND rol_ticket_id = $2 LIMIT 1`;
      params = [colaId, target.rol_ticket_id];
    }
    const { rows } = await pool.query(query, params);
    return rows[0] || null;
  }

  async findRolTicketByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo FROM rol_ticket WHERE codigo = $1 AND activo = true`,
      [codigo]
    );
    return rows[0] || null;
  }

  async findUsuarioById(id) {
    const { rows } = await pool.query(
      `SELECT id, login, rol FROM usuario WHERE id = $1 AND estado = 'activo'`,
      [id]
    );
    return rows[0] || null;
  }

  async createPermiso(colaId, target, flags) {
    const cols = ['cola_id', 'rol', 'usuario_id', 'rol_ticket_id',
                  'puede_consultar', 'puede_atender', 'puede_transferir',
                  'puede_aprobar', 'puede_administrar'];
    const vals = [
      colaId,
      target.rol || null,
      target.usuario_id || null,
      target.rol_ticket_id || null,
      !!flags.puede_consultar,
      !!flags.puede_atender,
      !!flags.puede_transferir,
      !!flags.puede_aprobar,
      !!flags.puede_administrar,
    ];
    const ph = cols.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await pool.query(
      `INSERT INTO cola_permiso (${cols.join(', ')}) VALUES (${ph}) RETURNING *`,
      vals
    );
    return rows[0];
  }

  async updatePermiso(id, flags) {
    const sets = []; const params = [];
    for (const k of ['puede_consultar','puede_atender','puede_transferir','puede_aprobar','puede_administrar','activo']) {
      if (flags[k] !== undefined) { params.push(!!flags[k]); sets.push(`${k} = $${params.length}`); }
    }
    if (sets.length === 0) return null;
    params.push(id);
    const { rows } = await pool.query(
      `UPDATE cola_permiso SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  async deletePermiso(id) {
    const { rows } = await pool.query(`DELETE FROM cola_permiso WHERE id = $1 RETURNING id`, [id]);
    return rows[0] || null;
  }

  /**
   * Permiso efectivo para un usuario en una cola.
   * Prioridad: user-specific > rol_ticket > rol base.
   */
  async findPermisosForUser(userId, colaId, rolesTicket = [], preferredRolTicket = null) {
    // 1. Permiso específico del usuario (override total)
    const { rows: up } = await pool.query(
      `SELECT * FROM cola_permiso
        WHERE cola_id = $1 AND usuario_id = $2 AND activo = true LIMIT 1`,
      [colaId, userId]
    );
    if (up[0]) return up[0];

    // 2. Preferir el rol_ticket específico requerido por la acción
    if (preferredRolTicket && rolesTicket.includes(preferredRolTicket)) {
      const { rows: rtp } = await pool.query(
        `SELECT cp.* FROM cola_permiso cp
           JOIN rol_ticket rt ON rt.id = cp.rol_ticket_id
          WHERE cp.cola_id = $1 AND rt.codigo = $2 AND cp.activo = true
          LIMIT 1`,
        [colaId, preferredRolTicket]
      );
      if (rtp[0]) return rtp[0];
    }

    // 3. Cualquier rol_ticket del usuario
    if (rolesTicket.length > 0) {
      const { rows: rtp } = await pool.query(
        `SELECT cp.* FROM cola_permiso cp
           JOIN rol_ticket rt ON rt.id = cp.rol_ticket_id
          WHERE cp.cola_id = $1 AND rt.codigo = ANY($2::text[]) AND cp.activo = true
          LIMIT 1`,
        [colaId, rolesTicket]
      );
      if (rtp[0]) return rtp[0];
    }

    // 4. Rol base
    const { rows: userRow } = await pool.query(`SELECT rol FROM usuario WHERE id = $1`, [userId]);
    const rol = userRow[0]?.rol;
    if (!rol) return null;
    const { rows: bp } = await pool.query(
      `SELECT * FROM cola_permiso
        WHERE cola_id = $1 AND rol = $2 AND activo = true LIMIT 1`,
      [colaId, rol]
    );
    return bp[0] || null;
  }

  async findUserRolTicketCodes(userId) {
    const { rows } = await pool.query(
      `SELECT rt.codigo FROM usuario_rol_ticket urt
         JOIN rol_ticket rt ON rt.id = urt.rol_ticket_id
        WHERE urt.usuario_id = $1 AND urt.activo = true`,
      [userId]
    );
    return rows.map(r => r.codigo);
  }

  // ============================================================
  // TICKETS — consultas y asignación atómica
  // ============================================================
  async countActiveTickets(colaId) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total
         FROM ticket t
         JOIN ticket_estado te ON te.id = t.estado_id
        WHERE t.cola_id = $1 AND t.activo = true AND te.es_final = false`,
      [colaId]
    );
    return rows[0].total;
  }

  async findTicketById(id) {
    const { rows } = await pool.query(
      `SELECT t.*, te.codigo AS estado_codigo, te.es_final
         FROM ticket t
         JOIN ticket_estado te ON te.id = t.estado_id
        WHERE t.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Toma el siguiente ticket elegible de la cola usando orden determinista.
   * Concurrencia: FOR UPDATE SKIP LOCKED + WHERE responsable IS NULL.
   * Devuelve null si no hay ticket disponible o si otro agente se adelantó.
   */
  async takeNextTicket(colaId, userId, actorId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `WITH next AS (
           SELECT t.id FROM ticket t
            WHERE t.cola_id = $1
              AND t.activo = true
              AND t.responsable_id IS NULL
              AND t.estado_id IN (SELECT id FROM ticket_estado WHERE codigo IN ('nuevo','reabierto'))
            ORDER BY
              COALESCE((SELECT orden FROM ticket_prioridad WHERE id = t.prioridad_id), 999) ASC,
              t.fecha_creacion ASC,
              t.id ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
         )
         UPDATE ticket
            SET responsable_id = $2,
                estado_id = (SELECT id FROM ticket_estado WHERE codigo = 'asignado'),
                fecha_primera_atencion = COALESCE(fecha_primera_atencion, now()),
                fecha_actualizacion = now()
          WHERE id = (SELECT id FROM next)
            AND responsable_id IS NULL
          RETURNING *`,
        [colaId, userId]
      );
      if (rows.length === 0) { await client.query('ROLLBACK'); return null; }
      await client.query(
        `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo)
         VALUES ($1, $2, 'tomado', 'responsable_id', NULL, $3)`,
        [rows[0].id, actorId, String(userId)]
      );
      await client.query('COMMIT');
      return rows[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  /**
   * Asigna un ticket específico al usuario. Atómico por WHERE responsable IS NULL.
   */
  async assignTicket(ticketId, userId, actorId) {
    const client = await pool.connect();
    let assigned = null;
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE ticket
            SET responsable_id = $1,
                estado_id = (SELECT id FROM ticket_estado WHERE codigo = 'asignado'),
                fecha_primera_atencion = COALESCE(fecha_primera_atencion, now()),
                fecha_actualizacion = now()
          WHERE id = $2
            AND responsable_id IS NULL
            AND activo = true
            AND estado_id IN (SELECT id FROM ticket_estado WHERE es_final = false)
          RETURNING *`,
        [userId, ticketId]
      );
      if (rows.length > 0) {
        assigned = rows[0];
        await client.query(
          `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo)
           VALUES ($1, $2, 'asignado', 'responsable_id', NULL, $3)`,
          [ticketId, actorId, String(userId)]
        );
        await client.query('COMMIT');
      } else {
        await client.query('ROLLBACK');
      }
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    return assigned;
  }

  /**
   * Transfiere un ticket a otra cola. Deja responsable NULL para que el destino lo tome.
   * Registra dos entradas en bitácora (cola y responsable) con motivo.
   */
  async transferTicket(ticketId, destColaId, motivo, actorId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: ticketRows } = await client.query(
        `SELECT * FROM ticket WHERE id = $1 FOR UPDATE`,
        [ticketId]
      );
      if (ticketRows.length === 0) { await client.query('ROLLBACK'); return null; }
      const t = ticketRows[0];
      const prevCola = t.cola_id;
      const prevResp = t.responsable_id;

      const { rows } = await client.query(
        `UPDATE ticket
            SET cola_id = $1,
                responsable_id = NULL,
                estado_id = (SELECT id FROM ticket_estado WHERE codigo = 'nuevo'),
                fecha_actualizacion = now()
          WHERE id = $2
          RETURNING *`,
        [destColaId, ticketId]
      );
      await client.query(
        `INSERT INTO ticket_bitacora
           (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo, motivo)
         VALUES
           ($1, $2, 'transferido', 'cola_id', $3, $4, $5),
           ($1, $2, 'transferido', 'responsable_id', $6, NULL, $5),
           ($1, $2, 'transferido', 'estado_id', 'asignado', 'nuevo', $5)`,
        [ticketId, actorId, String(prevCola), String(destColaId), motivo, prevResp ? String(prevResp) : null]
      );
      await client.query('COMMIT');
      return rows[0];
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  /**
   * Reasigna TODOS los tickets activos de una cola a otra y desactiva la cola.
   * Una sola transacción.
   */
  async reassignAndDeactivate(sourceColaId, destColaId, actorId, motivo) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: moved } = await client.query(
        `UPDATE ticket
            SET cola_id = $1,
                fecha_actualizacion = now()
          WHERE cola_id = $2
            AND activo = true
            AND estado_id IN (SELECT id FROM ticket_estado WHERE es_final = false)
          RETURNING id`,
        [destColaId, sourceColaId]
      );
      for (const r of moved) {
        await client.query(
          `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo, motivo)
           VALUES ($1, $2, 'reasignado_desactivacion_cola', 'cola_id', $3, $4, $5)`,
          [r.id, actorId, String(sourceColaId), String(destColaId), motivo]
        );
      }
      await client.query(
        `UPDATE cola SET activo = false WHERE id = $1`,
        [sourceColaId]
      );
      await client.query('COMMIT');
      return moved.length;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
}

module.exports = new ColaRepository();