const express = require('express');
const authMiddleware = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const orgService = require('../services/organizationService');
const orgRepo = require('../repositories/organizationRepository');

const router = express.Router();

// Middleware: admin only
const adminOnly = [authMiddleware, authorize('administrador')];

// ===== EMPRESAS =====
router.get('/empresas', adminOnly, async (req, res) => {
  try {
    const estado = req.query.estado || null;
    const empresas = await orgService.listEmpresas(estado);
    res.json({ data: empresas });
  } catch (err) {
    console.error('Error listando empresas:', err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.get('/empresas/:id', adminOnly, async (req, res) => {
  try {
    const empresa = await orgService.getEmpresa(req.params.id);
    if (!empresa) {
      return res.status(404).json({ error: 'Empresa no encontrada' });
    }
    res.json({ data: empresa });
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.post('/empresas', adminOnly, async (req, res) => {
  try {
    const { codigo, nombre } = req.body;
    const result = await orgService.createEmpresa(codigo, nombre);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  } catch (err) {
    console.error('Error creando empresa:', err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.put('/empresas/:id', adminOnly, async (req, res) => {
  try {
    const { codigo, nombre, estado } = req.body;
    const result = await orgService.updateEmpresa(req.params.id, codigo, nombre, estado);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  } catch (err) {
    console.error('Error actualizando empresa:', err);
    res.status(500).json({ error: 'Error interno' });
  }
});

// ===== ÁREAS =====
router.get('/areas', adminOnly, async (req, res) => {
  try {
    const { empresa_id, estado } = req.query;
    if (!empresa_id) {
      return res.status(400).json({ error: 'empresa_id requerido' });
    }
    const result = await orgService.listAreas(empresa_id, estado || null);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.get('/areas/:id', adminOnly, async (req, res) => {
  try {
    const result = await orgService.getArea(req.params.id);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.post('/areas', adminOnly, async (req, res) => {
  try {
    const { empresa_id, codigo, nombre } = req.body;
    const result = await orgService.createArea(empresa_id, codigo, nombre);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  } catch (err) {
    console.error('Error creando área:', err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.put('/areas/:id', adminOnly, async (req, res) => {
  try {
    const { codigo, nombre, estado } = req.body;
    const result = await orgService.updateArea(req.params.id, codigo, nombre, estado);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ===== DEPARTAMENTOS Y SECCIONES =====
router.post('/departamentos', adminOnly, async (req, res) => {
  try {
    const { area_id, codigo, nombre } = req.body;
    const result = await orgService.createDepartamento(area_id, codigo, nombre);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.post('/secciones', adminOnly, async (req, res) => {
  try {
    const { departamento_id, codigo, nombre } = req.body;
    const result = await orgService.createSeccion(departamento_id, codigo, nombre);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ===== PUESTOS =====
router.post('/puestos', adminOnly, async (req, res) => {
  try {
    const { seccion_id, codigo, nombre } = req.body;
    const result = await orgService.createPuesto(seccion_id, codigo, nombre);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.put('/puestos/:id', adminOnly, async (req, res) => {
  try {
    const { codigo, nombre, estado } = req.body;
    const result = await orgService.updatePuesto(req.params.id, codigo, nombre, estado);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ===== USUARIOS (admin CRUD) =====
router.get('/usuarios', adminOnly, async (req, res) => {
  try {
    const estado = req.query.estado || null;
    const result = await orgService.listUsuarios(estado);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.get('/usuarios/:id', adminOnly, async (req, res) => {
  try {
    const result = await orgService.getUsuario(req.params.id);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

router.post('/usuarios', adminOnly, async (req, res) => {
  try {
    const { nombre, login, email, contraseña, rol, puesto_id } = req.body;
    const result = await orgService.createUsuario(nombre, login, email, contraseña, rol, puesto_id);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  } catch (err) {
    console.error('Error creando usuario:', err);
    res.status(500).json({ error: 'Error interno' });
  }
});

router.put('/usuarios/:id', adminOnly, async (req, res) => {
  try {
    const { nombre, rol, estado } = req.body;
    const result = await orgService.updateUsuario(req.params.id, nombre, rol, estado);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  } catch (err) {
    res.status(500).json({ error: 'Error interno' });
  }
});

module.exports = router;
