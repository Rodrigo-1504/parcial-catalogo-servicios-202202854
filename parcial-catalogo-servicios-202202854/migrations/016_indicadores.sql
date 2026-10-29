-- Migración 016: pausas, reconciliación niveles, FAQ, reaperturas
BEGIN;

-- 1) Pausas reales (independientes de en_espera)
CREATE TABLE IF NOT EXISTS ticket_pausa (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES ticket(id) ON DELETE CASCADE,
  inicio TIMESTAMP NOT NULL,
  fin TIMESTAMP,
  motivo VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  CHECK (fin IS NULL OR fin > inicio)
);
CREATE INDEX IF NOT EXISTS idx_pausa_ticket ON ticket_pausa(ticket_id);
CREATE INDEX IF NOT EXISTS idx_pausa_abierta ON ticket_pausa(ticket_id) WHERE fin IS NULL;

-- 2) Reaperturas (contador + reseteo de fechas)
ALTER TABLE ticket
  ADD COLUMN IF NOT EXISTS reaperturas INT NOT NULL DEFAULT 0;

-- 3) Reconciliación niveles 0–4 (diap. 11) ↔ 0–3 (diap. 12–13)
CREATE TABLE IF NOT EXISTS nivel_soporte_config (
  nivel_04 INT PRIMARY KEY CHECK (nivel_04 BETWEEN 0 AND 4),
  nombre_04 VARCHAR(50) NOT NULL,
  nivel_03 INT NOT NULL CHECK (nivel_03 BETWEEN 0 AND 3),
  nombre_03 VARCHAR(50) NOT NULL,
  siguiente_escalamiento INT CHECK (siguiente_escalamiento BETWEEN 0 AND 4),
  descripcion TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

INSERT INTO nivel_soporte_config VALUES
  (0, 'Autoservicio',   0, 'Autoservicio', 1, 'FAQ / autoservicio (diap. 11 y 12–13)'),
  (1, 'Help Desk',      1, 'Help Desk',    2, 'Primera línea (diap. 11 y 12–13)'),
  (2, 'Soporte Técnico',2, 'Ingenieros',   3, 'Segunda línea. En 0–3 se agrupa con nivel 3 de 0–4'),
  (3, 'Ingenieros',     2, 'Ingenieros',   4, 'Tercera línea. En 0–3 colapsa con nivel 2 de 0–4'),
  (4, 'Externo',        3, 'Proveedores',  NULL, 'Soporte externo (proveedores)')
ON CONFLICT (nivel_04) DO NOTHING;

-- 4) FAQ / base de conocimientos nivel 0
CREATE TABLE IF NOT EXISTS faq_articulo (
  id SERIAL PRIMARY KEY,
  titulo VARCHAR(255) NOT NULL UNIQUE,
  contenido TEXT NOT NULL,
  categoria VARCHAR(100),
  publicado BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_faq_categoria ON faq_articulo(categoria);

INSERT INTO faq_articulo (titulo, contenido, categoria) VALUES
  ('¿Cómo reinicio mi contraseña?',
   'Ingresá al portal, usá "Olvidé mi contraseña" o contactá a mesa de ayuda (nivel 1). Si tenés acceso a correo corporativo, el reinicio es automático.',
   'Acceso'),
  ('¿Cómo solicito un nuevo equipo?',
   'Creá un ticket de requisición de servicio indicando tipo de equipo, usuario destino y justificación. Aprobación por jefatura; provisión por niveles 1–2.',
   'Hardware'),
  ('¿Qué es un incidente?',
   'Un incidente es una interrupción o degradación no planificada de un servicio. Se clasifica I0–I6 según duración e impacto en seguridad (Lección 25, diap. 16).',
   'Conceptos'),
  ('¿Cómo reviso el estado de mi ticket?',
   'Ingresá al portal del solicitante. Solo verás tus propios tickets. Las notas internas de los agentes no son visibles.',
   'Uso'),
  ('¿Cuál es el horario de soporte?',
   'Help Desk: lunes a viernes 08:00–18:00. Incidentes críticos: guardia 24×7. Los tiempos de resolución usan calendario (24×7), no horario hábil.',
   'Horarios'),
  ('¿Qué es un evento E0–E3?',
   'E0: programado (solo registro). E1: no programado sin impacto. E2: no programado con impacto (genera incidente). E3: con impacto en seguridad.',
   'Conceptos'),
  ('¿Puedo reabrir un ticket cerrado?',
   'Sí, dentro de los 30 días posteriores al cierre. Reabrir resetea el tiempo de resolución; las pausas previas se conservan. Aplica un contador de reaperturas.',
   'Uso')
ON CONFLICT (titulo) DO NOTHING;

COMMIT;