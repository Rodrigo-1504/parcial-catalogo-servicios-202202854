const express = require('express');
const authMiddleware = require('./middleware/auth');
const authorize = require('./middleware/authorize');
const authRoutes = require('./routes/auth');
const orgRoutes = require('./routes/organization');
const serviciosRoutes = require('./routes/servicios');

const app = express();
app.use(express.json());

// Rutas de autenticación (públicas)
app.post('/auth/login', authRoutes.stack[0]);
app.post('/auth/logout', authRoutes.stack[1]);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Rutas protegidas: mi usuario
app.get('/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

// Rutas de administración (organización)
app.use('/admin', orgRoutes);

// Ruta de servicios
app.use('/', serviciosRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.APP_PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor en puerto ${PORT}`);
});
