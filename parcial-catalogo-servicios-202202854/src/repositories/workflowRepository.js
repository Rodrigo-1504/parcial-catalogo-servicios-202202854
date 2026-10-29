const pool = require('../config/database');

class WorkflowRepository {
  async findTransition(procesoId, origenCodigo, destinoCodigo) {
    const { rows } = await pool.query(
      `SELECT tr.*, eo.codigo AS origen, ed.codigo AS destino, ed.es_final
         FROM ticket_transicion tr
         JOIN ticket_estado eo ON eo.id = tr.estado_origen_id
         JOIN ticket_estado ed ON ed.id = tr.estado_destino_id
        WHERE tr.proceso_id = $1 AND eo.codigo = $2 AND ed.codigo = $3
          AND tr.activo = true
        LIMIT 1`,
      [procesoId, origenCodigo, destinoCodigo]
    );
    return rows[0] || null;
  }

  async listNextStates(procesoId, origenCodigo) {
    const { rows } = await pool.query(
      `SELECT tr.id, ed.codigo, ed.nombre, ed.es_final,
              tr.permiso_requerido, tr.requiere_aprobacion, tr.descripcion
         FROM ticket_transicion tr
         JOIN ticket_estado eo ON eo.id = tr.estado_origen_id
         JOIN ticket_estado ed ON ed.id = tr.estado_destino_id
        WHERE tr.proceso_id = $1 AND eo.codigo = $2 AND tr.activo = true
        ORDER BY ed.codigo`,
      [procesoId, origenCodigo]
    );
    return rows;
  }

  async findEstadoByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, es_final FROM ticket_estado WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async hasApproval(ticketId) {
    const { rows } = await pool.query(
      `SELECT 1 FROM ticket_aprobacion WHERE ticket_id = $1 AND estado = 'aprobado' LIMIT 1`,
      [ticketId]
    );
    return rows.length > 0;
  }

  async createApproval({ ticketId, aprobadorId, estado, comentario }) {
    const { rows } = await pool.query(
      `INSERT INTO ticket_aprobacion (ticket_id, aprobador_id, estado, comentario)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticketId, aprobadorId, estado, comentario || null]
    );
    return rows[0];
  }

  async getApprovals(ticketId) {
    const { rows } = await pool.query(
      `SELECT a.*, u.nombre AS aprobador_nombre
         FROM ticket_aprobacion a
         JOIN usuario u ON u.id = a.aprobador_id
        WHERE a.ticket_id = $1 ORDER BY a.created_at DESC`,
      [ticketId]
    );
    return rows;
  }

  // Vínculos
  async existsIncidenteVinculado(ticketId) {
    const { rows } = await pool.query(
      `SELECT 1 FROM ticket_relacion
        WHERE (ticket_origen_id = $1 OR ticket_destino_id = $1)
          AND tipo_relacion IN ('causa','es_incidente_de','relacionado')
          AND activo = true
        LIMIT 1`,
      [ticketId]
    );
    return rows.length > 0;
  }

  async existsCambioSoluciona(ticketId) {
    const { rows } = await pool.query(
      `SELECT 1 FROM ticket_relacion
        WHERE ticket_destino_id = $1 AND tipo_relacion = 'soluciona' AND activo = true
        LIMIT 1`,
      [ticketId]
    );
    return rows.length > 0;
  }

  async existsNuevoServicioVinculo(ticketId) {
    const { rows } = await pool.query(
      `SELECT 1 FROM nuevo_servicio_vinculo WHERE ticket_id = $1 LIMIT 1`,
      [ticketId]
    );
    return rows.length > 0;
  }

  async createVinculoServicio({ ticketId, servicioN2Id, accion }) {
    const { rows } = await pool.query(
      `INSERT INTO nuevo_servicio_vinculo (ticket_id, servicio_n2_id, accion)
       VALUES ($1, $2, $3)
       ON CONFLICT (ticket_id) DO UPDATE
         SET servicio_n2_id = EXCLUDED.servicio_n2_id, accion = EXCLUDED.accion
       RETURNING *`,
      [ticketId, servicioN2Id, accion]
    );
    return rows[0];
  }

  async createTicketRelation({ origen, destino, tipoRelacion, descripcion }) {
    const { rows } = await pool.query(
      `INSERT INTO ticket_relacion (ticket_origen_id, ticket_destino_id, tipo_relacion, descripcion)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (ticket_origen_id, ticket_destino_id, tipo_relacion) DO UPDATE
         SET activo = true, descripcion = EXCLUDED.descripcion
       RETURNING *`,
      [origen, destino, tipoRelacion, descripcion || null]
    );
    return rows[0];
  }

  async updateTicketState(ticketId, updates) {
    const sets = []; const params = [];
    for (const [k, v] of Object.entries(updates)) {
      params.push(v); sets.push(`${k} = $${params.length}`);
    }
    if (sets.length === 0) return null;
    params.push(ticketId);
    const { rows } = await pool.query(
      `UPDATE ticket SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  async logBitacora({ ticketId, actorId, accion, campo, valorAnterior, valorNuevo, motivo }) {
    await pool.query(
      `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo, motivo)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ticketId, actorId, accion, campo || null,
       valorAnterior == null ? null : String(valorAnterior),
       valorNuevo == null ? null : String(valorNuevo),
       motivo || null]
    );
  }
}

module.exports = new WorkflowRepository();