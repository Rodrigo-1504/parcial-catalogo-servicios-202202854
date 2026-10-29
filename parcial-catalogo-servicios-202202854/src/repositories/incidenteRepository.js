const pool = require('../config/database');

class IncidenteRepository {
  async findByTicketId(ticketId) {
    const { rows } = await pool.query(
      `SELECT * FROM incidente_detalle WHERE ticket_id = $1`, [ticketId]
    );
    return rows[0] || null;
  }

  async upsert({ ticketId, clasificacion_i, es_seguridad, interrupcion,
                duracion_estimada_min, duracion_real_min, redundancia,
                prioridad_calculada, motivo_clasificacion }) {
    const { rows } = await pool.query(
      `INSERT INTO incidente_detalle
         (ticket_id, clasificacion_i, es_seguridad, interrupcion,
          duracion_estimada_min, duracion_real_min, redundancia,
          prioridad_calculada, motivo_clasificacion)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (ticket_id) DO UPDATE
         SET clasificacion_i = EXCLUDED.clasificacion_i,
             es_seguridad = EXCLUDED.es_seguridad,
             interrupcion = EXCLUDED.interrupcion,
             duracion_estimada_min = EXCLUDED.duracion_estimada_min,
             duracion_real_min = EXCLUDED.duracion_real_min,
             redundancia = EXCLUDED.redundancia,
             prioridad_calculada = EXCLUDED.prioridad_calculada,
             motivo_clasificacion = EXCLUDED.motivo_clasificacion,
             actualizado_en = now()
       RETURNING *`,
      [ticketId, clasificacion_i, es_seguridad, interrupcion,
       duracion_estimada_min, duracion_real_min, redundancia,
       prioridad_calculada, motivo_clasificacion]
    );
    return rows[0];
  }

  async syncTicketDetalle(ticketId, data) {
    await pool.query(
      `UPDATE ticket
          SET detalle = COALESCE(detalle, '{}'::jsonb) || $1::jsonb,
              fecha_actualizacion = now()
        WHERE id = $2`,
      [JSON.stringify(data), ticketId]
    );
  }
}

module.exports = new IncidenteRepository();