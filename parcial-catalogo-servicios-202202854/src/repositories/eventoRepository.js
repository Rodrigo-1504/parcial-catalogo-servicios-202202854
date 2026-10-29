const pool = require('../config/database');

class EventoRepository {
  async findByTicketId(ticketId) {
    const { rows } = await pool.query(
      `SELECT * FROM evento_detalle WHERE ticket_id = $1`, [ticketId]
    );
    return rows[0] || null;
  }

  async findByEventoExternoId(eventoExternoId) {
    const { rows } = await pool.query(
      `SELECT * FROM evento_detalle WHERE evento_externo_id = $1`, [eventoExternoId]
    );
    return rows[0] || null;
  }

  async create({ ticketId, clasificacionE, eventoExternoId, interrupcion }) {
    const { rows } = await pool.query(
      `INSERT INTO evento_detalle (ticket_id, clasificacion_e, evento_externo_id, interrupcion)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticketId, clasificacionE, eventoExternoId, interrupcion || null]
    );
    return rows[0];
  }

  async update(ticketId, fields) {
    const sets = []; const params = [];
    for (const [k, v] of Object.entries(fields)) {
      params.push(v); sets.push(`${k} = $${params.length}`);
    }
    if (sets.length === 0) return null;
    sets.push(`updated_at = now()`);
    params.push(ticketId);
    const { rows } = await pool.query(
      `UPDATE evento_detalle SET ${sets.join(', ')} WHERE ticket_id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  async upsertClasificacionDetalle(ticketId, clasificacionE) {
    await pool.query(
      `UPDATE ticket
          SET detalle = COALESCE(detalle, '{}'::jsonb) || jsonb_build_object('clasificacion_e', $1::text),
              fecha_actualizacion = now()
        WHERE id = $2`,
      [clasificacionE, ticketId]
    );
  }
}

module.exports = new EventoRepository();