-- Migración 001: Tablas de autenticación (usuario y sesión)

BEGIN;

-- Tabla USUARIO
CREATE TABLE IF NOT EXISTS usuario (
  id SERIAL PRIMARY KEY,
  puesto_id INT NOT NULL REFERENCES puesto(id) ON DELETE CASCADE,
  login VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  rol rol_enum NOT NULL DEFAULT 'consulta',
  estado estado_enum NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usuario_login ON usuario(login);
CREATE INDEX IF NOT EXISTS idx_usuario_email ON usuario(email);
CREATE INDEX IF NOT EXISTS idx_usuario_rol ON usuario(rol);
CREATE INDEX IF NOT EXISTS idx_usuario_estado ON usuario(estado);
CREATE INDEX IF NOT EXISTS idx_usuario_puesto ON usuario(puesto_id);

-- Tabla SESION
CREATE TABLE IF NOT EXISTS sesion (
  id SERIAL PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  token VARCHAR(255) NOT NULL UNIQUE,
  expira TIMESTAMP NOT NULL,
  revocada BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sesion_usuario ON sesion(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sesion_token ON sesion(token);
CREATE INDEX IF NOT EXISTS idx_sesion_expira ON sesion(expira);

COMMIT;
