const pool = require('../config/database');

class ServicioRepository {
  // ===== SERVICIOS N1 =====
  async findAllN1() {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado = 'activo' AS estado
       FROM servicio_n1
       ORDER BY codigo ASC`
    );
    return rows;
  }

  async findN1ById(id) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado, estado = 'activo' AS activo
       FROM servicio_n1
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findN1ByCodigoExacto(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado
       FROM servicio_n1
       WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async createN1(codigo, nombre, estado = true) {
    const { rows } = await pool.query(
      `INSERT INTO servicio_n1 (codigo, nombre, estado)
       VALUES ($1, $2, $3)
       RETURNING id, codigo, nombre, estado = 'activo' AS estado`,
      [codigo, nombre, typeof estado === 'boolean' ? (estado ? 'activo' : 'inactivo') : estado]
    );
    return rows[0];
  }

  async updateN1(id, { codigo, nombre, estado }) {
    const { rows } = await pool.query(
      `UPDATE servicio_n1
       SET codigo = COALESCE($1, codigo),
           nombre = COALESCE($2, nombre),
           estado = COALESCE($3, estado)
       WHERE id = $4
       RETURNING id, codigo, nombre, estado = 'activo' AS estado`,
      [codigo, nombre, estado === undefined ? null : typeof estado === 'boolean' ? (estado ? 'activo' : 'inactivo') : estado, id]
    );
    return rows[0] || null;
  }

  async getN1WithN2s(id) {
    // N1 + lista de N2 asociados
    const n1Query = `
      SELECT id, codigo, nombre, estado = 'activo' AS estado
      FROM servicio_n1
      WHERE id = $1
    `;
    const n2Query = `
            SELECT s.id, s.codigo AS codigo_n2, s.nombre AS nombre_n2, s.estado,
              clase.nombre AS clase, criticidad.nombre AS criticidad, tipo.nombre AS tipo
            FROM servicio_n2 s
            LEFT JOIN cat_clase clase ON clase.id = s.clase_id
            LEFT JOIN cat_criticidad criticidad ON criticidad.id = s.criticidad_id
            LEFT JOIN cat_tipo tipo ON tipo.id = s.tipo_id
            WHERE s.n1_id = $1
            ORDER BY s.codigo ASC
    `;

    const [n1Res, n2Res] = await Promise.all([
      pool.query(n1Query, [id]),
      pool.query(n2Query, [id])
    ]);

    if (!n1Res.rows[0]) return null;

    return {
      ...n1Res.rows[0],
      servicios_n2: n2Res.rows
    };
  }

  // ===== SERVICIOS N2 CON FILTROS, BÚSQUEDA Y PAGINACIÓN =====
  async findN2WithFilters({
    page = 1,
    limit = 20,
    n1_id,
    estado,
    clase,
    criticidad,
    tipo,
    search
  }) {
    const conditions = [];
    const params = [];
    const add = (condition, value) => {
      params.push(value);
      conditions.push(condition.replace('?', `$${params.length}`));
    };
    const values = (value) => (Array.isArray(value) ? value : String(value).split(','))
      .map((item) => item.trim()).filter(Boolean);

    if (n1_id !== undefined && n1_id !== null) add('sn2.n1_id = ?', n1_id);
    if (estado === 'activo' || estado === 'inactivo') add('sn2.estado = ?', estado);
    if (clase) add(`EXISTS (SELECT 1 FROM cat_clase c WHERE c.id = sn2.clase_id
      AND regexp_replace(lower(c.nombre), '[ _]', '', 'g') = ANY(?::text[]))`,
    values(clase).map((item) => item.toLowerCase().replace(/[ _]/g, '')));
    if (criticidad) add(`EXISTS (SELECT 1 FROM cat_criticidad c WHERE c.id = sn2.criticidad_id
      AND lower(c.nombre) = ANY(?::text[]))`, values(criticidad).map((item) => item.toLowerCase()));
    if (tipo) add(`EXISTS (SELECT 1 FROM cat_tipo c WHERE c.id = sn2.tipo_id
      AND regexp_replace(lower(c.nombre), '[ _]', '', 'g') = ANY(?::text[]))`,
    values(tipo).map((item) => item.toLowerCase().replace(/[ _]/g, '')));
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(sn2.codigo ILIKE $${params.length} OR sn2.nombre ILIKE $${params.length})`);
    }

    const from = `FROM servicio_n2 sn2
      JOIN servicio_n1 sn1 ON sn1.id = sn2.n1_id
      LEFT JOIN seccion sec ON sec.id = sn2.seccion_responsable_id
      LEFT JOIN usuario usr ON usr.id = sn2.usuario_responsable_id`;
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRes = await pool.query(`SELECT COUNT(*)::int AS total ${from} ${where}`, params);
    const total = countRes.rows[0].total;
    const listParams = [...params, limit, (page - 1) * limit];
    const rowsResult = await pool.query(`SELECT sn2.id, sn2.n1_id,
        sn2.codigo AS codigo_n2, sn2.nombre AS nombre_n2,
        sn1.codigo AS codigo_n1, sn1.nombre AS nombre_n1,
        clase.nombre AS clase, criticidad.nombre AS criticidad, tipo.nombre AS tipo,
        sn2.metrica, sn2.minimo, sn2.maximo, sn2.estado, sn2.descripcion,
        sec.nombre AS seccion_responsable, usr.nombre AS usuario_responsable
      ${from}
      LEFT JOIN cat_clase clase ON clase.id = sn2.clase_id
      LEFT JOIN cat_criticidad criticidad ON criticidad.id = sn2.criticidad_id
      LEFT JOIN cat_tipo tipo ON tipo.id = sn2.tipo_id
      ${where} ORDER BY sn2.codigo ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams);

    return { servicios: rowsResult.rows, total, pagina: page, limite: limit };
  }

  async findN2ById(id) {
    const { rows } = await pool.query(
      `SELECT
        sn2.id,
        sn2.codigo AS codigo_n2,
        sn2.nombre AS nombre_n2,
        sn2.n1_id,
        sn2.clase_id,
        sn2.criticidad_id,
        sn2.tipo_id,
        clase.nombre AS clase,
        criticidad.nombre AS criticidad,
        tipo.nombre AS tipo,
        sn2.metrica,
        sn2.minimo,
        sn2.maximo,
        sn2.estado,
        sn2.descripcion,
        sn2.seccion_responsable_id,
        sn2.usuario_responsable_id,
        sn2.excel_origen,
        sn1.codigo AS codigo_n1,
        sn1.nombre AS nombre_n1,
        sn1.estado = 'activo' AS n1_estado,
        sec.nombre AS seccion_responsable,
        usr.nombre AS usuario_responsable
       FROM servicio_n2 sn2
       JOIN servicio_n1 sn1 ON sn2.n1_id = sn1.id
             LEFT JOIN cat_clase clase ON clase.id = sn2.clase_id
             LEFT JOIN cat_criticidad criticidad ON criticidad.id = sn2.criticidad_id
             LEFT JOIN cat_tipo tipo ON tipo.id = sn2.tipo_id
       LEFT JOIN seccion sec ON sn2.seccion_responsable_id = sec.id
       LEFT JOIN usuario usr ON sn2.usuario_responsable_id = usr.id
       WHERE sn2.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findN2ByCodigoExacto(codigo) {
    const { rows } = await pool.query(
      `SELECT id FROM servicio_n2 WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async createN2({
    codigo,
    nombre,
    n1_id,
    clase_id,
    criticidad_id,
    tipo_id,
    descripcion,
    metrica,
    minimo,
    maximo,
    estado = true,
    seccion_responsable_id = null,
    usuario_responsable_id = null,
    excel_origen = null
  }) {
    const { rows } = await pool.query(
      `INSERT INTO servicio_n2 (
        codigo, nombre, n1_id, clase_id, criticidad_id, tipo_id,
        descripcion, metrica, minimo, maximo, estado,
        seccion_responsable_id, usuario_responsable_id, excel_origen
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id, codigo, nombre, estado`,
      [
        codigo, nombre, n1_id, clase_id, criticidad_id, tipo_id,
        descripcion, metrica, minimo, maximo, estado,
        seccion_responsable_id, usuario_responsable_id, excel_origen
      ]
    );
    return rows[0];
  }

  async updateN2(id, updateData) {
    const fields = [];
    const params = [];
    let paramIdx = 1;

    const allowed = [
      'codigo', 'nombre', 'n1_id', 'clase_id', 'criticidad_id', 'tipo_id',
      'descripcion', 'metrica', 'minimo', 'maximo', 'estado',
      'seccion_responsable_id', 'usuario_responsable_id'
    ];

    for (const field of allowed) {
      if (field in updateData && updateData[field] !== undefined) {
        fields.push(`${field} = $${paramIdx}`);
        params.push(updateData[field]);
        paramIdx++;
      }
    }

    if (fields.length === 0) return null;

    params.push(id);

    const query = `UPDATE servicio_n2 SET ${fields.join(', ')} WHERE id = $${paramIdx} RETURNING id`;
    const { rows } = await pool.query(query, params);
    return rows[0] || null;
  }

  async setResponsables(id, seccion_id, usuario_id = null) {
    const { rows } = await pool.query(
      `UPDATE servicio_n2
        SET seccion_responsable_id = $1, usuario_responsable_id = $2
       WHERE id = $3
       RETURNING id`,
      [seccion_id, usuario_id, id]
    );
    return rows[0] || null;
  }

  async getResponsables(id) {
    const { rows } = await pool.query(
      `SELECT
        sn2.seccion_responsable_id AS seccion_id,
        sec.nombre AS seccion_nombre,
        sn2.usuario_responsable_id AS usuario_id,
        usr.nombre AS usuario_nombre
       FROM servicio_n2 sn2
       LEFT JOIN seccion sec ON sn2.seccion_responsable_id = sec.id
       LEFT JOIN usuario usr ON sn2.usuario_responsable_id = usr.id
       WHERE sn2.id = $1`,
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = new ServicioRepository();