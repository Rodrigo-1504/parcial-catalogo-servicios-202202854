const ExcelJS = require('exceljs');
const pool = require('../config/database');

function anchorRowFor(worksheet, row, column) {
  for (const range of worksheet.model.merges || []) {
    const [start, end] = range.split(':');
    const first = worksheet.getCell(start);
    const last = worksheet.getCell(end);
    if (row >= first.row && row <= last.row && column >= first.col && column <= last.col) {
      return first.row;
    }
  }
  return row;
}

function normalizeN2Code(code) {
  return code.replace(/^(SE\.\d+)\.(\d)$/, '$1.0$2');
}

class ImportService {
  constructor() {
    this.stats = { n1Created: 0, n1Updated: 0, n2Created: 0, n2Updated: 0, omitted: 0, observed: 0, errors: [] };
    this.observations = [];
  }

  async importCatalog(filePath) {
    this.stats = { n1Created: 0, n1Updated: 0, n2Created: 0, n2Updated: 0, omitted: 0, observed: 0, errors: [] };
    this.observations = [];
    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);
      const worksheet = workbook.getWorksheet('Servicios Externos');
      
      if (!worksheet) {
        throw new Error('Hoja "Servicios Externos" no encontrada');
      }

      // Leer datos filas 5-101
      const n1Map = {}; // codigo → N1 object
      const n2List = []; // lista de N2 a procesar
      const n1Names = new Map();
      const conflictNames = new Set();

      // Procesar filas 5-101
      for (let row = 5; row <= 101; row++) {
        const n1CodigoEnCelda = worksheet.getCell(row, 1)?.value?.toString()?.trim();
        const n1Nombre = worksheet.getCell(row, 2)?.value?.toString()?.trim();
        const n2Codigo = worksheet.getCell(row, 3)?.value?.toString()?.trim();
        const n1Codigo = n1CodigoEnCelda || (n2Codigo ? n2Codigo.match(/^(.*)\.\d+$/)?.[1] : null);
        const n2Nombre = worksheet.getCell(row, 4)?.value?.toString()?.trim();
        const activo = worksheet.getCell(row, 5)?.value?.toString()?.trim() || null;
        const clase = worksheet.getCell(row, 6)?.value?.toString()?.trim() || null;
        const criticidad = worksheet.getCell(row, 7)?.value?.toString()?.trim() || null;
        const tipo = worksheet.getCell(row, 8)?.value?.toString()?.trim() || null;
        const descripcion = worksheet.getCell(row, 9)?.value?.toString()?.trim() || null;
        const metrica = worksheet.getCell(row, 10)?.value?.toString()?.trim() || null;
        const minimo = worksheet.getCell(row, 11)?.value;
        const maximo = worksheet.getCell(row, 12)?.value;

        // Registrar N1 (una sola vez por código)
        if (n1Codigo && row === anchorRowFor(worksheet, row, 1)) {
          if (!n1Map[n1Codigo]) n1Map[n1Codigo] = { codigo: n1Codigo, nombre: n1Nombre, fila: row };
          if (!n1Names.has(n1Codigo)) n1Names.set(n1Codigo, new Set());
          if (n1Nombre) n1Names.get(n1Codigo).add(n1Nombre);
        }

        if (n1Codigo === 'SE.12' && n2Nombre) conflictNames.add(n2Nombre);

        // A merged N2 code represents one service, not one service per physical row.
        if (n2Codigo && n2Nombre && row === anchorRowFor(worksheet, row, 3)) {
          const codigoNormalizado = normalizeN2Code(n2Codigo);
          n2List.push({
            n1Codigo,
            codigo: codigoNormalizado,
            codigoOriginal: n2Codigo,
            nombre: n2Nombre,
            activo,
            clase: clase || null,
            criticidad: criticidad || null,
            tipo: tipo || null,
            descripcion,
            metrica,
            minimo: minimo === null || minimo === undefined || minimo === '' ? null : Number(minimo),
            maximo: maximo === null || maximo === undefined || maximo === '' ? null : Number(maximo),
            fila: row,
            estado: activo === 'N' ? 'inactivo' : (!activo || !clase || !criticidad || !tipo) ? 'en_revision' : 'activo'
          });
        }
      }

      // Aplicar regla SE.12
      if (n1Map['SE.12']) {
        // Según AGENTS.md: canónico es "Suministrar Analitica"
        n1Map['SE.12'].nombre = 'Suministrar Analitica';
        const evidence = [...(n1Names.get('SE.12') || []), ...conflictNames];
        const details = [...new Set(evidence)].join(' / ');
        this.observations.push(`SE.12: conflicto (${details}); resuelto a nombre canónico "Suministrar Analitica"`);
      }

      // Insertar N1
      for (const [codigo, n1] of Object.entries(n1Map)) {
        const existing = await pool.query('SELECT id FROM servicio_n1 WHERE codigo = $1', [codigo]);
        if (existing.rows.length > 0) {
          await pool.query('UPDATE servicio_n1 SET nombre = $1 WHERE id = $2', [n1.nombre, existing.rows[0].id]);
          this.stats.n1Updated++;
        } else {
          await pool.query('INSERT INTO servicio_n1 (codigo, nombre, estado) VALUES ($1, $2, $3)', 
            [codigo, n1.nombre, 'activo']);
          this.stats.n1Created++;
        }
      }

