const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const authorizeMiddleware = require('../middleware/authorize');
const servicioService = require('../services/servicioService');

// ===== MIDDLEWARE =====
const requireAuth = authMiddleware;
const requireAdmin = [authMiddleware, authorizeMiddleware('administrador')];

function parseInteger(value, field, { optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return null;
  if (!/^-?\d+$/.test(String(value))) {
    throw { status: 400, message: `${field} debe ser un entero` };
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw { status: 400, message: `${field} fuera de rango` };
  return parsed;
}

// ===== N1: LECTURA =====
// GET /catalogo/servicios-n1
router.get('/catalogo/servicios-n1', requireAuth, async (req, res) => {
  try {
    const servicios = await servicioService.getAllN1();
    res.json(servicios);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /catalogo/servicios-n1/:id (detalle + N2s)
router.get('/catalogo/servicios-n1/:id', requireAuth, async (req, res) => {
  try {
    const servicios = await servicioService.getN1WithN2s(req.params.id);
    res.json(servicios);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ===== N1: ADMIN =====
// POST /admin/servicios-n1
router.post('/admin/servicios-n1', requireAdmin, async (req, res) => {
  try {
    const { codigo, nombre, estado = true } = req.body;

    if (!codigo || !nombre) {
      return res.status(400).json({ error: 'Código y nombre requeridos' });
    }

    const servicio = await servicioService.createN1(codigo, nombre, estado);
    res.status(201).json(servicio);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// PUT /admin/servicios-n1/:id
router.put('/admin/servicios-n1/:id', requireAdmin, async (req, res) => {
  try {
    const { codigo, nombre, estado } = req.body;
    const servicio = await servicioService.updateN1(req.params.id, {
      codigo,
      nombre,
      estado
    });
    res.json(servicio);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// DELETE /admin/servicios-n1/:id (baja lógica)
router.delete('/admin/servicios-n1/:id', requireAdmin, async (req, res) => {
  try {
    await servicioService.updateN1(req.params.id, { estado: false });
    res.status(204).send();
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ===== N2: LECTURA CON FILTROS =====
// GET /catalogo/servicios-n2?page=1&limit=20&n1_id=&estado=&clase=&criticidad=&tipo=&search=
router.get('/catalogo/servicios-n2', requireAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      n1_id,
      estado,
      clase,
      criticidad,
      tipo,
      search
    } = req.query;

    const result = await servicioService.getN2WithFilters({
      page: parseInteger(page, 'page'),
      limit: parseInteger(limit, 'limit'),
      n1_id: n1_id ? parseInteger(n1_id, 'n1_id') : undefined,
      estado,
      clase,
      criticidad,
      tipo,
      search
    });

    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /catalogo/servicios-n2/:id (ficha completa)
router.get('/catalogo/servicios-n2/:id', requireAuth, async (req, res) => {
  try {
    const servicio = await servicioService.getN2ById(req.params.id);
    res.json(servicio);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ===== N2: ADMIN CRUD =====
// POST /admin/servicios-n2
router.post('/admin/servicios-n2', requireAdmin, async (req, res) => {
  try {
    const {
      codigo_n2 = req.body.codigo,
      nombre_n2 = req.body.nombre,
      n1_id,
      clase,
      criticidad,
      tipo,
      descripcion,
      metrica,
      minimo,
      maximo,
      estado = true,
      seccion_id,
      usuario_id
    } = req.body;

    if (!codigo_n2 || !nombre_n2 || !n1_id || !clase || !criticidad || !tipo) {
      return res.status(400).json({
        error: 'Requeridos: codigo, nombre, n1_id, clase, criticidad, tipo'
      });
    }

    const servicio = await servicioService.createN2({
      codigo: codigo_n2,
      nombre: nombre_n2,
      n1_id: parseInteger(n1_id, 'n1_id'),
      clase,
      criticidad,
      tipo,
      descripcion,
      metrica,
      minimo: parseInteger(minimo, 'minimo', { optional: true }),
      maximo: parseInteger(maximo, 'maximo', { optional: true }),
      estado,
      seccion_id: seccion_id ? parseInteger(seccion_id, 'seccion_id') : null,
      usuario_id: usuario_id ? parseInteger(usuario_id, 'usuario_id') : null
    });

    res.status(201).json(servicio);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// PUT /admin/servicios-n2/:id
router.put('/admin/servicios-n2/:id', requireAdmin, async (req, res) => {
  try {
    const updateData = {};

    const fields = [
      'codigo_n2', 'nombre_n2', 'codigo', 'nombre', 'n1_id', 'clase', 'criticidad', 'tipo',
      'descripcion', 'metrica', 'minimo', 'maximo', 'estado',
      'seccion_id', 'usuario_id', 'seccion_responsable_id', 'usuario_responsable_id',
      'justificacion_codigo'
    ];

    for (const field of fields) {
      if (field in req.body) {
        const value = req.body[field];
        // Parsear números
        const targetField = {
          codigo_n2: 'codigo', nombre_n2: 'nombre',
          seccion_id: 'seccion_responsable_id', usuario_id: 'usuario_responsable_id'
        }[field] || field;
        const integerFields = ['n1_id', 'minimo', 'maximo', 'seccion_id', 'usuario_id',
          'seccion_responsable_id', 'usuario_responsable_id'];
        updateData[targetField] = integerFields.includes(field)
          ? parseInteger(value, field, { optional: true })
          : value;
      }
    }

    const servicio = await servicioService.updateN2(req.params.id, updateData);
    res.json(servicio);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// DELETE /admin/servicios-n2/:id (baja lógica)
router.delete('/admin/servicios-n2/:id', requireAdmin, async (req, res) => {
  try {
    await servicioService.updateN2(req.params.id, { estado: false });
    res.status(204).send();
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ===== N2: ASIGNACIÓN DE RESPONSABLES =====
// PATCH /admin/servicios-n2/:id/responsables
router.patch('/admin/servicios-n2/:id/responsables', requireAdmin, async (req, res) => {
  try {
    const { seccion_id, usuario_id } = req.body;

    if (!seccion_id) {
      return res.status(400).json({ error: 'seccion_id requerido' });
    }

    await servicioService.setResponsables(
      req.params.id,
      parseInt(seccion_id, 10),
      usuario_id ? parseInteger(usuario_id, 'usuario_id') : null
    );

    res.status(204).send();
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /catalogo/servicios-n2/:id/responsables
router.get('/catalogo/servicios-n2/:id/responsables', requireAuth, async (req, res) => {
  try {
    const responsables = await servicioService.getResponsables(req.params.id);
    res.json(responsables);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;