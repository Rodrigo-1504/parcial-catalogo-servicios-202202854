const orgRepo = require('../repositories/organizationRepository');
const userAdminRepo = require('../repositories/userAdminRepository');
const authService = require('./authService');
const pool = require('../config/database');

class OrganizationService {
  // EMPRESA
  async listEmpresas(estado = null) {
    return orgRepo.findAllEmpresas(estado === 'activo' ? true : estado === 'inactivo' ? false : null);
  }

  async getEmpresa(id) {
    return orgRepo.findEmpresaById(id);
  }

  async createEmpresa(codigo, nombre) {
    if (!codigo || !nombre) {
      return { error: 'Código y nombre requeridos', status: 400 };
    }
    try {
      const empresa = await orgRepo.createEmpresa(codigo, nombre);
      return { data: empresa };
    } catch (err) {
      if (err.code === '23505') {
        return { error: 'Código de empresa ya existe', status: 400 };
      }
      throw err;
    }
  }

  async updateEmpresa(id, codigo, nombre, estado) {
    const existing = await orgRepo.findEmpresaById(id);
    if (!existing) {
      return { error: 'Empresa no encontrada', status: 404 };
    }

    if (estado === false) {
      const count = await orgRepo.countAreasActiveInEmpresa(id);
      if (count > 0) {
        return { error: `No se puede desactivar: ${count} área(s) activa(s)`, status: 400 };
      }
    }

    const updated = await orgRepo.updateEmpresa(id, codigo, nombre, estado);
    return { data: updated };
  }

  // ÁREA
  async listAreas(empresaId, estado = null) {
    const empresa = await orgRepo.findEmpresaById(empresaId);
    if (!empresa) {
      return { error: 'Empresa no encontrada', status: 404 };
    }
    const areas = await orgRepo.findAllAreas(empresaId, estado === 'activo' ? true : estado === 'inactivo' ? false : null);
    return { data: areas };
  }

  async getArea(id) {
    const area = await orgRepo.findAreaById(id);
    if (!area) {
      return { error: 'Área no encontrada', status: 404 };
    }
    return { data: area };
  }

  async createArea(empresaId, codigo, nombre) {
    const empresa = await orgRepo.findEmpresaById(empresaId);
    if (!empresa) {
      return { error: 'Empresa no encontrada', status: 404 };
    }
    if (empresa.estado !== 'activo') {
      return { error: 'No se puede asociar a empresa inactiva', status: 400 };
    }

    try {
      const area = await orgRepo.createArea(empresaId, codigo, nombre);
      return { data: area };
    } catch (err) {
      if (err.code === '23505') {
        return { error: 'Código de área ya existe en esta empresa', status: 400 };
      }
      throw err;
    }
  }

  async updateArea(id, codigo, nombre, estado) {
    const area = await orgRepo.findAreaById(id);
    if (!area) {
      return { error: 'Área no encontrada', status: 404 };
    }

    if (estado === false) {
      const count = await orgRepo.countDepartmentosActiveInArea(id);
      if (count > 0) {
        return { error: `No se puede desactivar: ${count} departamento(s) activo(s)`, status: 400 };
      }
    }

    const updated = await orgRepo.updateArea(id, codigo, nombre, estado);
    return { data: updated };
  }

  async createDepartamento(areaId, codigo, nombre) {
    const area = await orgRepo.findAreaById(areaId);
    if (!area) return { error: 'Área no encontrada', status: 404 };
    if (area.estado !== 'activo') return { error: 'No se puede asociar a área inactiva', status: 400 };
    try {
      return { data: await orgRepo.createDepartamento(areaId, codigo, nombre) };
    } catch (err) {
      if (err.code === '23505') return { error: 'Código de departamento ya existe en esta área', status: 400 };
      throw err;
    }
  }

  async createSeccion(departamentoId, codigo, nombre) {
    const departamento = await orgRepo.findDepartamentoById(departamentoId);
    if (!departamento) return { error: 'Departamento no encontrado', status: 404 };
    if (departamento.estado !== 'activo') {
      return { error: 'No se puede asociar a departamento inactivo', status: 400 };
    }
    try {
      return { data: await orgRepo.createSeccion(departamentoId, codigo, nombre) };
    } catch (err) {
      if (err.code === '23505') return { error: 'Código de sección ya existe en este departamento', status: 400 };
      throw err;
    }
  }

  // DEPARTAMENTO, SECCIÓN, PUESTO: patrón similar

  async createPuesto(seccionId, codigo, nombre) {
    const seccion = await orgRepo.findSeccionById(seccionId);
    if (!seccion) {
      return { error: 'Sección no encontrada', status: 404 };
    }
    if (seccion.estado !== 'activo') {
      return { error: 'No se puede asociar a sección inactiva', status: 400 };
    }

    try {
      const puesto = await orgRepo.createPuesto(seccionId, codigo, nombre);
      return { data: puesto };
    } catch (err) {
      if (err.code === '23505') {
        return { error: 'Código de puesto ya existe en esta sección', status: 400 };
      }
      throw err;
    }
  }

  async updatePuesto(id, codigo, nombre, estado) {
    const puesto = await orgRepo.findPuestoById(id);
    if (!puesto) {
      return { error: 'Puesto no encontrado', status: 404 };
    }

    if (estado === false) {
      const count = await orgRepo.countUsuariosActiveInPuesto(id);
      if (count > 0) {
        return { error: `No se puede desactivar: ${count} usuario(s) activo(s)`, status: 400 };
      }
    }

    const updated = await orgRepo.updatePuesto(id, codigo, nombre, estado);
    return { data: updated };
  }

  // USUARIO (admin CRUD)
  async listUsuarios(estado = null) {
    const usuarios = await userAdminRepo.findAllUsuarios(estado === 'activo' ? true : estado === 'inactivo' ? false : null);
    return { data: usuarios };
  }

  async getUsuario(id) {
    const usuario = await userAdminRepo.findUsuarioById(id);
    if (!usuario) {
      return { error: 'Usuario no encontrado', status: 404 };
    }

    const puesto = await userAdminRepo.getPuestoWithAncestors(usuario.puesto_id);
    return { data: { ...usuario, puesto } };
  }

  async createUsuario(nombre, login, email, contraseña, rol, puestoId) {
    if (!nombre || !login || !email || !contraseña || !rol || !puestoId) {
      return { error: 'Campos requeridos: nombre, login, email, contraseña, rol, puesto_id', status: 400 };
    }

    // Validar puesto existe y está activo
    const puesto = await orgRepo.findPuestoById(puestoId);
    if (!puesto) {
      return { error: 'Puesto no encontrado', status: 404 };
    }
    if (puesto.estado !== 'activo') {
      return { error: 'No se puede asociar a puesto inactivo', status: 400 };
    }

    try {
      const hash = await authService.hashPassword(contraseña);
      const usuario = await userAdminRepo.createUsuario(nombre, login, email, hash, rol, puestoId);
      return { data: usuario };
    } catch (err) {
      if (err.code === '23505') {
        return { error: 'Usuario o email ya existe', status: 400 };
      }
      throw err;
    }
  }

  async updateUsuario(id, nombre, rol, estado) {
    const usuario = await userAdminRepo.findUsuarioById(id);
    if (!usuario) {
      return { error: 'Usuario no encontrado', status: 404 };
    }

    const updated = await userAdminRepo.updateUsuario(id, nombre, rol, estado);
    return { data: updated };
  }
}

module.exports = new OrganizationService();
