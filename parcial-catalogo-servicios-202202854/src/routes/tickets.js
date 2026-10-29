const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const upload = require('../middleware/upload');
const svc = require('../services/ticketService');
const workflowSvc = require('../services/workflowService');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (v) => parseInt(v, 10);

// ---------- CRUD ----------
router.post('/tickets', authMiddleware, wrap(async (req, res) => {
  res.status(201).json(await svc.create(req.user, req.body));
}));
router.get('/tickets', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.list(req.user, req.query));
}));
router.get('/tickets/:id', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getById(req.user, id(req.params.id)));
}));

// ---------- Operaciones ----------
router.put('/tickets/:id/clasificar', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.clasificar(req.user, id(req.params.id), req.body));
}));
router.post('/tickets/:id/asignar', authMiddleware, wrap(async (req, res) => {
  const target = req.body?.usuario_id ? id(req.body.usuario_id) : null;
  res.json(await svc.asignar(req.user, id(req.params.id), target));
}));
router.post('/tickets/:id/atender', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.atender(req.user, id(req.params.id)));
}));
router.post('/tickets/:id/resolver', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.resolver(req.user, id(req.params.id), req.body));
}));
router.post('/tickets/:id/cerrar', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.cerrar(req.user, id(req.params.id)));
}));
router.post('/tickets/:id/reabrir', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.reabrir(req.user, id(req.params.id), req.body));
}));
router.post('/tickets/:id/escalar', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.escalar(req.user, id(req.params.id), req.body));
}));

// ---------- CI ----------
router.post('/tickets/:id/ci', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.linkCI(req.user, id(req.params.id), req.body));
}));
router.delete('/tickets/:id/ci/:ciId', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.unlinkCI(req.user, id(req.params.id), id(req.params.ciId), req.body || {}));
}));

// ---------- Comentarios ----------
router.post('/tickets/:id/comentarios', authMiddleware, wrap(async (req, res) => {
  res.status(201).json(await svc.addComment(req.user, id(req.params.id), req.body));
}));
router.get('/tickets/:id/comentarios', authMiddleware, wrap(async (req, res) => {
  const t = await svc.getById(req.user, id(req.params.id));
  res.json(t.comentarios);
}));

// ---------- Adjuntos ----------
router.post('/tickets/:id/adjuntos', authMiddleware, upload.single('archivo'), wrap(async (req, res) => {
  res.status(201).json(await svc.addAttachment(req.user, id(req.params.id), req.file));
}));
router.get('/tickets/:id/adjuntos', authMiddleware, wrap(async (req, res) => {
  res.json(await svc.getAttachments(req.user, id(req.params.id)));
}));
router.get('/tickets/:id/adjuntos/:aid/download', authMiddleware, wrap(async (req, res) => {
  const att = await svc.downloadAttachment(req.user, id(req.params.id), id(req.params.aid));
  res.setHeader('Content-Type', att.mime_type);
  res.setHeader('Content-Disposition',
    `attachment; filename="${String(att.nombre_original).replace(/["\r\n]/g, '_')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(att.absolute_path);
}));

// ---------- Transición genérica ----------
router.post('/tickets/:id/transicion', authMiddleware, wrap(async (req, res) => {
  const { destino_codigo, detalle, motivo, evidencias } = req.body;
  if (!destino_codigo) return res.status(400).json({ message: 'destino_codigo requerido' });
  res.json(await workflowSvc.transition(req.user, id(req.params.id), destino_codigo, {
    detalle, motivo, evidencias,
  }));
}));

// ---------- Aprobaciones ----------
router.post('/tickets/:id/aprobar', authMiddleware, wrap(async (req, res) => {
  res.json(await workflowSvc.aprobar(req.user, id(req.params.id), req.body || {}));
}));
router.post('/tickets/:id/rechazar', authMiddleware, wrap(async (req, res) => {
  res.json(await workflowSvc.rechazar(req.user, id(req.params.id), req.body || {}));
}));

// ---------- Vínculos ticket ↔ ticket ----------
router.post('/tickets/:id/vincular', authMiddleware, wrap(async (req, res) => {
  res.status(201).json(await workflowSvc.vincular(req.user, id(req.params.id), req.body));
}));

// ---------- Nuevo servicio (crear o vincular) ----------
router.post('/tickets/:id/nuevo-servicio', authMiddleware, wrap(async (req, res) => {
  res.status(201).json(await workflowSvc.vincularServicio(req.user, id(req.params.id), req.body));
}));

// ---------- Estados disponibles para el usuario ----------
router.get('/tickets/:id/transiciones', authMiddleware, wrap(async (req, res) => {
  const ticket = await svc.getById(req.user, id(req.params.id));
  const wfRepo = require('../repositories/workflowRepository');
  res.json(await wfRepo.listNextStates(ticket.proceso_id, ticket.estado_codigo));
}));

module.exports = router;