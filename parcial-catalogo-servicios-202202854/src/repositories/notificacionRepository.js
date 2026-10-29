const pool = require('../config/database');

class NotificacionRepository {
  async createIdempotente({ ticketId, destinoUsuarioId, tipo, mensaje, payload, claveIdempotencia }) {
    const { rows } = await pool.query(
      `INSERT INTO notificacion
         (ticket_id, destino_usuario_id, tipo, mensaje, payload, clave_idempotencia)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       ON CONFLICT (clave_idempotencia) DO NOTHING
       RETURNING *`,
      [ticketId, destinoUsuarioId || null, tipo, mensaje, JSON.stringify(payload || {}), claveIdempotencia || null]
    );
    if (rows[0]) return { notif: rows[0], creada: true };
    if (claveIdempotencia) {
      const { rows: existing } = await pool.query(
        `SELECT * FROM notificacion WHERE clave_idempotencia = $1`, [claveIdempotencia]
      );
      if (existing[0]) return { notif: existing[0], creada: false };
    }
    return { notif: null, creada: false };
  }

  async listByUser(userId, { soloNoLeidas = false, limit = 50 } = {}) {
    const cond = ['(destino_usuario_id = $1 OR destino_usuario_id IS NULL)'];
    const params = [userId];
    if (soloNoLeidas) cond.push('leida = false');
    const { rows } = await pool.query(
      `SELECT id, ticket_id, tipo, mensaje, payload, leida, created_at
         FROM notificacion
        WHERE ${cond.join(' AND ')}
        ORDER BY created_at DESC
        LIMIT $${params.length + 1}`,
      [...params, limit]
    );
    return rows;
  }

  async marcarLeida(id, userId) {
    const { rows } = await pool.query(
      `UPDATE notificacion SET leida = true
        WHERE id = $1 AND (destino_usuario_id = $2 OR destino_usuario_id IS NULL)
        RETURNING *`,
      [id, userId]
    );
    return rows[0] || null;
  }
}

module.exports = new NotificacionRepository();