const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const colaService = require('../services/colaService');
const ticketRepo = require('../repositories/ticketRepository');
const pool = require('../config/database');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => parseInt(v, 10);

router.post('/tickets/:id/pausar', authMiddleware, wrap(async (req, res) => {
  const t = await ticketRepo.findById(id(req.params.id));
  if (!t) return res.status(404).json({ message: 'Ticket no encontrado' });
  if (t.es_final) {
    return res.status(400).json({ message: 'No se puede pausar un ticket en estado final' });
  }
  await colaService.canActOnCola(req.user, t.cola_id, 'atender');
  const motivo = req.body?.motivo || 'Pausa manual';
  const { rows } = await pool.query(
    `INSERT INTO ticket_pausa (ticket_id, inicio, motivo) VALUES ($1, now(), $2) RETURNING *`,
    [t.id, motivo]
  );
  res.status(201).json(rows[0]);
}));

router.post('/tickets/:id/reanudar', authMiddleware, wrap(async (req, res) => {
  const t = await ticketRepo.findById(id(req.params.id));
  if (!t) return res.status(404).json({ message: 'Ticket no encontrado' });
  if (t.es_final) {
    return res.status(400).json({ message: 'No se puede reanudar un ticket en estado final' });
  }
  await colaService.canActOnCola(req.user, t.cola_id, 'atender');
  const { rows } = await pool.query(
    `UPDATE ticket_pausa SET fin = now()
      WHERE ticket_id = $1 AND fin IS NULL RETURNING *`,
    [t.id]
  );
  res.json({ pausas_cerradas: rows.length, pausa: rows[0] || null });
}));

module.exports = router;