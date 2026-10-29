const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const repo = require('../repositories/notificacionRepository');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => parseInt(v, 10);

router.get('/notificaciones', authMiddleware, wrap(async (req, res) => {
  const soloNoLeidas = req.query.no_leidas === 'true';
  res.json(await repo.listByUser(req.user.id, { soloNoLeidas }));
}));
router.post('/notificaciones/:id/leer', authMiddleware, wrap(async (req, res) => {
  const r = await repo.marcarLeida(id(req.params.id), req.user.id);
  if (!r) return res.status(404).json({ message: 'Notificación no encontrada' });
  res.json(r);
}));

module.exports = router;