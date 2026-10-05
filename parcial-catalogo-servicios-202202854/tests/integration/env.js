const testDatabase = process.env.POSTGRES_TEST_DB || process.env.POSTGRES_DB || 'catalogo_test';

if (!testDatabase.endsWith('_test')) {
  throw new Error('Las pruebas de integración requieren una base cuyo nombre termine en _test.');
}

process.env.POSTGRES_DB = testDatabase;
