const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const svc = require('../services/indicadorService');
const colaRepo = require('../repositories/colaRepository');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/indicadores/tablero', authMiddleware, wrap(async (req, res) => {
  if (req.user.rol !== 'administrador') {
    const roles = await colaRepo.findUserRolTicketCodes(req.user.id);
    if (!roles.includes('agente')) {
      return res.status(403).json({ message: 'Requiere administrador o agente' });
    }
  }
  res.json(await svc.tablero({
    cola_id: req.query.cola_id ? parseInt(req.query.cola_id, 10) : null,
    proceso_id: req.query.proceso_id ? parseInt(req.query.proceso_id, 10) : null,
    fecha_desde: req.query.fecha_desde || null,
    fecha_hasta: req.query.fecha_hasta || null,
  }));
}));

router.get('/indicadores/niveles-soporte', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.nivelesSoporte());
}));

module.exports = router;