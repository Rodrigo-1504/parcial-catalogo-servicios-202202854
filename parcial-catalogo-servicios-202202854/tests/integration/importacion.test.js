const fs = require('node:fs');
const path = require('node:path');
const { beforeEach, afterEach, describe, expect, test } = require('@jest/globals');
const { pool, cleanupImportedCatalog } = require('./helpers');
const importService = require('../../src/services/importService');

const workbookPath = path.join(__dirname, '..', '..', 'data', 'CatalogoServicios.xlsx');

beforeEach(async () => {
  await cleanupImportedCatalog();
});

afterEach(async () => {
  await cleanupImportedCatalog();
});

describe('Importación del catálogo Excel', () => {
  test('P06: importa 12 N1 y 46 N2 desde el archivo original', async () => {
    expect(fs.existsSync(workbookPath)).toBe(true);
    const report = await importService.importCatalog(workbookPath);
    const counts = await pool.query(`SELECT
      (SELECT COUNT(*)::int FROM servicio_n1 WHERE codigo LIKE 'SE.%') AS n1,
      (SELECT COUNT(*)::int FROM servicio_n2 WHERE codigo LIKE 'SE.%') AS n2`);
    expect(counts.rows[0]).toEqual({ n1: 12, n2: 46 });
    expect(report).toMatch(/N1: 12 creados/);
    expect(report).toMatch(/N2: 46 creados/);
  });

  test('P07: reimportar actualiza registros sin crear duplicados', async () => {
    await importService.importCatalog(workbookPath);
    const secondReport = await importService.importCatalog(workbookPath);
    const counts = await pool.query(`SELECT
      (SELECT COUNT(*)::int FROM servicio_n1 WHERE codigo LIKE 'SE.%') AS n1,
      (SELECT COUNT(*)::int FROM servicio_n2 WHERE codigo LIKE 'SE.%') AS n2`);
    expect(counts.rows[0]).toEqual({ n1: 12, n2: 46 });
    expect(secondReport).toMatch(/N1: 0 creados, 12 actualizados/);
    expect(secondReport).toMatch(/N2: 0 creados, 46 actualizados/);
  });

  test('P08: conserva SE.12, códigos normalizados y servicios en revisión', async () => {
    await importService.importCatalog(workbookPath);
    const n1 = await pool.query(`SELECT nombre FROM servicio_n1 WHERE codigo = 'SE.12'`);
    expect(n1.rows[0].nombre).toBe('Suministrar Analitica');

    const normalized = await pool.query(`SELECT count(*)::int AS total
      FROM mapeo_codigo WHERE codigo_original IN ('SE.12.1', 'SE.12.2', 'SE.12.3')
        AND codigo_normalizado IN ('SE.12.01', 'SE.12.02', 'SE.12.03')`);
    expect(normalized.rows[0].total).toBe(3);

    const evidence = await pool.query(`SELECT count(*)::int AS total
      FROM evidencia_conflicto WHERE tipo_conflicto = 'SE.12_duplicado'
        AND descripcion ILIKE '%Mantener Tableros de Control%'`);
    expect(evidence.rows[0].total).toBeGreaterThan(0);

    const review = await pool.query(`SELECT count(*)::int AS total FROM servicio_n2
      WHERE estado = 'en_revision' AND codigo LIKE 'SE.%'`);
    expect(review.rows[0].total).toBeGreaterThan(0);
  });
});
