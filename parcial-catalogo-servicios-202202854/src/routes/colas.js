const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const svc = require('../services/colaService');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- CONSULTA GENERAL (agentes y admin) ----------
router.get('/colas', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.listColas(req.query));
}));
router.get('/colas/:id', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getCola(parseInt(req.params.id, 10)));
}));

// ---------- ADMIN — CRUD de colas ----------
router.post('/admin/colas', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.status(201).json(await svc.createCola(req.body));
}));
router.put('/admin/colas/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.updateCola(parseInt(req.params.id, 10), req.body));
}));
router.delete('/admin/colas/:id', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  const out = await svc.deactivateCola(
    parseInt(req.params.id, 10),
    {
      reasignar_a_cola_id: req.body?.reasignar_a_cola_id,
      motivo: req.body?.motivo,
    },
    req.user.id
  );
  res.json(out);
}));

// ---------- ADMIN — permisos ----------
router.get('/admin/colas/:id/permisos', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.listPermisos(parseInt(req.params.id, 10)));
}));
router.post('/admin/colas/:id/permisos', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  const { rol, usuario_id, rol_ticket_id, ...flags } = req.body;
  res.status(201).json(await svc.createPermiso(
    parseInt(req.params.id, 10),
    { rol, usuario_id, rol_ticket_id },
    flags
  ));
}));
router.put('/admin/colas/:id/permisos/:permisoId', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.updatePermiso(
    parseInt(req.params.id, 10),
    parseInt(req.params.permisoId, 10),
    req.body
  ));
}));
router.delete('/admin/colas/:id/permisos/:permisoId', authMiddleware, authorize('administrador'), wrap(async (req, res) => {
  res.json(await svc.deletePermiso(
    parseInt(req.params.id, 10),
    parseInt(req.params.permisoId, 10)
  ));
}));

// ---------- AGENTE — toma / asignación / transferencia ----------
router.post('/agente/colas/:id/tomar', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.tomarSiguiente(req.user, parseInt(req.params.id, 10)));
}));
router.post('/agente/tickets/:id/asignar', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.asignarTicket(req.user, parseInt(req.params.id, 10)));
}));
router.post('/agente/tickets/:id/transferir', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.transferirTicket(req.user, parseInt(req.params.id, 10), req.body));
}));

module.exports = router;