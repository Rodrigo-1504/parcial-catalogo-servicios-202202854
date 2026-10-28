const pool = require('../config/database');

// Tipos que forman dependencias dirigidas (acyclic obligatorio)
const TIPOS_DEPENDENCIA = ['depende_de', 'alojado_en', 'parte_de', 'usa'];

class CmdbRepository {
  // ============================================================
  // CLASIFICACIÓN
  // ============================================================
  async findClasificaciones({ activo, padre_id, search } = {}) {
    const conditions = [];
    const params = [];
    if (activo === 'true' || activo === true) conditions.push('activo = true');
    else if (activo === 'false' || activo === false) conditions.push('activo = false');
    if (padre_id !== undefined && padre_id !== null) {
      params.push(padre_id);
      conditions.push(padre_id === 0 ? 'padre_id IS NULL' : `padre_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(codigo ILIKE $${params.length} OR nombre ILIKE $${params.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT c.id, c.codigo, c.nombre, c.padre_id, c.tipo_ci_id, c.nivel,
              c.descripcion, c.activo, c.created_at,
              tc.codigo AS tipo_ci_codigo, tc.nombre AS tipo_ci_nombre
         FROM cmdb_clasificacion c
         JOIN cmdb_tipo_ci tc ON tc.id = c.tipo_ci_id
         ${where}
         ORDER BY c.nivel, c.codigo`,
      params
    );
    return rows;
  }

  async findClasificacionById(id) {
    const { rows } = await pool.query(
      `SELECT c.*, tc.codigo AS tipo_ci_codigo, tc.nombre AS tipo_ci_nombre
         FROM cmdb_clasificacion c
         JOIN cmdb_tipo_ci tc ON tc.id = c.tipo_ci_id
        WHERE c.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findClasificacionByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id FROM cmdb_clasificacion WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async findClasificacionChain(id) {
    const { rows } = await pool.query(
      `WITH RECURSIVE chain AS (
         SELECT id, codigo, nombre, padre_id, tipo_ci_id, nivel, descripcion, 0 AS depth
           FROM cmdb_clasificacion WHERE id = $1
         UNION ALL
         SELECT c.id, c.codigo, c.nombre, c.padre_id, c.tipo_ci_id, c.nivel, c.descripcion, ch.depth + 1
           FROM cmdb_clasificacion c
           JOIN chain ch ON c.id = ch.padre_id
          WHERE ch.depth < 100
       )
       SELECT * FROM chain ORDER BY depth DESC`,
      [id]
    );
    return rows;
  }

  async countChildrenClasificacion(id) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total FROM cmdb_clasificacion WHERE padre_id = $1 AND activo = true`,
      [id]
    );
    return rows[0].total;
  }

  async countCIsEnClasificacion(id) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total FROM cmdb_ci WHERE clasificacion_id = $1 AND activo = true`,
      [id]
    );
    return rows[0].total;
  }

  async createClasificacion({ codigo, nombre, padre_id = null, tipo_ci_id, nivel, descripcion = null }) {
    const { rows } = await pool.query(
      `INSERT INTO cmdb_clasificacion (codigo, nombre, padre_id, tipo_ci_id, nivel, descripcion)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [codigo, nombre, padre_id, tipo_ci_id, nivel, descripcion]
    );
    return rows[0];
  }

  async updateClasificacion(id, fields) {
    const allowed = ['codigo', 'nombre', 'padre_id', 'tipo_ci_id', 'nivel', 'descripcion', 'activo'];
    const sets = []; const params = [];
    for (const f of allowed) {
      if (fields[f] !== undefined) { params.push(fields[f]); sets.push(`${f} = $${params.length}`); }
    }
    if (sets.length === 0) return null;
    params.push(id);
    const { rows } = await pool.query(
      `UPDATE cmdb_clasificacion SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  async findTipoCIById(id) {
    const { rows } = await pool.query(`SELECT id, codigo, nombre FROM cmdb_tipo_ci WHERE id = $1`, [id]);
    return rows[0] || null;
  }

  // ============================================================
  // CI (Configuration Items)
  // ============================================================
  async findCIsWithFilters({ page = 1, limit = 20, activo, clasificacion_id, tipo_ci_id, search } = {}) {
    const conditions = []; const params = [];
    const add = (cond, val) => { params.push(val); conditions.push(cond.replace('?', `$${params.length}`)); };

    if (activo === 'true' || activo === true) conditions.push('ci.activo = true');
    else if (activo === 'false' || activo === false) conditions.push('ci.activo = false');
    if (clasificacion_id) add('ci.clasificacion_id = ?', clasificacion_id);
    if (tipo_ci_id) add('cl.tipo_ci_id = ?', tipo_ci_id);
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(ci.codigo ILIKE $${params.length} OR ci.nombre ILIKE $${params.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const from = `FROM cmdb_ci ci
       JOIN cmdb_clasificacion cl ON cl.id = ci.clasificacion_id
       JOIN cmdb_tipo_ci tc ON tc.id = cl.tipo_ci_id`;
    const countRes = await pool.query(`SELECT COUNT(*)::int AS total ${from} ${where}`, params);
    const listParams = [...params, limit, (page - 1) * limit];
    const { rows } = await pool.query(
      `SELECT ci.id, ci.codigo, ci.nombre, ci.numero_serie, ci.version, ci.estado_actual,
              ci.ubicacion_fisica, ci.propietario_responsable, ci.activo,
              cl.id AS clasificacion_id, cl.codigo AS clasificacion_codigo, cl.nombre AS clasificacion_nombre,
              tc.codigo AS tipo_ci_codigo, tc.nombre AS tipo_ci_nombre
         ${from} ${where}
         ORDER BY ci.codigo
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return { items: rows, total: countRes.rows[0].total, pagina: page, limite: limit };
  }

  async findCIById(id) {
    const { rows } = await pool.query(
      `SELECT ci.*, cl.codigo AS clasificacion_codigo, cl.nombre AS clasificacion_nombre,
              cl.tipo_ci_id, tc.codigo AS tipo_ci_codigo, tc.nombre AS tipo_ci_nombre
         FROM cmdb_ci ci
         JOIN cmdb_clasificacion cl ON cl.id = ci.clasificacion_id
         JOIN cmdb_tipo_ci tc ON tc.id = cl.tipo_ci_id
        WHERE ci.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findCIByCodigo(codigo) {
    const { rows } = await pool.query(`SELECT id FROM cmdb_ci WHERE codigo = $1`, [codigo]);
    return rows[0] || null;
  }

  async createCI(fields) {
    const cols = ['codigo', 'nombre', 'clasificacion_id', 'descripcion', 'numero_serie',
      'version', 'fecha_adquisicion', 'estado_actual', 'relaciones_texto', 'padres_hijos_texto',
      'ubicacion_fisica', 'propietario_responsable', 'fecha_cambio', 'descripcion_cambio',
      'documentacion', 'enlaces_incidentes_problemas', 'niveles_seguridad', 'cumplimiento',
      'estado_configuracion', 'numero_licencia', 'fecha_vencimiento'];
    const params = cols.map(c => fields[c] !== undefined ? fields[c] : null);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await pool.query(
      `INSERT INTO cmdb_ci (${cols.join(', ')}) VALUES (${placeholders}) RETURNING *`,
      params
    );
    return rows[0];
  }

  async updateCI(id, fields) {
    const allowed = ['codigo', 'nombre', 'clasificacion_id', 'descripcion', 'numero_serie',
      'version', 'fecha_adquisicion', 'estado_actual', 'relaciones_texto', 'padres_hijos_texto',
      'ubicacion_fisica', 'propietario_responsable', 'fecha_cambio', 'descripcion_cambio',
      'documentacion', 'enlaces_incidentes_problemas', 'niveles_seguridad', 'cumplimiento',
      'estado_configuracion', 'numero_licencia', 'fecha_vencimiento', 'activo'];
    const sets = []; const params = [];
    for (const f of allowed) {
      if (fields[f] !== undefined) { params.push(fields[f]); sets.push(`${f} = $${params.length}`); }
    }
    if (sets.length === 0) return null;
    params.push(id);
    const { rows } = await pool.query(
      `UPDATE cmdb_ci SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  // ============================================================
  // ATRIBUTOS POR CLASE
  // ============================================================
  async findAtributosByCI(ciId, clasificacionId) {
    const { rows } = await pool.query(
      `SELECT d.id AS definicion_id, d.nombre, d.tipo_dato, d.requerido, d.orden,
              v.id AS valor_id, v.valor
         FROM cmdb_atributo_definicion d
         LEFT JOIN cmdb_atributo_valor v ON v.definicion_id = d.id AND v.ci_id = $1
        WHERE d.clasificacion_id = $2 AND d.activo = true
        ORDER BY d.orden, d.nombre`,
      [ciId, clasificacionId]
    );
    return rows;
  }

  async upsertAtributoValor(ciId, definicionId, valor) {
    const { rows } = await pool.query(
      `INSERT INTO cmdb_atributo_valor (ci_id, definicion_id, valor)
       VALUES ($1, $2, $3)
       ON CONFLICT (ci_id, definicion_id) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now()
       RETURNING *`,
      [ciId, definicionId, valor]
    );
    return rows[0];
  }

  // ============================================================
  // TIPOS DE RELACIÓN
  // ============================================================
  async findTipoRelacionByCodigo(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, direccional FROM cmdb_tipo_relacion WHERE codigo = $1 AND activo = true`,
      [codigo]
    );
    return rows[0] || null;
  }

  async findTiposRelacionAcyclic() {
    const { rows } = await pool.query(
      `SELECT id, codigo FROM cmdb_tipo_relacion
        WHERE codigo = ANY($1::text[]) AND activo = true`,
      [TIPOS_DEPENDENCIA]
    );
    return rows;
  }

  // ============================================================
  // RELACIONES
  // ============================================================
  async findRelacionById(id) {
    const { rows } = await pool.query(
      `SELECT cr.*, tr.codigo AS tipo_codigo, tr.direccional
         FROM cmdb_relacion cr
         JOIN cmdb_tipo_relacion tr ON tr.id = cr.tipo_relacion_id
        WHERE cr.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findRelacionesSalientes(ciId) {
    const { rows } = await pool.query(
      `SELECT cr.id, cr.descripcion, cr.created_at, cr.activo,
              tr.codigo AS tipo_codigo, tr.nombre AS tipo_nombre, tr.direccional,
              ci.id AS contraparte_id, ci.codigo AS contraparte_codigo, ci.nombre AS contraparte_nombre
         FROM cmdb_relacion cr
         JOIN cmdb_tipo_relacion tr ON tr.id = cr.tipo_relacion_id
         JOIN cmdb_ci ci ON ci.id = cr.destino_ci_id
        WHERE cr.origen_ci_id = $1 AND cr.activo = true
        ORDER BY tr.nombre, ci.codigo`,
      [ciId]
    );
    return rows;
  }

  async findRelacionesEntrantes(ciId) {
    const { rows } = await pool.query(
      `SELECT cr.id, cr.descripcion, cr.created_at, cr.activo,
              tr.codigo AS tipo_codigo, tr.nombre AS tipo_nombre, tr.direccional,
              ci.id AS contraparte_id, ci.codigo AS contraparte_codigo, ci.nombre AS contraparte_nombre
         FROM cmdb_relacion cr
         JOIN cmdb_tipo_relacion tr ON tr.id = cr.tipo_relacion_id
         JOIN cmdb_ci ci ON ci.id = cr.origen_ci_id
        WHERE cr.destino_ci_id = $1 AND cr.activo = true
        ORDER BY tr.nombre, ci.codigo`,
      [ciId]
    );
    return rows;
  }

  async createRelacion({ origen_ci_id, destino_ci_id, tipo_relacion_id, descripcion = null }) {
    const { rows } = await pool.query(
      `INSERT INTO cmdb_relacion (origen_ci_id, destino_ci_id, tipo_relacion_id, descripcion)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [origen_ci_id, destino_ci_id, tipo_relacion_id, descripcion]
    );
    return rows[0];
  }

  async deactivateRelacion(id) {
    const { rows } = await pool.query(
      `UPDATE cmdb_relacion SET activo = false WHERE id = $1 RETURNING id`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * ¿Crear (origen → destino) cerraría un ciclo usando SOLO tipos acyclic?
   * Algoritmo: ¿existe hoy un camino destino → … → origen por tipos acyclic?
   * UNION (no UNION ALL) deduplica nodos → termina siempre.
   */
  async pathExistsAcyclic(fromId, toId) {
    const tipos = await this.findTiposRelacionAcyclic();
    if (tipos.length === 0) return false;
    const ids = tipos.map(t => t.id);
    const { rows } = await pool.query(
      `WITH RECURSIVE path AS (
         SELECT destino_ci_id AS node
           FROM cmdb_relacion
          WHERE origen_ci_id = $1 AND activo AND tipo_relacion_id = ANY($3::int[])
         UNION
         SELECT cr.destino_ci_id
           FROM cmdb_relacion cr
           JOIN path p ON cr.origen_ci_id = p.node
          WHERE cr.activo AND cr.tipo_relacion_id = ANY($3::int[])
       )
       SELECT 1 FROM path WHERE node = $2 LIMIT 1`,
      [fromId, toId, ids]
    );
    return rows.length > 0;
  }

  /**
   * Vecinos inmediatos (cualquier tipo activo) para el recorrido de afectados.
   */
  async findVecinos(ciId) {
    const { rows } = await pool.query(
      `SELECT DISTINCT destino_ci_id AS id FROM cmdb_relacion
        WHERE origen_ci_id = $1 AND activo
        UNION
       SELECT DISTINCT origen_ci_id AS id FROM cmdb_relacion
        WHERE destino_ci_id = $1 AND activo`,
      [ciId]
    );
    return rows.map(r => r.id);
  }

  // ============================================================
  // SERVICIOS Y TICKETS ASOCIADOS
  // ============================================================
  async findServiciosByCI(ciId) {
    const { rows } = await pool.query(
      `SELECT DISTINCT sn2.id, sn2.codigo AS codigo_n2, sn2.nombre AS nombre_n2,
              sn1.id AS n1_id, sn1.codigo AS codigo_n1, sn1.nombre AS nombre_n1
         FROM ticket_ci tc
         JOIN ticket t ON t.id = tc.ticket_id AND t.activo
         JOIN servicio_n2 sn2 ON sn2.id = t.servicio_n2_id
         JOIN servicio_n1 sn1 ON sn1.id = sn2.n1_id
        WHERE tc.ci_id = $1 AND tc.activo
        ORDER BY sn1.codigo, sn2.codigo`,
      [ciId]
    );
    return rows;
  }

  async findServiciosByCIs(ciIds) {
    if (!ciIds || ciIds.length === 0) return [];
    const { rows } = await pool.query(
      `SELECT DISTINCT sn2.id, sn2.codigo AS codigo_n2, sn2.nombre AS nombre_n2,
              sn1.codigo AS codigo_n1, sn1.nombre AS nombre_n1,
              array_agg(DISTINCT tc.ci_id) AS via_ci_ids
         FROM ticket_ci tc
         JOIN ticket t ON t.id = tc.ticket_id AND t.activo
         JOIN servicio_n2 sn2 ON sn2.id = t.servicio_n2_id
         JOIN servicio_n1 sn1 ON sn1.id = sn2.n1_id
        WHERE tc.ci_id = ANY($1::int[]) AND tc.activo
        GROUP BY sn2.id, sn2.codigo, sn2.nombre, sn1.codigo, sn1.nombre
        ORDER BY sn1.codigo, sn2.codigo`,
      [ciIds]
    );
    return rows;
  }

  async findHistorialTicketsByCI(ciId, limit = 50) {
    const { rows } = await pool.query(
      `SELECT t.id, t.numero, t.titulo, t.estado_id, t.fecha_creacion, t.fecha_cierre,
              te.codigo AS estado_codigo, te.nombre AS estado_nombre,
              t.fecha_creacion AS vinculado_desde
         FROM ticket_ci tc
         JOIN ticket t ON t.id = tc.ticket_id
         JOIN ticket_estado te ON te.id = t.estado_id
        WHERE tc.ci_id = $1 AND tc.activo
        ORDER BY t.fecha_creacion DESC
        LIMIT $2`,
      [ciId, limit]
    );
    return rows;
  }
}

module.exports = new CmdbRepository();