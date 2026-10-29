const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const svc = require('../services/incidenteService');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => parseInt(v, 10);

router.post('/tickets/:id/incidente', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.clasificar(req.user, id(req.params.id), req.body));
}));
router.get('/tickets/:id/incidente', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.obtener(id(req.params.id)));
}));

module.exports = router;