      if (n1Names.has('SE.12')) {
        const n1 = await pool.query('SELECT id FROM servicio_n1 WHERE codigo = $1', ['SE.12']);
        const log = await pool.query(`INSERT INTO import_log (hoja, fila_rango, n1_id, accion, observacion)
          VALUES ('Servicios Externos', '99-100', $1, 'observado', $2) RETURNING id`,
        [n1.rows[0].id, this.observations[this.observations.length - 1]]);
        await pool.query(`INSERT INTO evidencia_conflicto
          (import_log_id, tipo_conflicto, descripcion, resolucion)
          VALUES ($1, 'SE.12_duplicado', $2, 'Usar el nombre canónico Suministrar Analitica y conservar ambas etiquetas')`,
        [log.rows[0].id, [...new Set([...(n1Names.get('SE.12') || []), ...conflictNames])].join(' / ')]);
      }

      // Insertar N2
      for (const n2 of n2List) {
        const n1Res = await pool.query('SELECT id FROM servicio_n1 WHERE codigo = $1', [n2.n1Codigo]);
        if (n1Res.rows.length === 0) {
          this.stats.errors.push(`N2 ${n2.codigo} (fila ${n2.fila}): N1 ${n2.n1Codigo} no existe`);
          continue;
        }

        const n1Id = n1Res.rows[0].id;

        // Buscar catálogos
        let claseId = null, criticidadId = null, tipoId = null;
        if (n2.clase) {
          const claseRes = await pool.query('SELECT id FROM cat_clase WHERE nombre = $1', [n2.clase]);
          claseId = claseRes.rows[0]?.id || null;
        }
        if (n2.criticidad) {
          const critRes = await pool.query('SELECT id FROM cat_criticidad WHERE nombre = $1', [n2.criticidad]);
          criticidadId = critRes.rows[0]?.id || null;
        }
        if (n2.tipo) {
          const tipoRes = await pool.query('SELECT id FROM cat_tipo WHERE nombre = $1', [n2.tipo]);
          tipoId = tipoRes.rows[0]?.id || null;
        }

        const excel_origen = `hoja=Servicios Externos; fila=${n2.fila}; codigo=${n2.codigo}`;

        const existing = await pool.query('SELECT id FROM servicio_n2 WHERE codigo = $1', [n2.codigo]);
        let n2Id;
        if (existing.rows.length > 0) {
          this.stats.n2Updated++;
          n2Id = existing.rows[0].id;
          await pool.query(
            `UPDATE servicio_n2 SET nombre = $1, clase_id = $2, criticidad_id = $3, tipo_id = $4, 
             descripcion = $5, metrica = $6, minimo = $7, maximo = $8, estado = $9, excel_origen = $10 
             WHERE id = $11`,
            [n2.nombre, claseId, criticidadId, tipoId, n2.descripcion, n2.metrica, n2.minimo, n2.maximo, n2.estado, excel_origen, existing.rows[0].id]
          );
        } else {
          const inserted = await pool.query(
            `INSERT INTO servicio_n2 (n1_id, codigo, nombre, clase_id, criticidad_id, tipo_id, descripcion, metrica, minimo, maximo, estado, excel_origen)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
            [n1Id, n2.codigo, n2.nombre, claseId, criticidadId, tipoId, n2.descripcion, n2.metrica, n2.minimo, n2.maximo, n2.estado, excel_origen]
          );
          n2Id = inserted.rows[0].id;
          this.stats.n2Created++;

          // Registrar trazabilidad
          await pool.query(
            `INSERT INTO import_log (hoja, fila_rango, n1_id, n2_id, accion, transformaciones, observacion)
             VALUES ($1, $2, $3, $4, 'creado', $5, $6)`,
            ['Servicios Externos', `${n2.fila}`, n1Id, n2Id,
              n2.codigoOriginal === n2.codigo ? null : `${n2.codigoOriginal} → ${n2.codigo}`,
              `Fila ${n2.fila}: ${n2.codigo} creado`]
          );
        }

        if (n2.codigoOriginal !== n2.codigo) {
          const mapping = await pool.query(`SELECT id FROM mapeo_codigo
            WHERE n2_id = $1 AND codigo_original = $2 AND codigo_normalizado = $3`,
          [n2Id, n2.codigoOriginal, n2.codigo]);
          if (!mapping.rows[0]) {
            await pool.query(`INSERT INTO mapeo_codigo (n2_id, codigo_original, codigo_normalizado)
              VALUES ($1, $2, $3)`, [n2Id, n2.codigoOriginal, n2.codigo]);
          }
        }

        // Si filas 99-101 están vacías
        if ((n2.fila === 99 || n2.fila === 100 || n2.fila === 101) && (!n2.clase || !n2.criticidad || !n2.tipo)) {
          this.observations.push(`Fila ${n2.fila} (${n2.codigo}): atributos vacíos → estado 'en_revision'`);
          this.stats.observed++;
        }
      }

      return this.getReport();
    } catch (err) {
      console.error('Error en importación:', err.message);
      throw err;
    }
  }

  getReport() {
    const report = `
=== IMPORTACIÓN CATÁLOGO DE SERVICIOS ===
Archivo: data/CatalogoServicios.xlsx
Fecha: ${new Date().toISOString()}

RESULTADO:
N1: ${this.stats.n1Created} creados, ${this.stats.n1Updated} actualizados
N2: ${this.stats.n2Created} creados, ${this.stats.n2Updated} actualizados

OBSERVACIONES:
${this.observations.map(o => `  • ${o}`).join('\n')}

ERRORES:
${this.stats.errors.length > 0 ? this.stats.errors.map(e => `  • ${e}`).join('\n') : '  Ninguno'}

Consultar tabla import_log para trazabilidad detallada.
    `;
    return report;
  }
}

module.exports = new ImportService();
