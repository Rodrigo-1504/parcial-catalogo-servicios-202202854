-- The application migrations create the app schema after PostgreSQL is healthy.
-- Keep the isolated Jest database separate from DB_NAME and create it only once.
SELECT 'CREATE DATABASE catalogo_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'catalogo_test')\gexec
