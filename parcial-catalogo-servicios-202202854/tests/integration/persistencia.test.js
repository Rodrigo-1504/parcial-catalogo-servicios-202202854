const { Pool } = require('pg');
const { afterEach, beforeEach, describe, expect, test } = require('@jest/globals');
const { pool, createTestContext, cleanupTestContext } = require('./helpers');

let context;
let persistedN1Id;

beforeEach(async () => {
  context = await createTestContext();
  persistedN1Id = null;
});

afterEach(async () => {
  if (persistedN1Id) await pool.query('DELETE FROM servicio_n1 WHERE id = $1', [persistedN1Id]);
  await cleanupTestContext(context);
});

describe('Persistencia', () => {
  test('P12: un registro sobrevive al cierre de conexión y a una nueva conexión', async () => {
    const connectionOptions = {
      host: process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost',
      port: process.env.DB_PORT || process.env.POSTGRES_PORT || 5432,
      database: process.env.POSTGRES_TEST_DB || process.env.POSTGRES_DB,
      user: process.env.DB_USER || process.env.POSTGRES_USER || 'catalogo',
      password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || 'catalogo'
    };
    const writerPool = new Pool(connectionOptions);
    try {
      const inserted = await writerPool.query(`INSERT INTO servicio_n1 (codigo, nombre, estado)
        VALUES ($1, 'Persistencia de prueba', 'activo') RETURNING id`, [`PERSIST${context.suffix}`]);
      persistedN1Id = inserted.rows[0].id;
    } finally {
      await writerPool.end();
    }

    const reopenedPool = new Pool(connectionOptions);
    try {
      const result = await reopenedPool.query('SELECT nombre FROM servicio_n1 WHERE id = $1', [persistedN1Id]);
      expect(result.rows[0].nombre).toBe('Persistencia de prueba');
    } finally {
      await reopenedPool.end();
    }
  });
});
