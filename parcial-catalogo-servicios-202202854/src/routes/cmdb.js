const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const svc = require('../services/cmdbService');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- CLASIFICACIÓN ----------
router.get('/cmdb/clasificaciones', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.listClasificaciones(req.query));
}));
router.get('/cmdb/clasificaciones/:id', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getClasificacion(parseInt(req.params.id, 10)));
}));
router.post('/admin/cmdb/clasificaciones', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.status(201).json(await svc.createClasificacion(req.body));
}));
router.put('/admin/cmdb/clasificaciones/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.updateClasificacion(parseInt(req.params.id, 10), req.body));
}));
router.delete('/admin/cmdb/clasificaciones/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.deactivateClasificacion(parseInt(req.params.id, 10)));
}));

// ---------- CI ----------
router.get('/cmdb/ci', authMiddleware, wrap(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  res.json(await svc.searchCIs({ ...req.query, limit, page }));
}));
router.get('/cmdb/ci/:id', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getCIDetail(parseInt(req.params.id, 10)));
}));
router.post('/admin/cmdb/ci', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.status(201).json(await svc.createCI(req.body));
}));
router.put('/admin/cmdb/ci/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.updateCI(parseInt(req.params.id, 10), req.body));
}));
router.delete('/admin/cmdb/ci/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.deactivateCI(parseInt(req.params.id, 10)));
}));

// ---------- RELACIONES ----------
router.get('/cmdb/ci/:id/relaciones', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.listRelacionesDeCI(parseInt(req.params.id, 10)));
}));
router.post('/admin/cmdb/relaciones', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.status(201).json(await svc.createRelacion(req.body));
}));
router.delete('/admin/cmdb/relaciones/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.deactivateRelacion(parseInt(req.params.id, 10)));
}));

// ---------- (c) POTENCIALMENTE AFECTADOS ----------
router.get('/cmdb/ci/:id/afectados', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getPotentiallyAffectedServices(parseInt(req.params.id, 10)));
}));

// ---------- ATRIBUTOS ----------
router.put('/admin/cmdb/ci/:id/atributos/:definicionId', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.setAtributoCI(
    parseInt(req.params.id, 10),
    parseInt(req.params.definicionId, 10),
    req.body.valor
  ));
}));

module.exports = router;